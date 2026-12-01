"""
providers/digitalocean.py
=========================
Cloudflare and DigitalOcean provider implementations.

CloudflareFunctionalUnitProvider  — 28-day rolling average requests/hour
                                    from the Cloudflare GraphQL Analytics API.
                                    App configs opt in via ``cf_zone_id`` field.

DigitalOceanMetricsProvider       — live CPU utilization from the DigitalOcean
                                    Monitoring API (hypervisor metrics, no agent
                                    needed). Memory falls back to static config.
                                    App configs opt in via ``do_droplet_id`` field.

CompositeMetricsProvider          — tries multiple MetricsProviders in order,
                                    returns the first non-None result. Allows
                                    Prometheus (k8s apps) and DigitalOcean (DO
                                    apps) to coexist under a single interface.
"""
from __future__ import annotations

import os
import time
from datetime import datetime, timedelta, timezone

import requests as http

# Resource IDs are read from env vars (preferred) so they never appear in
# committed config files. Apps opt in via "cf_live": true / "do_live": true
# in their config.json.
_CF_ZONE_ID    = os.environ.get("CF_ZONE_ID", "")
_DO_DROPLET_ID = os.environ.get("DO_DROPLET_ID", "")

from .base import FunctionalUnitProvider, MetricsProvider, MetricsResult


# ══════════════════════════════════════════════════════════════════════════════
#  CLOUDFLARE
# ══════════════════════════════════════════════════════════════════════════════

class CloudflareFunctionalUnitProvider(FunctionalUnitProvider):
    """
    Returns the 28-day rolling average requests per hour for apps that have a
    ``cf_zone_id`` field in their config.json.
    Uses the Cloudflare GraphQL Analytics API v4.
    Requires CF_API_TOKEN env var (Zone Analytics Read scope).
    """

    _GRAPHQL_URL = "https://api.cloudflare.com/client/v4/graphql"

    def __init__(self, api_token: str, cache_ttl: int = 3600) -> None:
        self._token     = api_token
        self._cache_ttl = cache_ttl
        self._cache: dict[str, tuple[float, float]] = {}

    @property
    def source_label(self) -> str:
        return "cloudflare-live"

    def get_units_per_hour(self, app_name: str, config: dict) -> float | None:
        if not self._token:
            return None

        zone_id = _CF_ZONE_ID if config.get("cf_live") else config.get("cf_zone_id")
        if not zone_id:
            return None

        if app_name in self._cache:
            val, ts = self._cache[app_name]
            if time.time() - ts < self._cache_ttl:
                return val

        try:
            now   = datetime.now(timezone.utc)
            since = (now - timedelta(days=28)).strftime("%Y-%m-%d")
            until = now.strftime("%Y-%m-%d")

            # httpRequests1dGroups is the stable daily-aggregated dataset.
            # Adaptive groups have a different schema; 1d groups expose sum.requests.
            query = """
            query($zoneTag: String!, $since: String!, $until: String!) {
              viewer {
                zones(filter: { zoneTag: $zoneTag }) {
                  httpRequests1dGroups(
                    filter: { date_geq: $since, date_lt: $until }
                    limit: 30
                    orderBy: [date_ASC]
                  ) {
                    sum { requests pageViews }
                    dimensions { date }
                  }
                }
              }
            }
            """

            resp = http.post(
                self._GRAPHQL_URL,
                json={
                    "query":     query,
                    "variables": {"zoneTag": zone_id, "since": since, "until": until},
                },
                headers={
                    "Authorization": f"Bearer {self._token}",
                    "Content-Type":  "application/json",
                },
                timeout=15,
            )
            resp.raise_for_status()
            data = resp.json()

            # Cloudflare may return {"data": null, "errors": [...]} on auth/scope errors
            cf_errors = data.get("errors")
            if cf_errors:
                print(f"[cloudflare] {app_name}: API errors: {cf_errors}", flush=True)
                return None

            cf_data = data.get("data") or {}
            zones = cf_data.get("viewer", {}).get("zones", [])
            if not zones:
                print(f"[cloudflare] {app_name}: no zones returned (data={cf_data})", flush=True)
                return None

            groups = zones[0].get("httpRequests1dGroups", [])
            total_requests = sum(g.get("sum", {}).get("requests", 0) for g in groups)
            days_covered   = len(groups) or 28
            requests_per_hour = total_requests / (days_covered * 24)

            self._cache[app_name] = (requests_per_hour, time.time())
            print(
                f"[cloudflare] {app_name}: {total_requests} requests/{days_covered}d "
                f"→ {requests_per_hour:.2f}/hr",
                flush=True,
            )
            return requests_per_hour

        except Exception as exc:
            print(f"[cloudflare] {app_name} query failed: {exc}", flush=True)
            return None


# ══════════════════════════════════════════════════════════════════════════════
#  DIGITALOCEAN
# ══════════════════════════════════════════════════════════════════════════════

