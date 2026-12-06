#!/usr/bin/env python3
"""Проверяет наличие и размеры JPEG-файлов каталога и их уменьшенных копий.

Запуск из корня проекта: python3 tools/check_assets.py
Возвращает код 1, если хотя бы один путь битый.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "assets" / "catalog" / "catalog.json"


def jpeg_size(path: Path) -> tuple[int, int]:
    """Читаем размеры JPEG из SOF-маркера без сторонних зависимостей."""
    with path.open("rb") as f:
        if f.read(2) != b"\xff\xd8":
            raise ValueError("не JPEG")
        while True:
            byte = f.read(1)
            if not byte:
                break
            if byte != b"\xff":
                continue
            marker = f.read(1)
            while marker == b"\xff":
                marker = f.read(1)
            if not marker or marker in (b"\xd9", b"\xda"):
                break
            code = marker[0]
            if code in (0x01, *range(0xD0, 0xD9)):
                continue
            length_bytes = f.read(2)
            if len(length_bytes) != 2:
                break
            length = int.from_bytes(length_bytes, "big")
            if length < 2:
                break
            if code in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                header = f.read(5)
                if len(header) == 5:
                    return int.from_bytes(header[3:5], "big"), int.from_bytes(header[1:3], "big")
                break
            f.seek(length - 2, 1)
    raise ValueError("размеры JPEG не найдены")


def main() -> int:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    problems: list[str] = []

    for item in data.get("items", []):
        item_id = item.get("id", "<без id>")
        for field in ("asset", "assetLandscape"):
            rel = item.get(field)
            if not rel:
                problems.append(f"{item_id}: отсутствует поле {field}")
                continue
            original = ROOT / rel
            preview = ROOT / "assets" / "wallpaper-previews" / original.name
            sizes = ((1080, 1920), (270, 480)) if field == "asset" else ((1920, 1080), (480, 270))
            for path, expected in zip((original, preview), sizes):
                if not path.is_file():
                    problems.append(f"{item_id}: {path.relative_to(ROOT)} (файл не найден)")
                    continue
                try:
                    actual = jpeg_size(path)
                    if actual != expected:
                        problems.append(f"{item_id}: {path.relative_to(ROOT)} размер {actual}, ожидался {expected}")
                except (OSError, ValueError) as error:
                    problems.append(f"{item_id}: {path.relative_to(ROOT)}: {error}")

    if problems:
        print("Найдены проблемы с ассетами:", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        return 1

    print(
        f"OK: {len(data.get('items', []))} работ, "
        f"{len(data.get('collections', []))} коллекций — файлы и размеры проверены."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
