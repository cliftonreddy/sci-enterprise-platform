"""
providers/boavizta.py
=====================
Fetches embodied carbon for a cloud instance from the Boavizta public API.
Used only for custom-submitted apps (/api/sci/custom).
Falls back to None on any failure so the caller can use the cached value.

API docs: https://api.boavizta.org/docs
"""
from __future__ import annotations

import requests
from typing import Optional

BOAVIZTA_BASE = "https://api.boavizta.org"
_TIMEOUT = 8  # seconds — fast fail so the custom endpoint stays snappy

# Map our provider names to Boavizta vendor slugs
_VENDOR_MAP: dict[str, str] = {
    "AWS":          "aws",
    "Azure":        "azure",
    "GCP":          "gcp",
    "Google":       "gcp",
}


def get_embodied_carbon_gco2e(
    provider: str,
    instance_type: str,
    cpu_utilization_percent: float = 50.0,
) -> Optional[float]:
    """
    Return the total allocated embodied carbon (gCO2eq) for one instance,
    amortised over a 4-year lifespan (Boavizta default).

    Returns None when:
      - provider is not supported (DigitalOcean, On-Premises, vSphere…)
      - Boavizta doesn't recognise the instance type
      - The API call fails or times out
    """
    vendor = _VENDOR_MAP.get(provider)
    if not vendor:
        return None  # unsupported provider — caller uses cached value

    try:
        resp = requests.get(
            f"{BOAVIZTA_BASE}/v1/cloud/instance",
            params={
                "provider":               vendor,
                "instance_type":          instance_type,
                "usage[time_workload]":   cpu_utilization_percent,
                "verbose":                "false",
            },
            timeout=_TIMEOUT,
        )
        if not resp.ok:
            return None

        data = resp.json()
        # Boavizta returns manufacture GWP in kgCO2eq
        kg = (
            data.get("impacts", {})
                .get("gwp", {})
                .get("embedded", {})
                .get("value")
        )
        if kg is None:
            return None

        return float(kg) * 1000  # convert kg → g

    except Exception:
        return None
