"""
providers/grid.py
=================
Grid carbon intensity implementations.

Concrete classes
----------------
  ElectricityMapsProvider  — live data from api.electricitymap.org
  WattTimeProvider         — live data from api.watttime.org (v3)
  EIAGridIntensityProvider — live data from api.eia.gov (US grids, free, no expiry)
  StaticFallbackProvider   — always returns the region's static fallback value
"""
from __future__ import annotations

import time
import requests as http

from .base import GridIntensityProvider, GridIntensityResult


_CACHE_TTL        = 900   # 15 min — grid intensity changes slowly
_HEALTH_CHECK_TTL = 300   # 5 min — re-probe credentials no more than once per 5 min


class ElectricityMapsProvider(GridIntensityProvider):
    """Fetches live carbon intensity from the Electricity Maps v3 API."""

    def __init__(self, token: str, base_url: str = "https://api.electricitymap.org") -> None:
        self._token    = token
        self._base_url = base_url
        self._cache: dict[str, tuple[dict, float]] = {}  # zone → (result, ts)
        self._health_ok: bool | None = None
        self._health_ts: float = 0.0

    def get_intensity(
        self,
        em_zone: str | None,
        watttime_region: str | None,
        fallback_gco2: float,
    ) -> GridIntensityResult:
        if not em_zone or not self._token:
            return _static(fallback_gco2, em_zone)

        # check cache
        if em_zone in self._cache:
            result, ts = self._cache[em_zone]
            if time.time() - ts < _CACHE_TTL:
                return result

        try:
            r = http.get(
                f"{self._base_url}/v3/carbon-intensity/latest",
                headers={"auth-token": self._token},
                params={"zone": em_zone},
                timeout=8,
            )
            r.raise_for_status()
            data = r.json()
            ci = data.get("carbonIntensity")
            if ci is not None:
                result = {
                    "intensity_gco2_kwh": round(float(ci), 2),
                    "source":             "electricity-maps",
                    "region":             em_zone,
                    "is_estimated":       data.get("isEstimated", False),
                }
                self._cache[em_zone] = (result, time.time())
                return result
        except Exception as exc:
            print(f"[electricity-maps] API error for {em_zone}: {exc}", flush=True)

        return _static(fallback_gco2, em_zone)

    def get_intensity_cached(self, em_zone, watttime_region, fallback_gco2, eia_respondent=None):
        if em_zone and em_zone in self._cache:
            result, ts = self._cache[em_zone]
            if time.time() - ts < _CACHE_TTL:
                return result
        return _static(fallback_gco2, em_zone or eia_respondent)

    def health_check(self) -> bool:
        if time.time() - self._health_ts < _HEALTH_CHECK_TTL and self._health_ok is not None:
            return self._health_ok
        try:
            r = http.get(
                f"{self._base_url}/v3/carbon-intensity/latest",
                headers={"auth-token": self._token},
                params={"zone": "DE"},
                timeout=5,
            )
            self._health_ok = r.status_code == 200
        except Exception:
            self._health_ok = False
        self._health_ts = time.time()
        return self._health_ok


class WattTimeProvider(GridIntensityProvider):
    """Fetches live marginal carbon intensity from the WattTime v3 API."""

    def __init__(
        self,
        username: str,
        password: str,
        base_url: str = "https://api.watttime.org",
    ) -> None:
        self._user     = username
        self._password = password
        self._base_url = base_url
        self._token: str | None = None
        self._token_ts  = 0.0
        self._token_ttl = 1800
        self._cache: dict[str, tuple[dict, float]] = {}
        self._health_ok: bool | None = None
        self._health_ts: float = 0.0

    # ── token management ──────────────────────────────────────────────────────
    def _login(self) -> str | None:
        if self._token and (time.time() - self._token_ts) < self._token_ttl:
            return self._token
        if not self._user or not self._password:
            return None
        try:
            r = http.get(
                f"{self._base_url}/v3/login",
                params={"username": self._user, "password": self._password},
                timeout=8,
            )
            r.raise_for_status()
            self._token    = r.json().get("token")
            self._token_ts = time.time()
            return self._token
        except Exception:
            return None

    def get_intensity(
        self,
        em_zone: str | None,
        watttime_region: str | None,
        fallback_gco2: float,
    ) -> GridIntensityResult:
        if not watttime_region:
            return _static(fallback_gco2, em_zone)

        if watttime_region in self._cache:
            result, ts = self._cache[watttime_region]
            if time.time() - ts < _CACHE_TTL:
                return result

        token = self._login()
        if token:
            try:
                r = http.get(
                    f"{self._base_url}/v3/forecast",
                    headers={"Authorization": f"Bearer {token}"},
                    params={"region": watttime_region, "signal_type": "co2_moer"},
                    timeout=8,
                )
                r.raise_for_status()
                data = r.json().get("data", [])
                if data:
                    moer  = data[0]["value"]
                    g_kwh = moer * 0.453592 / 1000.0
                    result = {
                        "intensity_gco2_kwh": round(g_kwh, 2),
                        "source":             "watttime-v3",
                        "region":             watttime_region,
                        "moer_raw_lb_mwh":    moer,
                    }
                    self._cache[watttime_region] = (result, time.time())
                    return result
            except Exception as exc:
                print(f"[watttime] API error for {watttime_region}: {exc}", flush=True)

        return _static(fallback_gco2, watttime_region)

    def health_check(self) -> bool:
        if time.time() - self._health_ts < _HEALTH_CHECK_TTL and self._health_ok is not None:
            return self._health_ok
        self._health_ok = self._login() is not None
        self._health_ts = time.time()
        return self._health_ok


