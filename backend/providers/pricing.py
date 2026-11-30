"""
Live cloud pricing cache.

Fetches on-demand instance prices from:
  AWS   – public bulk pricing JSON (no auth, regional large file)
  Azure – Azure Retail Prices OData API (no auth, targeted OData filter)
  GCP   – Cloud Billing API (GCP_BILLING_API_KEY, SKU-based calculation)
  DO    – DigitalOcean Sizes API (DO_API_TOKEN, tiny response)

Usage:
  pricing.refresh(do_token, gcp_key)  # blocking, call in background thread
  pricing.get_price("aws-m5-2xlarge") # returns float or None
"""

from __future__ import annotations

import time
from typing import Optional
import requests as http

_TIMEOUT = 25  # seconds per external call

# ── Static fallbacks (from server JSON files) ────────────────────────────────
_STATIC: dict[str, float] = {
    "aws-c5-4xlarge":    0.680,
    "aws-m5-2xlarge":    0.384,
    "azure-d2s-v3":      0.096,
    "azure-d4s-v3":      0.192,
    "gcp-n2-standard-4": 0.19453,
    "do-basic-2vcpu":    0.025,
}

# ── Live cache (pre-seeded with statics so get_price() always returns a value) ──
_cache: dict[str, float | None] = dict(_STATIC)
_cache_sources: dict[str, str] = {k: "static" for k in _STATIC}
_cache_ts: float = 0.0

# ── Provider lookup tables ────────────────────────────────────────────────────

# AWS: server_key → (instance_type, region)
_AWS: dict[str, tuple[str, str]] = {
    "aws-c5-4xlarge": ("c5.4xlarge", "us-east-1"),
    "aws-m5-2xlarge": ("m5.2xlarge", "us-east-1"),
}

# Azure: server_key → (sku, arm_region)
_AZURE: dict[str, tuple[str, str]] = {
    "azure-d2s-v3": ("Standard_D2s_v3", "eastus"),
    "azure-d4s-v3": ("Standard_D4s_v3", "eastus"),
}

# GCP: server_key → (vcpus, ram_gb, region, instance_family)
# price = vcpus * vcpu_price + ram_gb * ram_price from Cloud Billing API SKUs
_GCP: dict[str, tuple[int, float, str, str]] = {
    "gcp-n2-standard-4": (4, 16.0, "us-central1", "N2"),
}

# DO: server_key → size_slug (from /v2/sizes)
_DO: dict[str, str] = {
    "do-basic-2vcpu": "s-2vcpu-2gb",
}


# ── Public API ────────────────────────────────────────────────────────────────

def get_price(server_key: str) -> Optional[float]:
    """Return cached price (live if available, static fallback otherwise)."""
    return _cache.get(server_key)


def get_source(server_key: str) -> str:
    """Return data source for a server key's price."""
    return _cache_sources.get(server_key, "unknown")


def cache_ts() -> float:
    """Return Unix timestamp of last successful cache refresh."""
    return _cache_ts


def cache_summary() -> dict:
    """Return full cache state for the /api/pricing debug endpoint."""
    return {
        "prices": {k: v for k, v in _cache.items() if v is not None},
        "sources": dict(_cache_sources),
        "last_refreshed_ts": _cache_ts,
    }


# ── AWS ───────────────────────────────────────────────────────────────────────

