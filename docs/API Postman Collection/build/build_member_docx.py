"""Builds the Assignment 03 doc for Members 2-4 from members.py, reusing build_docx.py's template helpers
(same fonts, bullets and picture border). Run: python build_member_docx.py [nafis|taufiqur|shifat]"""
import pathlib
import re
import sys
import zipfile

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import build_docx as B  # noqa: E402
import render_code  # noqa: E402
from members import MEMBERS  # noqa: E402


def api_block(number, api, images, m):
    out = [B.para(B.label(f"API {number}: {api['title']}"), jc="left", page_break=True, keep_next=True)]
    out.append(B.para([B.run(api["desc"])], space_after=120))
    out.append(B.para(B.label("Code snippet:"), jc="left", keep_next=True))
    out.append(B.para([images.add(m["dir"] / "code" / f"{api['key']}.png", max_h_in=3.3)], jc="center"))
    out.append(B.para(B.label("Postman test:"), jc="left", keep_next=True))
    shot = m["dir"] / "postman" / f"{api['key']}.jpg"
    if shot.exists():
        out.append(B.para([images.add(shot, dpi=120, max_w_in=4.4)], jc="center", keep_next=True))
    else:
        out.append(B.para([B.run("[ Postman screenshot goes here ]", color="FF0000")], jc="center"))
    out += [
        B.para([B.run(f"Endpoint URL: {m['base']}{api['path']}")], bullet=True, keep_next=True),
        B.para([B.run(f"HTTP Method: {api['method']}")], bullet=True, keep_next=True),
        B.para([B.run("Headers: " + ("; ".join(api["headers"]) if api["headers"] else "None"))], bullet=True, keep_next=True),
        B.para([B.run(f"Body: {api['body']}")], bullet=True, keep_next=True),
        B.para([B.run(f"Response: {api['response']}")], bullet=True),
    ]
    return out


def feature_section(title, subtitle, apis, prefix, images, m):
    out = [B.para([B.run(title, bold=True, underline=True)], jc="center", page_break=True), B.para([B.run(subtitle, bold=True)], jc="center"), B.empty()]
    out.append(B.para(B.label("Endpoints in this feature:"), jc="left"))
    for i, api in enumerate(apis, 1):
        out.append(B.para([B.run(f"{prefix}.{i}  {api['method']} {api['path'].split('?')[0]} — {api['title']}")], bullet=True))
    for i, api in enumerate(apis, 1):
        out += api_block(f"{prefix}.{i}", api, images, m)
    return out


def setup_section(images, m):
    text = [
        ("Backend: ", f"Next.js 16 REST route handlers in TypeScript (folder src/app/api), running on {m['base']} — the port is the last four digits of my student ID {m['id']} (next start -p {m['port']})."),
        ("Database: ", f"PostgreSQL 18, connected through Prisma ORM 7 with the pg driver adapter. Tables used by these two features: {m['tables']}. Money is stored as whole paisa (BigInt) so there are no rounding errors."),
        ("Authentication: ", "POST /api/auth/login returns a signed token. Every API below sends it as Authorization: Bearer {{token}} (the Postman collection saves it automatically after login). Each user only reaches their own data; a wrong role gets 403, a missing token 401."),
        ("Validation: ", "every request body and query is checked with zod; bad input returns 400 with the list of wrong fields."),
        ("Calculations: ", m["api_note"]),
    ]
    out = [B.para([B.run("Backend Setup & Database Connection", bold=True, underline=True)], jc="center"), B.empty()]
    for bold, rest in text:
        out.append(B.para(B.label(bold, rest), space_after=120))
    out.append(B.para(B.label("Database connection code (src/server/infra/db.ts):"), jc="left", keep_next=True))
    out.append(B.para([images.add(HERE / "code" / "db.png")], jc="center"))
    return out


def set_cover(xml, m):
    xml = xml.replace(">: MD Farhan<", f">: {m['name']}<").replace("> : MD Farhan<", f"> : {m['name']}<")
    return xml.replace("> 22301430<", f"> {m['id']}<")


def build(slug):
    m = dict(MEMBERS[slug])
    m["dir"] = HERE / slug
    m["base"] = f"http://localhost:{m['port']}"
    render_code.OUT = m["dir"] / "code"
    render_code.OUT.mkdir(exist_ok=True)
    for api in m["feature1"] + m["feature2"]:
        render_code.render(api)

    out_path = HERE.parent / f"{m['name']} {m['id']} - Assignment 03 API Postman Collection.docx"
    zin = zipfile.ZipFile(B.TEMPLATE)
    xml = set_cover(B.set_cover(zin.read("word/document.xml").decode("utf8")), m)
    body_start = xml.index("<w:body>") + len("<w:body>")
    blocks = re.findall(r"<w:p[ >].*?</w:p>|<w:sectPr.*?</w:sectPr>", xml[body_start:], flags=re.S)
    cover, sect = "".join(blocks[:27]), blocks[-1]

    images = B.Images()
    content = setup_section(images, m)
    content += feature_section("APIs of Feature - 01", m["f1"], m["feature1"], "1", images, m)
    content += feature_section("APIs of Feature - 02", m["f2"], m["feature2"], "2", images, m)
    new_xml = xml[:body_start] + cover + "".join(content) + sect + "</w:body></w:document>"

    rels = zin.read("word/_rels/document.xml.rels").decode("utf8").replace("</Relationships>", "".join(images.rels) + "</Relationships>")
    types = zin.read("[Content_Types].xml").decode("utf8")
    if 'Extension="jpg"' not in types:
        types = types.replace('<Default ContentType="image/png" Extension="png"/>', '<Default ContentType="image/png" Extension="png"/><Default ContentType="image/jpeg" Extension="jpg"/>')
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as zout:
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
    missing = [a["key"] for a in m["feature1"] + m["feature2"] if not (m["dir"] / "postman" / f"{a['key']}.jpg").exists()]
    print(out_path.name, "| images:", images.n, "| missing shots:", missing)


if __name__ == "__main__":
    for s in sys.argv[1:] or list(MEMBERS):
        build(s)