class EIAGridIntensityProvider(GridIntensityProvider):
    """
    Fetches live grid carbon intensity from the US Energy Information
    Administration (EIA) Open Data API v2.

    Uses the hourly electricity generation mix by fuel type for a given
    EIA balancing authority (e.g. "NYIS" for NYISO) and computes a
    weighted-average carbon intensity using IPCC/EPA emission factors.

    Free API key: https://www.eia.gov/opendata/register.php
    Regions opt in via ``eia_respondent`` in grid-regions.json.
    """

    _BASE = "https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/"

    # gCO2e per kWh — IPCC AR6 lifecycle median values (rounded)
    _EMISSION_FACTORS: dict[str, float] = {
        "COL": 820,   # coal
        "GAS": 490,   # natural gas (combined cycle)
        "OIL": 650,   # petroleum
        "NUC": 12,    # nuclear
        "WND": 11,    # wind
        "SUN": 45,    # utility solar PV
        "WAT": 24,    # hydropower
        "GEO": 38,    # geothermal
        "BIO": 230,   # biomass / wood
        "OTH": 300,   # other (conservative average)
    }

    def __init__(self, api_key: str, cache_ttl: int = 3600) -> None:
        self._key       = api_key
        self._cache_ttl = cache_ttl
        self._cache: dict[str, tuple[GridIntensityResult, float]] = {}
        self._health_ok: bool | None = None
        self._health_ts: float = 0.0

    @property
    def name(self) -> str:
        return "eia"

    def get_intensity(
        self,
        em_zone: str | None,
        watttime_region: str | None,
        fallback_gco2: float,
        eia_respondent: str | None = None,
    ) -> GridIntensityResult:
        if not eia_respondent or not self._key:
            return _static(fallback_gco2, em_zone or eia_respondent)

        if eia_respondent in self._cache:
            result, ts = self._cache[eia_respondent]
            if time.time() - ts < self._cache_ttl:
                return result

        try:
            r = http.get(
                self._BASE,
                params={
                    "api_key":              self._key,
                    "frequency":            "hourly",
                    "data[]":               "value",
                    "facets[respondent][]": eia_respondent,
                    "sort[0][column]":      "period",
                    "sort[0][direction]":   "desc",
                    "length":               50,  # last ~50 hourly rows covers all fuel types
                },
                timeout=10,
            )
            r.raise_for_status()
            rows = r.json().get("response", {}).get("data", [])

            if not rows:
                print(f"[eia] no data for respondent={eia_respondent}", flush=True)
                return _static(fallback_gco2, eia_respondent)

            # Use the most recent period that has multiple fuel types
            latest_period = rows[0]["period"]
            gen_by_fuel: dict[str, float] = {}
            for row in rows:
                if row["period"] != latest_period:
                    break
                fuel = row.get("fueltype", "OTH").upper()
                try:
                    gen_by_fuel[fuel] = gen_by_fuel.get(fuel, 0) + float(row["value"] or 0)
                except (TypeError, ValueError):
                    pass

            total_mwh = sum(gen_by_fuel.values())
            if total_mwh <= 0:
                return _static(fallback_gco2, eia_respondent)

            weighted = sum(
                mwh * self._EMISSION_FACTORS.get(fuel, self._EMISSION_FACTORS["OTH"])
                for fuel, mwh in gen_by_fuel.items()
            )
            intensity = round(weighted / total_mwh, 2)

            result: GridIntensityResult = {
                "intensity_gco2_kwh": intensity,
                "source":             "eia-live",
                "region":             eia_respondent,
            }
            self._cache[eia_respondent] = (result, time.time())
            print(
                f"[eia] {eia_respondent} period={latest_period} "
                f"mix={dict(sorted(gen_by_fuel.items()))} → {intensity} gCO2/kWh",
                flush=True,
            )
            return result

        except Exception as exc:
            print(f"[eia] API error for {eia_respondent}: {exc}", flush=True)
            return _static(fallback_gco2, eia_respondent)

    def get_intensity_cached(self, em_zone, watttime_region, fallback_gco2, eia_respondent=None):
        if eia_respondent and eia_respondent in self._cache:
            result, ts = self._cache[eia_respondent]
            if time.time() - ts < self._cache_ttl:
                return result
        return _static(fallback_gco2, eia_respondent or em_zone)

    def get_hourly_intensity(self, eia_respondent: str, days: int = 7) -> list[dict]:
        """Return a typical 24-point hourly profile averaged over the last N days.

        Averaging across multiple days removes single-day anomalies (e.g. a sunny
        Sunday) and matches the stable pattern shown in the Build Timing chart.
        Returns 24 dicts — one per UTC hour — sorted 0→23.
        """
        if not self._key or not eia_respondent:
            return []
        cache_key = f"__h24_{eia_respondent}"
        if cache_key in self._cache:
            cached_result, ts = self._cache[cache_key]
            if time.time() - ts < 3600:
                return cached_result  # type: ignore[return-value]
        try:
            r = http.get(
                self._BASE,
                params={
                    "api_key":              self._key,
                    "frequency":            "hourly",
                    "data[]":               "value",
                    "facets[respondent][]": eia_respondent,
                    "sort[0][column]":      "period",
                    "sort[0][direction]":   "desc",
                    "length":               days * 24 * 15,  # ~10-15 fuel type rows per period
                },
                timeout=20,
            )
            r.raise_for_status()
            rows = r.json().get("response", {}).get("data", [])
            # Group rows by period
            by_period: dict[str, dict[str, float]] = {}
            for row in rows:
                period = row.get("period", "")
                fuel   = row.get("fueltype", "OTH").upper()
                try:
                    val = float(row.get("value") or 0)
                except (TypeError, ValueError):
                    continue
                if period not in by_period:
                    by_period[period] = {}
                by_period[period][fuel] = by_period[period].get(fuel, 0) + val
            # Compute per-hour-of-day averages across all days
            by_hour: dict[int, list[float]] = {}
            for period, gen in by_period.items():
                total = sum(gen.values())
                if total <= 0:
                    continue
                weighted = sum(
                    mwh * self._EMISSION_FACTORS.get(fuel, self._EMISSION_FACTORS["OTH"])
                    for fuel, mwh in gen.items()
                )
                try:
                    hour = int(period.split("T")[1])
                except (IndexError, ValueError):
                    continue
                by_hour.setdefault(hour, []).append(weighted / total)
            result: list[dict] = []
            for hour in range(24):
                samples = by_hour.get(hour, [])
                if samples:
                    result.append({
                        "hour": hour,
                        "intensity_gco2_kwh": round(sum(samples) / len(samples), 2),
                        "period": f"{days}d-avg-{hour:02d}",
                    })
            print(
                f"[eia] hourly profile {eia_respondent}: {len(result)} hours averaged over "
                f"{len(by_period)} periods from {days}d",
                flush=True,
            )
            self._cache[cache_key] = (result, time.time())  # type: ignore[assignment]
            return result
        except Exception as exc:
            print(f"[eia] hourly error for {eia_respondent}: {exc}", flush=True)
            return []

    def health_check(self) -> bool:
        # EIA is a free API — presence of a key is sufficient to show it in the UI.
        # Actual failures are handled gracefully in get_intensity via static fallback.
        return bool(self._key)


class StaticFallbackProvider(GridIntensityProvider):
    """Always returns the region's static fallback value. No network calls."""

    def get_intensity(
        self,
        em_zone: str | None,
        watttime_region: str | None,
        fallback_gco2: float,
    ) -> GridIntensityResult:
        return _static(fallback_gco2, em_zone or watttime_region)


# ── helpers ───────────────────────────────────────────────────────────────────

def _static(fallback_gco2: float, region: str | None) -> GridIntensityResult:
    return {
        "intensity_gco2_kwh": fallback_gco2,
        "source":             "static-fallback",
        "region":             region or "unknown",
    }
