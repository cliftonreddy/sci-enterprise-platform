#!/usr/bin/env python3
"""
Load test — 50 concurrent requests against the SCI platform backend.

Usage:
    python load_test.py                        # defaults to http://localhost:5000
    python load_test.py --url http://localhost:5000
    python load_test.py --concurrency 100      # override concurrency
    python load_test.py --scenario custom      # run only the custom-SCI scenario

Scenarios:
    health   — GET /api/health  (baseline, near-zero backend work)
    apps     — GET /api/apps    (medium: reads in-memory cache)
    sci_all  — GET /api/sci/all (medium-heavy: computes SCI for every loaded app)
    custom   — POST /api/sci/custom (heavy: hits external grid/pricing APIs)
    all      — runs all four in sequence (default)
"""

import argparse
import statistics
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

# -- helpers -------------------------------------------------------------------

def _report(label: str, results: list[dict]) -> None:
    ok      = [r for r in results if r["ok"]]
    failed  = [r for r in results if not r["ok"]]
    times   = sorted(r["ms"] for r in ok)

    print(f"\n{'-'*60}")
    print(f"  {label}")
    print(f"{'-'*60}")
    print(f"  Total requests : {len(results)}")
    print(f"  Succeeded      : {len(ok)}")
    print(f"  Failed         : {len(failed)}")

    if times:
        p = lambda pct: times[int(len(times) * pct / 100)]
        print(f"  Min            : {min(times):.0f} ms")
        print(f"  Median (p50)   : {statistics.median(times):.0f} ms")
        print(f"  p95            : {p(95):.0f} ms")
        print(f"  p99            : {p(99):.0f} ms")
        print(f"  Max            : {max(times):.0f} ms")

    if failed:
        print(f"\n  Errors:")
        for r in failed[:5]:
            print(f"    HTTP {r['status']}  {r.get('error', '')[:120]}")
        if len(failed) > 5:
            print(f"    ... and {len(failed) - 5} more")


def _run(fn, concurrency: int, label: str) -> None:
    wall_start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        futures = [pool.submit(fn) for _ in range(concurrency)]
        results = [f.result() for f in as_completed(futures)]
    wall_ms = (time.perf_counter() - wall_start) * 1000
    _report(label, results)
    print(f"  Wall-clock     : {wall_ms:.0f} ms  ({concurrency} requests in parallel)")


# -- scenario functions --------------------------------------------------------

def scenario_health(base_url: str, concurrency: int) -> None:
    def call():
        s = time.perf_counter()
        try:
            r = requests.get(f"{base_url}/api/health", timeout=30)
            return {"ok": r.status_code == 200, "status": r.status_code,
                    "ms": (time.perf_counter() - s) * 1000}
        except Exception as e:
            return {"ok": False, "status": 0, "ms": (time.perf_counter() - s) * 1000, "error": str(e)}

    _run(call, concurrency, f"GET /api/health  ({concurrency} concurrent)")


def scenario_apps(base_url: str, concurrency: int) -> None:
    def call():
        s = time.perf_counter()
        try:
            r = requests.get(f"{base_url}/api/apps", timeout=30)
            return {"ok": r.status_code == 200, "status": r.status_code,
                    "ms": (time.perf_counter() - s) * 1000}
        except Exception as e:
            return {"ok": False, "status": 0, "ms": (time.perf_counter() - s) * 1000, "error": str(e)}

    _run(call, concurrency, f"GET /api/apps  ({concurrency} concurrent)")


def scenario_sci_all(base_url: str, concurrency: int) -> None:
    def call():
        s = time.perf_counter()
        try:
            r = requests.get(f"{base_url}/api/sci/all", timeout=60)
            return {"ok": r.status_code == 200, "status": r.status_code,
                    "ms": (time.perf_counter() - s) * 1000}
        except Exception as e:
            return {"ok": False, "status": 0, "ms": (time.perf_counter() - s) * 1000, "error": str(e)}

    _run(call, concurrency, f"GET /api/sci/all  ({concurrency} concurrent)")


def scenario_custom(base_url: str, concurrency: int, server_type: str, region_name: str) -> None:
    payload = {
        "app_name":                     "LoadTest",
        "server_type":                  server_type,
        "region":                       region_name,
        "server_count":                 2,
        "cpu_utilization_percent":      40,
        "memory_utilization_percent":   50,
        "network_egress_gbps":          0.1,
        "functional_unit_per_hour":     10000,
        "grid_source":                  "electricitymaps",
    }

    def call():
        s = time.perf_counter()
        try:
            r = requests.post(f"{base_url}/api/sci/custom", json=payload, timeout=60)
            return {"ok": r.status_code == 200, "status": r.status_code,
                    "ms": (time.perf_counter() - s) * 1000,
                    "error": r.text[:200] if r.status_code != 200 else ""}
        except Exception as e:
            return {"ok": False, "status": 0, "ms": (time.perf_counter() - s) * 1000, "error": str(e)}

    _run(call, concurrency, f"POST /api/sci/custom  ({concurrency} concurrent)")


# -- bootstrap -----------------------------------------------------------------

def _pick_valid_server_and_region(base_url: str) -> tuple[str, str]:
    """Pull the first available server type and region from the live API."""
    try:
        data = requests.get(f"{base_url}/api/servers", timeout=10).json()
        server_list = data.get("servers", [])
        server_type = server_list[0]["name"] if server_list else "m5.2xlarge"
    except Exception:
        server_type = "m5.2xlarge"

    try:
        data = requests.get(f"{base_url}/api/regions", timeout=10).json()
        region_list = data.get("regions", [])
        region_name = region_list[0]["name"] if region_list else "us-east-1"
    except Exception:
        region_name = "us-east-1"

    return server_type, region_name


# -- main ----------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description="SCI platform load test")
    parser.add_argument("--url",         default="http://localhost:5000", help="Backend base URL")
    parser.add_argument("--concurrency", type=int, default=50,            help="Number of concurrent requests")
    parser.add_argument("--scenario",    default="all",
                        choices=["health", "apps", "sci_all", "custom", "all"],
                        help="Which scenario to run")
    args = parser.parse_args()

    print(f"\nSCI Platform Load Test")
    print(f"Target : {args.url}")
    print(f"Workers: {args.concurrency} concurrent")

    # Verify the backend is reachable before starting
    try:
        r = requests.get(f"{args.url}/api/health", timeout=5)
        print(f"Health : HTTP {r.status_code} OK")
    except Exception as e:
        print(f"\nERROR: Cannot reach backend at {args.url}\n  {e}")
        return

    server_type, region_name = _pick_valid_server_and_region(args.url)
    print(f"Server : {server_type}")
    print(f"Region : {region_name}")

    run_all    = args.scenario == "all"
    n          = args.concurrency

    if run_all or args.scenario == "health":
        scenario_health(args.url, n)

    if run_all or args.scenario == "apps":
        scenario_apps(args.url, n)

    if run_all or args.scenario == "sci_all":
        scenario_sci_all(args.url, n)

    if run_all or args.scenario == "custom":
        scenario_custom(args.url, n, server_type, region_name)

    print(f"\n{'-'*60}")
    print("  Done.")
    print(f"{'-'*60}\n")


if __name__ == "__main__":
    main()