def _fetch_aws() -> dict[str, float]:
    """Download AWS bulk pricing JSON per region, extract on-demand Linux prices."""
    # Group targets by region to minimize downloads
    by_region: dict[str, dict[str, str]] = {}  # region → {server_key: instance_type}
    for skey, (itype, region) in _AWS.items():
        by_region.setdefault(region, {})[skey] = itype

    result: dict[str, float] = {}

    for region, targets in by_region.items():
        url = (
            f"https://pricing.us-east-1.amazonaws.com"
            f"/offers/v1.0/aws/AmazonEC2/current/{region}/index.json"
        )
        print(f"[pricing] AWS {region}: fetching bulk JSON (may take 15-30s)…", flush=True)
        try:
            resp = http.get(url, timeout=_TIMEOUT, headers={"Accept-Encoding": "gzip, deflate"})
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:
            print(f"[pricing] AWS {region} failed: {exc}", flush=True)
            continue

        products = data.get("products", {})
        terms_od = data.get("terms", {}).get("OnDemand", {})

        # instance_type value → server_key
        itype_to_key = {v: k for k, v in targets.items()}

        # Find SKUs matching each target instance type
        type_sku: dict[str, str] = {}  # instance_type → sku_id
        for sku_id, prod in products.items():
            if prod.get("productFamily") != "Compute Instance":
                continue
            a = prod.get("attributes", {})
            itype = a.get("instanceType", "")
            if (itype in itype_to_key
                    and a.get("operatingSystem") == "Linux"
                    and a.get("tenancy") == "Shared"
                    and a.get("capacitystatus") == "Used"
                    and a.get("preInstalledSw") == "NA"):
                type_sku[itype] = sku_id

        for itype, sku_id in type_sku.items():
            for offer in terms_od.get(sku_id, {}).values():
                for dim in offer.get("priceDimensions", {}).values():
                    if dim.get("unit") == "Hrs":
                        try:
                            p = float(dim["pricePerUnit"]["USD"])
                            if p > 0:
                                skey = itype_to_key[itype]
                                result[skey] = p
                                print(f"[pricing] AWS {skey} ({itype}): ${p:.4f}/hr (live)", flush=True)
                        except (KeyError, ValueError, TypeError):
                            pass

    return result


# ── Azure ─────────────────────────────────────────────────────────────────────

def _fetch_azure() -> dict[str, float]:
    """Fetch on-demand Linux prices via Azure Retail Prices OData API."""
    result: dict[str, float] = {}
    for skey, (sku, region) in _AZURE.items():
        url = "https://prices.azure.com/api/retail/prices"
        params = {
            "$filter": (
                f"serviceName eq 'Virtual Machines'"
                f" and armSkuName eq '{sku}'"
                f" and armRegionName eq '{region}'"
                f" and priceType eq 'Consumption'"
            )
        }
        try:
            resp = http.get(url, params=params, timeout=_TIMEOUT)
            resp.raise_for_status()
            items = resp.json().get("Items", [])
            for item in items:
                name = item.get("productName", "").lower()
                sku_name = item.get("skuName", "").lower()
                if ("windows" not in name
                        and "spot" not in sku_name
                        and "low priority" not in sku_name):
                    price = float(item["retailPrice"])
                    result[skey] = price
                    print(f"[pricing] Azure {skey} ({sku}): ${price:.4f}/hr (live)", flush=True)
                    break
        except Exception as exc:
            print(f"[pricing] Azure {skey} failed: {exc}", flush=True)
    return result


# ── GCP ───────────────────────────────────────────────────────────────────────

def _nanos_to_usd(units: str, nanos: int) -> float:
    return float(units or 0) + nanos / 1_000_000_000.0


