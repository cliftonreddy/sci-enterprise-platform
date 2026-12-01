"""
Live cloud pricing cache.

Fetches on-demand instance prices from:
  AWS   – AWS Pricing API via boto3 (pricing:GetProducts, targeted per instance+region)
  Azure – Azure Retail Prices OData API (no auth, targeted OData filter)
  GCP   – Cloud Billing API (GCP_BILLING_API_KEY, SKU-based calculation)
  DO    – DigitalOcean Sizes API (DO_API_TOKEN, tiny response)

Usage:
  pricing.refresh(do_token, gcp_key, aws_key, aws_secret)  # blocking, call in background thread
  pricing.get_price("aws-m5-2xlarge")                      # default region price
  pricing.get_price_for_region("aws-m5-2xlarge", "us-west-2")  # regional price (on-demand, cached)
"""

from __future__ import annotations

import json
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

# ── Regional price cache — on-demand lookups for region relocation cost deltas ──
_regional_cache: dict[tuple[str, str], float] = {}  # (server_key, region) → price/hr

# ── GCP SKU cache — stored during refresh() for regional lookups without extra API calls ──
_gcp_skus_cache: list = []

# ── AWS credentials — stored during refresh() for on-demand regional lookups ──
_aws_key_cached: str = ""
_aws_secret_cached: str = ""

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


def get_price_for_region(server_key: str, region: str) -> Optional[float]:
    """Return price/hr for a server in a specific region (may differ from default).
    Results are cached. Used for region relocation cost delta calculations.
    GCP uses cached SKUs (instant). AWS uses boto3. Azure uses OData.
    """
    cache_key = (server_key, region)
    if cache_key in _regional_cache:
        return _regional_cache[cache_key]

    price: Optional[float] = None

    if server_key in _GCP:
        vcpus, ram_gb, _, family = _GCP[server_key]
        price = _gcp_price_for_region(vcpus, ram_gb, region, family)

    elif server_key in _AWS:
        itype, default_region = _AWS[server_key]
        if region == default_region:
            price = get_price(server_key)
        else:
            location = _AWS_REGION_LOCATION.get(region)
            if location:
                price = _aws_boto3_price(itype, location, _aws_key_cached, _aws_secret_cached)

    elif server_key in _AZURE:
        sku, default_region = _AZURE[server_key]
        if region == default_region:
            price = get_price(server_key)
        else:
            price = _azure_odata_price(sku, region)

    elif server_key in _DO:
        price = get_price(server_key)  # DO pricing is uniform across regions

    if price is not None:
        _regional_cache[cache_key] = price
        print(f"[pricing] regional cache: {server_key}@{region} = ${price:.4f}/hr", flush=True)

    return price


def cache_summary() -> dict:
    """Return full cache state for the /api/pricing debug endpoint."""
    return {
        "prices": {k: v for k, v in _cache.items() if v is not None},
        "sources": dict(_cache_sources),
        "last_refreshed_ts": _cache_ts,
    }


# ── AWS ───────────────────────────────────────────────────────────────────────

# AWS region code → human-readable location name used in the Pricing API
_AWS_REGION_LOCATION: dict[str, str] = {
    "us-east-1":      "US East (N. Virginia)",
    "us-east-2":      "US East (Ohio)",
    "us-west-1":      "US West (N. California)",
    "us-west-2":      "US West (Oregon)",
    "eu-west-1":      "Europe (Ireland)",
    "eu-west-2":      "Europe (London)",
    "eu-west-3":      "Europe (Paris)",
    "eu-central-1":   "Europe (Frankfurt)",
    "eu-north-1":     "Europe (Stockholm)",
    "ap-southeast-1": "Asia Pacific (Singapore)",
    "ap-southeast-2": "Asia Pacific (Sydney)",
    "ap-northeast-1": "Asia Pacific (Tokyo)",
    "ap-south-1":     "Asia Pacific (Mumbai)",
    "sa-east-1":      "South America (Sao Paulo)",
    "ca-central-1":   "Canada (Central)",
}


def _fetch_aws(aws_key: str = "", aws_secret: str = "") -> dict[str, float]:
    """Fetch targeted EC2 on-demand Linux prices via AWS Pricing API (boto3).
    Falls back to bulk JSON download if credentials are not provided.
    """
    if aws_key and aws_secret:
        return _fetch_aws_boto3(aws_key, aws_secret)
    return _fetch_aws_bulk()