class DigitalOceanMetricsProvider(MetricsProvider):
    """
    Fetches live CPU utilization from the DigitalOcean Monitoring API.
    Uses hypervisor-level metrics — works without the monitoring agent.
    Memory falls back to ``average_usage.memory_utilization_percent`` in config.

    App configs opt in by setting ``do_droplet_id`` in their config.json.
    Requires DO_API_TOKEN env var (read scope on monitoring).
    """

    _DO_API_BASE = "https://api.digitalocean.com/v2"

    def __init__(
        self,
        api_token:   str,
        apps_configs: dict[str, dict],  # app_name → config dict loaded at startup
        cache_ttl:   int = 300,
    ) -> None:
        self._token       = api_token
        self._apps_configs = apps_configs
        self._cache_ttl   = cache_ttl
        self._cache: dict[str, tuple[MetricsResult, float]] = {}

    @property
    def source_label(self) -> str:
        return "digitalocean-live"

    def get_metrics(self, app_name: str) -> MetricsResult | None:
        if not self._token:
            return None

        config     = self._apps_configs.get(app_name, {})
        droplet_id = _DO_DROPLET_ID if config.get("do_live") else config.get("do_droplet_id")
        if not droplet_id:
            return None

        if app_name in self._cache:
            result, ts = self._cache[app_name]
            if time.time() - ts < self._cache_ttl:
                return result

        try:
            now     = datetime.now(timezone.utc)
            start   = int((now - timedelta(hours=1)).timestamp())
            end     = int(now.timestamp())
            headers = {
                "Authorization": f"Bearer {self._token}",
                "Content-Type":  "application/json",
            }

            cpu = self._fetch_cpu(str(droplet_id), start, end, headers)
            if cpu is None:
                return None

            # Memory requires the DO monitoring agent; use static config value
            static_mem = float(
                config.get("average_usage", {}).get("memory_utilization_percent", 55)
            )

            result: MetricsResult = {
                "cpu_utilization_percent":    round(cpu, 1),
                "memory_utilization_percent": static_mem,
                "network_egress_gbps":        0.0,
                "source":                     self.source_label,
                "timestamp":                  now.isoformat(),
            }
            self._cache[app_name] = (result, time.time())
            print(f"[digitalocean] {app_name}: cpu={cpu:.1f}%", flush=True)
            return result

        except Exception as exc:
            print(f"[digitalocean] {app_name} metrics failed: {exc}", flush=True)
            return None

    def _fetch_cpu(
        self, droplet_id: str, start: int, end: int, headers: dict
    ) -> float | None:
        """
        Returns CPU utilization % using the DigitalOcean Monitoring API.

        The agent returns cumulative CPU-second counters (like /proc/stat).
        The first data point is often the boot-cumulative total and must be
        skipped. We compute CPU% from the delta between the last two adjacent
        points across all modes:

            cpu_util = (1 - idle_delta / total_delta) * 100
        """
        resp = http.get(
            f"{self._DO_API_BASE}/monitoring/metrics/droplet/cpu",
            params={"host_id": droplet_id, "start": str(start), "end": str(end)},
            headers=headers,
            timeout=10,
        )
        resp.raise_for_status()
        results = resp.json().get("data", {}).get("result", [])
        if not results:
            return None

        # Build mode → sorted (timestamp, value) list
        series_by_mode: dict[str, list[tuple[float, float]]] = {}
        for series in results:
            mode = series.get("metric", {}).get("mode")
            if not mode:
                continue
            pts = []
            for v in series.get("values", []):
                try:
                    if v[1] not in ("NaN", "Inf", "-Inf"):
                        pts.append((float(v[0]), float(v[1])))
                except (ValueError, IndexError):
                    pass
            if pts:
                series_by_mode[mode] = sorted(pts, key=lambda x: x[0])

        if "idle" not in series_by_mode or len(series_by_mode["idle"]) < 2:
            return None

        # Use the most recent pair of adjacent points (avoids the large
        # boot-cumulative first sample emitted when the agent first starts).
        idle_pts = series_by_mode["idle"]
        t0, idle0 = idle_pts[-2]
        t1, idle1 = idle_pts[-1]
        if t1 <= t0:
            return None

        idle_delta = idle1 - idle0

        # Sum deltas across all modes for the same window
        total_delta = 0.0
        for pts in series_by_mode.values():
            pts_dict = {p[0]: p[1] for p in pts}
            if t0 in pts_dict and t1 in pts_dict:
                delta = pts_dict[t1] - pts_dict[t0]
                if delta >= 0:
                    total_delta += delta

        if total_delta <= 0 or idle_delta < 0:
            return None

        return max(0.0, min(100.0, (1.0 - idle_delta / total_delta) * 100.0))


# ══════════════════════════════════════════════════════════════════════════════
#  COMPOSITE METRICS
# ══════════════════════════════════════════════════════════════════════════════

class CompositeMetricsProvider(MetricsProvider):
    """
    Tries each provider in order and returns the first non-None result.
    Allows Prometheus (k8s apps) and DigitalOcean (DO apps) to coexist
    under the single MetricsProvider interface.
    """

    def __init__(self, providers: list[MetricsProvider]) -> None:
        self._providers = providers

    @property
    def source_label(self) -> str:
        return "composite"

    def get_metrics(self, app_name: str) -> MetricsResult | None:
        for p in self._providers:
            result = p.get_metrics(app_name)
            if result is not None:
                return result
        return None
