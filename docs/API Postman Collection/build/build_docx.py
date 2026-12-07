"""Fills the course template with Member 1's APIs. Keeps every font/size from the template:
cover lines reuse the template runs; new paragraphs copy the template's own paragraph formatting
(Times New Roman, 14 pt body, bullet list numId 1). Postman screenshots are read from postman/<key>.jpg;
a missing one leaves a marked placeholder.   Run: python build_docx.py
"""
import pathlib
import re
import sys
import zipfile
from xml.sax.saxutils import escape

from PIL import Image

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from apis import BASE, FEATURE_1, FEATURE_2  # noqa: E402
from render_code import render  # noqa: E402

TEMPLATE = HERE / "template.docx"
OUT = HERE.parent / "MD Farhan 22301430 - Assignment 03 API Postman Collection.docx"

FONT = '<w:rFonts w:ascii="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman"/>'
MAX_W_IN = 6.2
EMU = 914400


def clean(text: str) -> str:
    """Times New Roman has no Taka sign or arrow glyphs in the PDF export, so spell them out."""
    return text.replace("৳", "BDT ").replace("→", "to")


def rpr(size=28, bold=False, underline=False, color=None):
    return ("<w:rPr>" + FONT + ('<w:b w:val="1"/><w:bCs w:val="1"/>' if bold else "") + (f'<w:color w:val="{color}"/>' if color else "")
            + f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>' + ('<w:u w:val="single"/>' if underline else "") + '<w:rtl w:val="0"/></w:rPr>')


def run(text, **kw):
    return f'<w:r>{rpr(**kw)}<w:t xml:space="preserve">{escape(clean(text))}</w:t></w:r>'


def para(runs, jc="both", size=28, bullet=False, page_break=False, keep_next=False, space_after=None):
    ppr = "<w:pPr>"
    if keep_next:
        ppr += "<w:keepNext/>"
    if page_break:
        ppr += "<w:pageBreakBefore/>"
    if bullet:
        ppr += '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:ind w:left="1440" w:hanging="360"/>'
    if space_after is not None:
        ppr += f'<w:spacing w:after="{space_after}"/>'
    ppr += f'<w:jc w:val="{jc}"/><w:rPr>{FONT}<w:sz w:val="{size}"/><w:szCs w:val="{size}"/></w:rPr></w:pPr>'
    return f"<w:p>{ppr}{''.join(runs)}</w:p>"


def empty():
    return para([], jc="both")


class Images:
    """Collects pictures: copies them into word/media and returns the inline drawing XML (same border as the template)."""

    def __init__(self):
        self.files = []  # (zip name, bytes)
        self.rels = []
        self.n = 0

    def add(self, path: pathlib.Path, max_w_in=MAX_W_IN, dpi=160, max_h_in=None):
        self.n += 1
        rid = f"rIdApi{self.n}"
        ext = path.suffix.lower().lstrip(".").replace("jpeg", "jpg")
        name = f"api{self.n}.{ext}"
        self.files.append((f"word/media/{name}", path.read_bytes()))
        self.rels.append(f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/{name}"/>')
        w, h = Image.open(path).size
        width_in = min(max_w_in, w / dpi)
        if max_h_in:
            width_in = min(width_in, max_h_in * w / h)
        cx = int(width_in * EMU)
        cy = int(cx * h / w)
        doc_id = 100 + self.n
        return (
            f'<w:r><w:drawing><wp:inline distB="114300" distT="114300" distL="114300" distR="114300"><wp:extent cx="{cx}" cy="{cy}"/>'
            f'<wp:effectExtent b="12700" l="12700" r="12700" t="12700"/><wp:docPr id="{doc_id}" name="{name}"/>'
            '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'
            f'<pic:nvPicPr><pic:cNvPr id="0" name="{name}"/><pic:cNvPicPr preferRelativeResize="0"/></pic:nvPicPr>'
            f'<pic:blipFill><a:blip r:embed="{rid}"/><a:srcRect b="0" l="0" r="0" t="0"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"/>'
            '<a:ln w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:prstDash val="solid"/></a:ln></pic:spPr>'
            "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>"
        )


def label(bold_part, rest=""):
    return [run(bold_part, bold=True)] + ([run(rest)] if rest else [])


def api_block(number, api, images):
    out = [para(label(f"API {number}: {api['title']}"), jc="left", page_break=True, keep_next=True)]
    out.append(para([run(api["desc"])], space_after=120))
    out.append(para(label("Code snippet:"), jc="left", keep_next=True))
    out.append(para([images.add(HERE / "code" / f"{api['key']}.png", max_h_in=4.4)], jc="center"))
    shot = next((p for p in [(HERE / "postman" / f"{api['key']}.jpg"), (HERE / "postman" / f"{api['key']}.png")] if p.exists()), None)
    out.append(para(label("Postman test:"), jc="left", keep_next=True))
    if shot:
        out.append(para([images.add(shot, dpi=120, max_w_in=5.3)], jc="center", keep_next=True))
    else:
        out.append(para([run("[ Postman screenshot goes here ]", color="FF0000")], jc="center"))
    url = BASE + api["path"]
    out += [
        para([run(f"Endpoint URL: {url}")], bullet=True, keep_next=True),
        para([run(f"HTTP Method: {api['method']}")], bullet=True, keep_next=True),
        para([run("Headers: " + ("; ".join(api["headers"]) if api["headers"] else "None"))], bullet=True, keep_next=True),
        para([run(f"Body: {api['body']}")], bullet=True, keep_next=True),
        para([run(f"Response: {api['response']}")], bullet=True),
    ]
    return out


def feature_section(title, subtitle, apis, prefix, images):
    out = [para([run(title, bold=True, underline=True)], jc="center", page_break=True), para([run(subtitle, bold=True)], jc="center"), empty()]
    out.append(para(label("Endpoints in this feature:"), jc="left"))
    for i, api in enumerate(apis, 1):
        out.append(para([run(f"{prefix}.{i}  {api['method']} {api['path'].split('?')[0]} — {api['title']}")], bullet=True))
    for i, api in enumerate(apis, 1):
        out += api_block(f"{prefix}.{i}", api, images)
    return out


def setup_section(images):
    db = dict(key="db", code=[("lifeledger/src/server/infra/db.ts", "*")])
    render(db)
    text = [
        ("Backend: ", "Next.js 16 REST route handlers in TypeScript (folder src/app/api), running on http://localhost:1430 — the port is the last four digits of my student ID 22301430 (npm run dev → next dev -p 1430)."),
        ("Database: ", "PostgreSQL 18, connected through Prisma ORM 7 with the pg driver adapter. Tables used by these two features: Wallet, Category, Transaction, CategoryRule, RecurringRule, ImportBatch, Bill, BillPayment, BigEvent, CalendarLink and CalendarEvent. Money is stored as whole paisa (BigInt) so there are no rounding errors."),
        ("Authentication: ", "POST /api/auth/login returns a signed token. Every API below sends it as Authorization: Bearer {{token}} (the Postman collection saves it automatically after login). Each user only reaches their own data; a counsellor or admin token gets 403, a missing token 401."),
        ("Validation: ", "every request body and query is checked with zod; bad input returns 400 with the list of wrong fields."),
        ("Google Calendar API: ", "with CALENDAR_MODE=google the bills are pushed to the real Google Calendar API v3 using OAuth 2.0; with CALENDAR_MODE=mock (used for these tests, no keys needed) the same code path stores the events in the CalendarEvent table."),
    ]
    out = [para([run("Backend Setup & Database Connection", bold=True, underline=True)], jc="center"), empty()]
    for bold, rest in text:
        out.append(para(label(bold, rest), space_after=120))
    out.append(para(label("Database connection code (src/server/infra/db.ts):"), jc="left", keep_next=True))
    out.append(para([images.add(HERE / "code" / "db.png")], jc="center"))
    out.append(para(label("The connected database (Prisma Studio, Transaction table):"), jc="left", keep_next=True))
    out.append(para([images.add(HERE / "db-studio.jpg", dpi=120)], jc="center"))
    return out


def set_cover(xml: str) -> str:
    """Fill the cover page by editing the template's own runs (fonts untouched)."""
    xml = xml.replace(">Project Title Here<", ">LifeLedger: Personal Financial Planning &amp; Resilience Platform<")
    xml = xml.replace("> ##</w:t>", "> 06</w:t>", 1)  # Group Number
    xml = xml.replace(">: Your name<", ">: MD Farhan<").replace("> : Your name<", "> : MD Farhan<")
    xml = xml.replace("> ######<", "> 22301430<")
    xml = xml.replace(">##</w:t>", ">09</w:t>", 1)  # Section
    normal = rpr(size=36)
    xml = xml.replace('Backend Framework : </w:t></w:r>', 'Backend Framework : </w:t></w:r>'
                      f'<w:r>{normal}<w:t xml:space="preserve">Next.js (TypeScript) + Prisma + PostgreSQL</w:t></w:r>', 1)
    xml = xml.replace('Date :</w:t></w:r>', f'Date :</w:t></w:r><w:r>{normal}<w:t xml:space="preserve"> 16 November 2026</w:t></w:r>', 1)
    return xml


def build():
    zin = zipfile.ZipFile(TEMPLATE)
    xml = set_cover(zin.read("word/document.xml").decode("utf8"))

    body_start = xml.index("<w:body>") + len("<w:body>")
    blocks = re.findall(r"<w:p[ >].*?</w:p>|<w:sectPr.*?</w:sectPr>", xml[body_start:], flags=re.S)
    cover = "".join(blocks[:27])  # everything before "APIs of Feature - 01" (cover + spacing)
    sect = blocks[-1]

    images = Images()
    content = setup_section(images)
    content += feature_section("APIs of Feature - 01", "Smart Income & Expense Tracker (Module 1)", FEATURE_1, "1", images)
    content += feature_section("APIs of Feature - 02", "Recurring Bills & Payment Calendar (Google Calendar API) + Big-Event Countdown (Module 2)", FEATURE_2, "2", images)

    new_xml = xml[:body_start] + cover + "".join(content) + sect + "</w:body></w:document>"

    rels = zin.read("word/_rels/document.xml.rels").decode("utf8").replace("</Relationships>", "".join(images.rels) + "</Relationships>")
    types = zin.read("[Content_Types].xml").decode("utf8")
    if 'Extension="jpg"' not in types:
        types = types.replace("<Default ContentType=\"image/png\" Extension=\"png\"/>", '<Default ContentType="image/png" Extension="png"/><Default ContentType="image/jpeg" Extension="jpg"/>')

    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == "word/document.xml":
                data = new_xml.encode("utf8")
            elif item.filename == "word/_rels/document.xml.rels":
                data = rels.encode("utf8")
            elif item.filename == "[Content_Types].xml":
                data = types.encode("utf8")
            zout.writestr(item, data)
        for name, data in images.files:
            zout.writestr(name, data)
    missing = [a["key"] for a in FEATURE_1 + FEATURE_2 if not any((HERE / "postman" / f"{a['key']}{e}").exists() for e in (".jpg", ".png"))]
    print(OUT, "| images:", images.n, "| missing Postman shots:", len(missing))


if __name__ == "__main__":
    build()