def _fetch_aws_boto3(aws_key: str, aws_secret: str) -> dict[str, float]:
    """Targeted AWS Pricing API — one GetProducts call per instance+region."""
    try:
        import boto3
        client = boto3.client(
            "pricing",
            region_name="us-east-1",  # Pricing API only available in us-east-1 / ap-south-1
            aws_access_key_id=aws_key,
            aws_secret_access_key=aws_secret,
        )
    except Exception as exc:
        print(f"[pricing] AWS boto3 init failed: {exc}", flush=True)
        return _fetch_aws_bulk()

    result: dict[str, float] = {}

    for skey, (itype, region) in _AWS.items():
        location = _AWS_REGION_LOCATION.get(region)
        if not location:
            print(f"[pricing] AWS {skey}: unknown region '{region}', skipping", flush=True)
            continue
        try:
            resp = client.get_products(
                ServiceCode="AmazonEC2",
                Filters=[
                    {"Type": "TERM_MATCH", "Field": "instanceType",    "Value": itype},
                    {"Type": "TERM_MATCH", "Field": "location",        "Value": location},
                    {"Type": "TERM_MATCH", "Field": "operatingSystem", "Value": "Linux"},
                    {"Type": "TERM_MATCH", "Field": "tenancy",         "Value": "Shared"},
                    {"Type": "TERM_MATCH", "Field": "preInstalledSw",  "Value": "NA"},
                    {"Type": "TERM_MATCH", "Field": "capacitystatus",  "Value": "Used"},
                ],
                FormatVersion="aws_v1",
                MaxResults=5,
            )
            for item_str in resp.get("PriceList", []):
                item = json.loads(item_str)
                terms = item.get("terms", {}).get("OnDemand", {})
                for offer in terms.values():
                    for dim in offer.get("priceDimensions", {}).values():
                        if dim.get("unit") == "Hrs":
                            p = float(dim["pricePerUnit"]["USD"])
                            if p > 0:
                                result[skey] = p
                                print(f"[pricing] AWS {skey} ({itype} @ {region}): ${p:.4f}/hr (boto3-live)", flush=True)
                                break
                    if skey in result:
                        break
        except Exception as exc:
            print(f"[pricing] AWS {skey} boto3 failed: {exc}", flush=True)

    return result


def _fetch_aws_bulk() -> dict[str, float]:
    """Fallback: download AWS bulk pricing JSON per region (~60MB, slow)."""
    by_region: dict[str, dict[str, str]] = {}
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
            print(f"[pricing] AWS {region} bulk failed: {exc}", flush=True)
            continue

        products = data.get("products", {})
        terms_od = data.get("terms", {}).get("OnDemand", {})
        itype_to_key = {v: k for k, v in targets.items()}
        type_sku: dict[str, str] = {}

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
                                print(f"[pricing] AWS {skey} ({itype}): ${p:.4f}/hr (bulk-live)", flush=True)
                        except (KeyError, ValueError, TypeError):
                            pass

    return result


# ── Shared regional helpers ───────────────────────────────────────────────────

def _gcp_sku_price(sku: dict) -> Optional[float]:
    info = sku.get("pricingInfo", [])
    if not info:
        return None
    tiers = info[0].get("pricingExpression", {}).get("tieredRates", [])
    if not tiers:
        return None
    up = tiers[0].get("unitPrice", {})
    return _nanos_to_usd(str(up.get("units", "0")), int(up.get("nanos", 0)))


def _gcp_price_for_region(vcpus: int, ram_gb: float, region: str, family: str) -> Optional[float]:
    """Calculate GCP instance price for any region using cached SKUs."""
    if not _gcp_skus_cache:
        return None
    vcpu_price: Optional[float] = None
    ram_price: Optional[float] = None
    fam = family.upper()
    for sku in _gcp_skus_cache:
        if sku.get("category", {}).get("usageType") != "OnDemand":
            continue
        regions = sku.get("serviceRegions", [])
        if regions and region not in regions:
            continue
        desc = sku.get("description", "")
        if vcpu_price is None and f"{fam} Instance Core" in desc:
            vcpu_price = _gcp_sku_price(sku)
        elif ram_price is None and f"{fam} Instance Ram" in desc:
            ram_price = _gcp_sku_price(sku)
        if vcpu_price is not None and ram_price is not None:
            break
    if vcpu_price is not None and ram_price is not None:
        return vcpus * vcpu_price + ram_gb * ram_price
    return None


