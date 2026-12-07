"""Builds the Postman collection (v2.1) for Member 1's two features.
Run from the project folder:  python postman/build_collection.py
"""
import json
import pathlib


def req(name, method, path, body=None, query=None, tests=None, auth="token", desc=""):
    raw = "{{baseUrl}}" + path + ("?" + "&".join(f"{k}={v}" for k, v in query) if query else "")
    url = {"raw": raw, "host": ["{{baseUrl}}"], "path": path.strip("/").split("/")}
    if query:
        url["query"] = [{"key": k, "value": v} for k, v in query]
    headers = []
    if auth == "token":
        headers.append({"key": "Authorization", "value": "Bearer {{token}}"})
    elif auth == "cron":
        headers.append({"key": "Authorization", "value": "Bearer {{cronSecret}}"})
    if body is not None:
        headers.append({"key": "Content-Type", "value": "application/json"})
    item = {"name": name, "request": {"method": method, "header": headers, "url": url, "description": desc}}
    if body is not None:
        item["request"]["body"] = {
            "mode": "raw",
            "raw": json.dumps(body, indent=2, ensure_ascii=False),
            "options": {"raw": {"language": "json"}},
        }
    if tests:
        item["event"] = [{"listen": "test", "script": {"type": "text/javascript", "exec": tests}}]
    return item


CSV = "Txn Date,Details,Amount\n09/11/2026,Shwapno,-1420\n10/11/2026,Chaldal order,-980\n10/11/2026,Uber trip,-260\n11/11/2026,Fiverr payout,8500"

login = [
    req(
        "Login (get token)", "POST", "/api/auth/login",
        {"email": "rafi@lifeledger.test", "password": "{{demoPassword}}"}, auth=None,
        tests=[
            "const j = pm.response.json();",
            "pm.test('logged in', () => pm.expect(j.token).to.be.a('string'));",
            "pm.collectionVariables.set('token', j.token);",
        ],
        desc="Shared login. Saves the token that every request below sends as Authorization: Bearer {{token}}.",
    )
]

tracker = [
    req("1. List wallets", "GET", "/api/wallets", tests=[
        "const j = pm.response.json();",
        "pm.test('200 OK', () => pm.response.to.have.status(200));",
        "pm.collectionVariables.set('walletId', j.wallets.find(w => w.name === 'bKash').id);",
        "pm.collectionVariables.set('bankWalletId', j.wallets.find(w => w.name === 'DBBL Bank').id);",
    ]),
    req("2. Add wallet", "POST", "/api/wallets",
        {"name": "Upay", "type": "MOBILE", "label": "Mobile wallet", "mask": "771", "openingBalance": 500},
        tests=["pm.test('201 Created', () => pm.response.to.have.status(201));"]),
    req("3. List categories", "GET", "/api/categories", tests=[
        "const j = pm.response.json();",
        "pm.collectionVariables.set('transportCategoryId', j.find(c => c.name === 'Transport').id);",
    ]),
    req("4. Add transaction (auto-categorised)", "POST", "/api/transactions",
        {"type": "EXPENSE", "amount": 220, "walletId": "{{walletId}}", "description": "Pathao to Banani", "date": "2026-11-09"},
        tests=[
            "const j = pm.response.json();",
            "pm.test('201 Created', () => pm.response.to.have.status(201));",
            "pm.collectionVariables.set('transactionId', j.transaction.id);",
        ]),
    req("5. Search & filter transactions", "GET", "/api/transactions",
        query=[("q", "Pathao"), ("from", "2026-11-01"), ("to", "2026-11-30"), ("bucket", "ESSENTIALS")]),
    req("6. Get one transaction", "GET", "/api/transactions/{{transactionId}}"),
    req("7. Edit transaction", "PATCH", "/api/transactions/{{transactionId}}", {"amount": 250, "note": "Rain surge price"}),
    req("8. Delete transaction", "DELETE", "/api/transactions/{{transactionId}}"),
    req("9. Import CSV statement", "POST", "/api/transactions/import",
        {"walletId": "{{bankWalletId}}", "fileName": "dbbl-nov.csv", "csv": CSV,
         "mapping": {"date": "Txn Date", "description": "Details", "amount": "Amount"}, "dryRun": False}),
    req("10. Monthly summary (money buckets)", "GET", "/api/tracker/summary", query=[("month", "2026-11")]),
    req("11. Auto-categorise preview", "GET", "/api/categorize", query=[("description", "Pathao ride home")]),
    req("12. List learned rules", "GET", "/api/category-rules", tests=[
        "const j = pm.response.json();",
        "pm.collectionVariables.set('ruleId', j.find(r => r.keyword === 'pathao').id);",
    ]),
    req("13. Keep learned rule", "PATCH", "/api/category-rules/{{ruleId}}", {"status": "KEPT"}),
    req("14. Undo learned rule", "DELETE", "/api/category-rules/{{ruleId}}"),
    req("15. Run recurring entries (cron)", "POST", "/api/cron/recurring", query=[("asOf", "2026-12-01")], auth="cron"),
]

