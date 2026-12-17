from pathlib import Path
import re
import sys
import json

ROOTS = ["app", "components", "lib", "server", "tests", "docs"]
EXTENSIONS = {".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".css"}
ARABIC = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]")
NON_ASCII = re.compile(r"[^\x00-\x7F]+")
CP1252_SPECIAL = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
    0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
    0x017E: 0x9E, 0x0178: 0x9F,
}

def encode_cp1252_lenient(text: str) -> bytes:
    result = bytearray()
    for char in text:
        code = ord(char)
        if code < 0x100:
            result.append(code)
        elif code in CP1252_SPECIAL:
            result.append(CP1252_SPECIAL[code])
        else:
            raise UnicodeEncodeError("cp1252", char, 0, 1, "undefined")
    return bytes(result)

files = []
for root in ROOTS:
    base = Path(root)
    if not base.exists():
        continue
    for path in base.rglob("*"):
        if path.is_file() and path.suffix in EXTENSIONS:
            files.append(path)

report = []
total = 0
for path in files:
    original = path.read_text(encoding="utf-8")
    counters = {"changes": 0}
    samples = []

    def replace(match: re.Match[str]) -> str:
        text = match.group(0)
        try:
            converted = encode_cp1252_lenient(text).decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            return text
        if converted == text or not ARABIC.search(converted):
            return text
        counters["changes"] += 1
        if len(samples) < 3:
            samples.append({"before": text, "after": converted})
        return converted

    fixed = NON_ASCII.sub(replace, original)
    changes = counters["changes"]
    if changes:
        total += changes
        report.append({"file": path.as_posix(), "changes": changes, "samples": samples})
        if "--write" in sys.argv:
            path.write_text(fixed, encoding="utf-8", newline="")

summary = {"files": len(report), "replacements": total, "report": report}
Path("artifacts/mojibake-report.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"files={len(report)} replacements={total}")
