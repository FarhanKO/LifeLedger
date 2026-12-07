"""Renders the code snippet image for every API (route handler + the service function it calls)."""
import pathlib
import re
import sys

from pygments import highlight
from pygments.formatters import ImageFormatter
from pygments.lexers import TypeScriptLexer

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from apis import FEATURE_1, FEATURE_2  # noqa: E402

ROOT = pathlib.Path("E:/CSE471")
OUT = pathlib.Path(__file__).parent / "code"
OUT.mkdir(exist_ok=True)

CLOSE = re.compile(r"^\}\)?;?\s*$")  # "}" or "});" in column 0 ends a function


def extract(file: str, symbol: str) -> str:
    """Cut one exported function (with the comment lines just above it) out of a source file."""
    lines = (ROOT / file).read_text(encoding="utf8").split("\n")
    if symbol == "*":
        return "\n".join(lines).strip()
    starts = [
        rf"^export const {symbol} = ",
        rf"^export (async )?function {symbol}\b",
        rf"^(async )?function {symbol}\b",
    ]
    start = next(i for i, line in enumerate(lines) if any(re.match(p, line) for p in starts))
    end = next(i for i in range(start, len(lines)) if CLOSE.match(lines[i]))
    while start > 0 and lines[start - 1].lstrip().startswith(("//", "/**", "*")):
        start -= 1
    return "\n".join(lines[start : end + 1])


def snippet(api) -> str:
    parts = []
    for file, symbol in api["code"]:
        short = file.replace("lifeledger/", "")
        parts.append(f"// ── {short} ──\n" + extract(file, symbol))
    # Consolas has no Taka sign, so show it as BDT inside the images.
    return "\n\n".join(parts).replace("৳", "BDT ")


def render(api):
    code = snippet(api)
    fmt = ImageFormatter(style="one-dark", font_name="Consolas", font_size=15, line_numbers=False, image_pad=22, line_pad=4)
    path = OUT / f"{api['key']}.png"
    path.write_bytes(highlight(code, TypeScriptLexer(), fmt))
    return path, code.count("\n") + 1


if __name__ == "__main__":
    for api in FEATURE_1 + FEATURE_2:
        path, n = render(api)
        print(api["key"], n, end=" | ")