def _aws_boto3_price(itype: str, location: str, aws_key: str, aws_secret: str) -> Optional[float]:
    """Single targeted AWS Pricing API call for one instance type + location."""
    if not (aws_key and aws_secret):
        return None
    try:
        import boto3
        client = boto3.client(
            "pricing", region_name="us-east-1",
            aws_access_key_id=aws_key, aws_secret_access_key=aws_secret,
        )
        resp = client.get_products(
            ServiceCode="AmazonEC2",
            Filters=[
                {"Type": "TERM_MATCH", "Field": "instanceType",    "Value": itype},
                {"Type": "TERM_MATCH", "Field": "location",        "Value": location},
                {"Type": "TERM_MATCH", "Field": "operatingSystem", "Value": "Linux"},
                {"Type": "TERM_MATCH", "Field": "tenancy",         "Value": "Shared"},
                {"Type": "TERM_MATCH", "Field": "preInstalledSw",  "Value": "NA"},
                {"Type": "TERM_MATCH", "Field": "capacitystatus",  "Value": "Used"},
            ],
            FormatVersion="aws_v1", MaxResults=5,
        )
        for item_str in resp.get("PriceList", []):
            item = json.loads(item_str)
            for offer in item.get("terms", {}).get("OnDemand", {}).values():
                for dim in offer.get("priceDimensions", {}).values():
                    if dim.get("unit") == "Hrs":
                        p = float(dim["pricePerUnit"]["USD"])
                        if p > 0:
                            return p
    except Exception as exc:
        print(f"[pricing] AWS boto3 regional {itype}@{location} failed: {exc}", flush=True)
    return None


def _azure_odata_price(sku: str, region: str) -> Optional[float]:
    """Single targeted Azure Retail Prices OData call for one SKU + region."""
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
        for item in resp.json().get("Items", []):
            name = item.get("productName", "").lower()
            sku_name = item.get("skuName", "").lower()
            if "windows" not in name and "spot" not in sku_name and "low priority" not in sku_name:
                return float(item["retailPrice"])
    except Exception as exc:
        print(f"[pricing] Azure OData regional {sku}@{region} failed: {exc}", flush=True)
    return None


# ── Azure ─────────────────────────────────────────────────────────────────────

def _fetch_azure() -> dict[str, float]:
    """Fetch on-demand Linux prices via Azure Retail Prices OData API."""
    result: dict[str, float] = {}
    for skey, (sku, region) in _AZURE.items():
        price = _azure_odata_price(sku, region)
        if price is not None:
            result[skey] = price
            print(f"[pricing] Azure {skey} ({sku}): ${price:.4f}/hr (live)", flush=True)
        else:
            print(f"[pricing] Azure {skey} failed", flush=True)
    return result


# ── GCP ───────────────────────────────────────────────────────────────────────

def _nanos_to_usd(units: str, nanos: int) -> float:
    return float(units or 0) + nanos / 1_000_000_000.0


def _fetch_gcp(api_key: str) -> dict[str, float]:
    """Fetch Compute Engine SKUs and compute per-instance prices from vCPU + RAM rates.
    Stores all SKUs in _gcp_skus_cache for on-demand regional lookups.
    """
    global _gcp_skus_cache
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
        _gcp_skus_cache = all_skus  # store for regional lookups
        print(f"[pricing] GCP: fetched {len(all_skus)} SKUs", flush=True)
    except Exception as exc:
        print(f"[pricing] GCP SKU fetch failed: {exc}", flush=True)
        return {}

    result: dict[str, float] = {}

    for skey, (vcpus, ram_gb, region, family) in _GCP.items():
        price = _gcp_price_for_region(vcpus, ram_gb, region, family)
        if price is not None:
            result[skey] = price
            print(f"[pricing] GCP {skey}: ${price:.5f}/hr", flush=True)
        else:
            print(f"[pricing] GCP {skey}: incomplete SKU data, fallback", flush=True)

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

def refresh(do_token: str = "", gcp_key: str = "", aws_key: str = "", aws_secret: str = "") -> dict:
    """
    Blocking refresh: fetch live prices from all providers.
    Falls back to static on any per-provider failure.
    Azure and DO are fast (< 2s each); GCP < 10s.
    AWS: instant via boto3 if credentials provided, otherwise 15-30s bulk JSON.
    """
    global _cache, _cache_sources, _cache_ts, _aws_key_cached, _aws_secret_cached
    _aws_key_cached = aws_key
    _aws_secret_cached = aws_secret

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

    # AWS — fast if boto3 credentials available, slow bulk fallback otherwise
    aws_source = "aws-boto3-live" if (aws_key and aws_secret) else "aws-bulk-live"
    for skey, price in _fetch_aws(aws_key, aws_secret).items():
        new_cache[skey] = price
        new_sources[skey] = aws_source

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
