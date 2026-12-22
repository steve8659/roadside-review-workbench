"""Read projected public FMCSA rows and save aggregate counts only."""

from collections import Counter
from datetime import datetime, timezone
from json import dump, load
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

PORTAL = "https://data.transportation.gov"
LIMIT = 500
SOURCES = {
    "inspection": ("rbkj-cgst", "SMS Input – Inspection", ("insp_level_id", "oos_total")),
    "crash": ("4wxs-vbns", "SMS Input – Crash", ("injuries", "fatalities", "tow_away")),
    "census": ("az4n-8mr2", "Company Census File", ("status_code", "carrier_operation", "power_units")),
}


def count_int(value):
    try:
        return int(value)
    except (ValueError, TypeError):
        return None


def profile(kind, rows):
    if kind == "inspection":
        levels = Counter(row.get("insp_level_id", "missing") for row in rows)
        return {"inspectionLevel": dict(sorted(levels.items())),
                "withOutOfServiceViolations": sum((count_int(row.get("oos_total")) or 0) > 0 for row in rows)}
    if kind == "crash":
        return {"withReportedInjuries": sum((count_int(row.get("injuries")) or 0) > 0 for row in rows),
                "withReportedFatalities": sum((count_int(row.get("fatalities")) or 0) > 0 for row in rows),
                "towAwayValue": dict(sorted(Counter(row.get("tow_away", "missing") for row in rows).items()))}
    powers = [count_int(row.get("power_units")) for row in rows]
    return {"registrationStatus": dict(sorted(Counter(row.get("status_code", "missing") for row in rows).items())),
            "powerUnitCountPresent": sum(value is not None for value in powers),
            "powerUnitCountPositive": sum(value is not None and value > 0 for value in powers)}


def read_json(url):
    with urlopen(Request(url, headers={"User-Agent": "RoadsideReviewPortfolio/1.0"}), timeout=45) as handle:
        return load(handle)


def main():
    output = {"retrievedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "method": "First 500 rows ordered by Socrata row ID. Descriptive profiles of a convenience sample.",
              "sources": []}
    for kind, (dataset_id, title, fields) in SOURCES.items():
        metadata = read_json(f"{PORTAL}/api/views/{dataset_id}.json")
        query = urlencode({"$select": ",".join(fields), "$order": ":id", "$limit": LIMIT})
        rows = read_json(f"{PORTAL}/resource/{dataset_id}.json?{query}")
        assert isinstance(rows, list) and rows
        output["sources"].append({
            "title": title, "datasetId": dataset_id, "url": f"{PORTAL}/d/{dataset_id}",
            "sourceUpdated": datetime.fromtimestamp(metadata["rowsUpdatedAt"], timezone.utc).date().isoformat(),
            "selectedFields": fields, "sampleRows": len(rows), "summary": profile(kind, rows),
        })
    output_path = Path(__file__).resolve().parents[1] / "public/evidence/source-profile.json"
    with output_path.open("w") as handle:
        dump(output, handle, indent=2, sort_keys=True)
        handle.write("\n")
    print(sum(item["sampleRows"] for item in output["sources"]), "public rows profiled")


if __name__ == "__main__":
    main()