def _fetch_gcp(api_key: str) -> dict[str, float]:
    """Fetch Compute Engine SKUs and compute per-instance prices from vCPU + RAM rates."""
    if not api_key:
        return {}

    service_id = "6F81-5844-456A"  # Compute Engine
    all_skus: list[dict] = []
    page_token: Optional[str] = None

    try:
        while True:
            params: dict = {"key": api_key, "currencyCode": "USD", "pageSize": 5000}
            if page_token:
                params["pageToken"] = page_token
            resp = http.get(
                f"https://cloudbilling.googleapis.com/v1/services/{service_id}/skus",
                params=params, timeout=_TIMEOUT
            )
            resp.raise_for_status()
            body = resp.json()
            all_skus.extend(body.get("skus", []))
            page_token = body.get("nextPageToken")
            if not page_token:
                break
        print(f"[pricing] GCP: fetched {len(all_skus)} SKUs", flush=True)
    except Exception as exc:
        print(f"[pricing] GCP SKU fetch failed: {exc}", flush=True)
        return {}

    result: dict[str, float] = {}

    for skey, (vcpus, ram_gb, region, family) in _GCP.items():
        vcpu_price: Optional[float] = None
        ram_price: Optional[float] = None
        fam = family.upper()

        for sku in all_skus:
            cat = sku.get("category", {})
            if cat.get("usageType") != "OnDemand":
                continue
            regions = sku.get("serviceRegions", [])
            # Empty serviceRegions means global; non-empty must include our region
            if regions and region not in regions:
                continue

            desc = sku.get("description", "")

            def _sku_price(s: dict) -> Optional[float]:
                info = s.get("pricingInfo", [])
                if not info:
                    return None
                tiers = info[0].get("pricingExpression", {}).get("tieredRates", [])
                if not tiers:
                    return None
                up = tiers[0].get("unitPrice", {})
                return _nanos_to_usd(str(up.get("units", "0")), int(up.get("nanos", 0)))

            if vcpu_price is None and f"{fam} Instance Core" in desc:
                vcpu_price = _sku_price(sku)
            elif ram_price is None and f"{fam} Instance Ram" in desc:
                ram_price = _sku_price(sku)

            if vcpu_price is not None and ram_price is not None:
                break

        if vcpu_price is not None and ram_price is not None:
            price = vcpus * vcpu_price + ram_gb * ram_price
            result[skey] = price
            print(
                f"[pricing] GCP {skey}: ${price:.5f}/hr "
                f"(vcpu@{vcpu_price:.6f} ram@{ram_price:.6f})",
                flush=True,
            )
        else:
            print(
                f"[pricing] GCP {skey}: incomplete (vcpu={vcpu_price}, ram={ram_price}), fallback",
                flush=True,
            )

    return result


# ── DigitalOcean ──────────────────────────────────────────────────────────────

def _fetch_do(do_token: str) -> dict[str, float]:
    """Fetch all droplet sizes and extract prices by slug."""
    if not do_token:
        return {}
    try:
        resp = http.get(
            "https://api.digitalocean.com/v2/sizes",
            headers={"Authorization": f"Bearer {do_token}"},
            timeout=_TIMEOUT,
        )
        resp.raise_for_status()
        sizes = {s["slug"]: s for s in resp.json().get("sizes", [])}
        result: dict[str, float] = {}
        for skey, slug in _DO.items():
            if slug in sizes:
                price = float(sizes[slug]["price_hourly"])
                result[skey] = price
                print(f"[pricing] DO {skey} ({slug}): ${price:.5f}/hr (live)", flush=True)
            else:
                print(f"[pricing] DO {skey}: slug '{slug}' not found in sizes", flush=True)
        return result
    except Exception as exc:
        print(f"[pricing] DO fetch failed: {exc}", flush=True)
        return {}


# ── Main refresh ──────────────────────────────────────────────────────────────

def refresh(do_token: str = "", gcp_key: str = "") -> dict:
    """
    Blocking refresh: fetch live prices from all providers.
    Falls back to static on any per-provider failure.
    Azure and DO are fast (< 2s each); GCP < 10s; AWS can take 15-30s.
    """
    global _cache, _cache_sources, _cache_ts

    new_cache: dict[str, float | None] = dict(_STATIC)
    new_sources: dict[str, str] = {k: "static" for k in _STATIC}

    # Fast providers first
    for skey, price in _fetch_azure().items():
        new_cache[skey] = price
        new_sources[skey] = "azure-live"

    for skey, price in _fetch_do(do_token).items():
        new_cache[skey] = price
        new_sources[skey] = "do-live"

    for skey, price in _fetch_gcp(gcp_key).items():
        new_cache[skey] = price
        new_sources[skey] = "gcp-live"

    # AWS last — large file download, may time out
    for skey, price in _fetch_aws().items():
        new_cache[skey] = price
        new_sources[skey] = "aws-live"

    _cache = new_cache
    _cache_sources = new_sources
    _cache_ts = time.time()

    live = sum(1 for s in new_sources.values() if s != "static")
    print(f"[pricing] refresh complete: {live}/{len(new_sources)} live prices", flush=True)

    return {
        "sources": new_sources,
        "prices": {k: v for k, v in new_cache.items() if v is not None},
        "live_count": live,
        "static_count": len(new_sources) - live,
        "ts": _cache_ts,
    }
