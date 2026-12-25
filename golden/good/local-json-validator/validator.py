import json
from pathlib import Path


def validate_required_keys(json_path: str, required: list[str]) -> list[str]:
    payload = json.loads(Path(json_path).read_text(encoding="utf-8"))
    return [key for key in required if key not in payload]
