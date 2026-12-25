import csv
import json
import statistics
from pathlib import Path


def summarize_csv(csv_path: str, out_path: str, column: str) -> dict[str, float]:
    values: list[float] = []
    with open(csv_path, encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            values.append(float(row[column]))
    stats = {
        "count": len(values),
        "mean": statistics.mean(values),
        "median": statistics.median(values),
        "min": min(values),
        "max": max(values),
    }
    Path(out_path).write_text(json.dumps(stats, indent=2), encoding="utf-8")
    return stats