bills = [
    req("1. List bills", "GET", "/api/bills", tests=[
        "const j = pm.response.json();",
        "const desco = j.find(b => b.name.startsWith('DESCO'));",
        "pm.collectionVariables.set('descoBillId', desco.id);",
        "pm.collectionVariables.set('utilitiesCategoryId', desco.category.id);",
    ]),
    req("2. Add bill", "POST", "/api/bills",
        {"name": "Coursera subscription", "shortName": "Coursera", "amount": 1650, "frequency": "MONTHLY", "dueDay": 22,
         "walletId": "{{bankWalletId}}", "categoryId": "{{utilitiesCategoryId}}", "note": "Monthly · card"},
        tests=[
            "const j = pm.response.json();",
            "pm.test('201 Created', () => pm.response.to.have.status(201));",
            "pm.collectionVariables.set('billId', j.bill.id);",
        ]),
    req("3. Edit bill", "PATCH", "/api/bills/{{billId}}", {"amount": 1800, "dueDay": 23}),
    req("4. Delete bill", "DELETE", "/api/bills/{{billId}}"),
    req("5. Month calendar", "GET", "/api/bills/calendar", query=[("month", "2026-11")]),
    req("6. Upcoming 30 days", "GET", "/api/bills/upcoming", query=[("days", "30")]),
    req("7. Bill-to-balance check", "GET", "/api/bills/balance-check"),
    req("8. Mark bill paid", "POST", "/api/bills/{{descoBillId}}/pay", {"dueOn": "2026-11-10"}),
    req("9. List big events (countdown)", "GET", "/api/events"),
    req("10. Add big event", "POST", "/api/events",
        {"name": "Eid-ul-Adha Qurbani", "shortName": "Qurbani", "details": "share of a cow", "eventOn": "2027-05-16",
         "target": 25000, "saved": 3000, "reminderDays": [90, 30, 7]},
        tests=["const j = pm.response.json();", "pm.collectionVariables.set('eventId', j.id);"]),
    req("11. Edit big event", "PATCH", "/api/events/{{eventId}}", {"target": 28000, "reminderDays": [60, 14, 3]}),
    req("12. Set aside for event", "POST", "/api/events/{{eventId}}/set-aside", {"amount": 2000, "walletId": "{{walletId}}"}),
    req("13. Delete big event", "DELETE", "/api/events/{{eventId}}"),
    req("14. Google Calendar status", "GET", "/api/calendar/status"),
    req("15. Disconnect Google Calendar", "DELETE", "/api/calendar/connect"),
    req("16. Connect Google Calendar", "POST", "/api/calendar/connect"),
    req("17. Sync bills to Google Calendar", "POST", "/api/calendar/sync"),
]

variables = ["baseUrl", "demoPassword", "cronSecret", "token", "walletId", "bankWalletId", "transactionId", "ruleId",
             "transportCategoryId", "descoBillId", "utilitiesCategoryId", "billId", "eventId"]

collection = {
    "info": {
        "name": "LifeLedger — Tracker & Bills APIs",
        "description": "CSE471 lab: REST APIs of the Smart Income & Expense Tracker (Module 1) and Recurring Bills & Payment Calendar + Big-Event Countdown (Module 2). Next.js server on port 1430. Fill demoPassword (see prisma/seed.ts) and cronSecret (CRON_SECRET in .env), run Login first.",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    "variable": [{"key": k, "value": "http://localhost:1430" if k == "baseUrl" else ""} for k in variables],
    "item": [
        {"name": "0 · Login", "item": login},
        {"name": "Feature 01 · Smart Income & Expense Tracker", "item": tracker},
        {"name": "Feature 02 · Recurring Bills & Payment Calendar + Big-Event Countdown", "item": bills},
    ],
}

out = pathlib.Path(__file__).parent / "LifeLedger-Tracker-Bills.postman_collection.json"
out.write_text(json.dumps(collection, indent=2, ensure_ascii=False), encoding="utf8")
print(out, "tracker:", len(tracker), "bills:", len(bills))
