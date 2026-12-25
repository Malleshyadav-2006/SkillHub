from pathlib import Path


def format_markdown(source_path: str, output_path: str) -> int:
    text = Path(source_path).read_text(encoding="utf-8")
    lines = [line.rstrip() for line in text.splitlines()]
    normalized = "\n".join(lines).strip() + "\n"
    Path(output_path).write_text(normalized, encoding="utf-8")
    return len(lines)
