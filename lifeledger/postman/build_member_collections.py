"""Postman collections for Members 2–4 (Nafis 1444, Taufiqur 1373, Shifat 1213). Run: python postman/build_member_collections.py"""
import json
import pathlib

from build_collection import req

WALLET_PRE = [
    "pm.sendRequest({ url: pm.collectionVariables.get('baseUrl') + '/api/wallets', header: { Authorization: 'Bearer ' + pm.collectionVariables.get('token') } },",
    "  (err, res) => pm.collectionVariables.set('walletId', res.json().wallets.find(w => w.name === 'bKash').id));",
]


def with_pre(item, lines):
    item.setdefault("event", []).append({"listen": "prerequest", "script": {"type": "text/javascript", "exec": lines}})
    return item


def login(name="Login (get token)", email="rafi@lifeledger.test", var="token"):
    return req(name, "POST", "/api/auth/login", {"email": email, "password": "{{demoPassword}}"}, auth=None,
               tests=["const j = pm.response.json();", f"pm.collectionVariables.set('{var}', j.token);"])


def as_counsellor(item, var="counsellorToken"):
    for h in item["request"]["header"]:
        if h["key"] == "Authorization":
            h["value"] = "Bearer {{" + var + "}}"
    return item


def as_admin(item):
    return as_counsellor(item, "adminToken")


def form_req(name, path, fields):
    """A POST sent as a form (like SSLCommerz does). Redirects are not followed, so the 303 and its Location show."""
    item = req(name, "POST", path, auth=None)
    item["request"]["header"].append({"key": "Content-Type", "value": "application/x-www-form-urlencoded"})
    item["request"]["body"] = {"mode": "urlencoded", "urlencoded": [{"key": k, "value": v, "type": "text"} for k, v in fields]}
    item["protocolProfileBehavior"] = {"followRedirects": False}
    return item


# Finds an open slot of the completed session's counsellor (for the follow-up proposal).
FOLLOW_SLOT_PRE = [
    "const base = pm.collectionVariables.get('baseUrl'), auth = { Authorization: 'Bearer ' + pm.collectionVariables.get('token') };",
    "pm.sendRequest({ url: base + '/api/bookings/' + pm.collectionVariables.get('completedId'), header: auth }, (e, r) =>",
    "  pm.sendRequest({ url: base + '/api/counsellors/' + r.json().counsellorId, header: auth }, (e2, r2) =>",
    "    pm.collectionVariables.set('followSlotId', r2.json().week.flatMap(d => d.slots).find(s => s.available).id)));",
]


def save(slug, title, port, f1name, f1, f2name, f2, logins, extra_vars):
    variables = ["baseUrl", "demoPassword", "token", "walletId"] + extra_vars
    c = {
        "info": {"name": title, "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
                 "description": f"CSE471 lab: REST APIs on port {port}. Fill demoPassword (prisma/seed.ts), run Login first."},
        "variable": [{"key": k, "value": f"http://localhost:{port}" if k == "baseUrl" else ""} for k in variables],
        "item": [{"name": "0 · Login", "item": logins}, {"name": f"Feature 01 · {f1name}", "item": f1}, {"name": f"Feature 02 · {f2name}", "item": f2}],
    }
    out = pathlib.Path(__file__).parent / f"LifeLedger-{slug}.postman_collection.json"
    out.write_text(json.dumps(c, indent=2, ensure_ascii=False), encoding="utf8")
    print(out.name, len(f1), len(f2))


# ── Member 2 · Nafis (port 1444) ──
save("Nafis", "LifeLedger — Onboarding & Budget APIs (Nafis)", 1444,
     "Life-Stage Onboarding & Financial Assessment", [
         req("1. Latest assessment snapshot", "GET", "/api/assessment"),
         req("2. List versions", "GET", "/api/assessment/versions"),
         req("3. Preview life stage (classify)", "POST", "/api/assessment/classify", {
             "income": {"type": "SALARY", "lowestMonth": 38000, "typicalMonth": 38000},
             "household": {"marital": "Married", "parents": 0, "children": 1, "siblings": 0, "monthlySupport": 0, "sharesHousehold": True},
             "housing": {"type": "RENT", "rent": 15000, "city": "Chattogram"},
             "obligations": {"essentials": 22000, "utilities": 2500, "other": 1000},
             "savings": {"emergencyFund": 20000, "wallets": 8000, "dps": 0, "gold": 40000, "other": 0},
             "debts": [], "goals": [{"name": "School admission", "amount": 30000, "by": "2027-01"}]}),
         req("4. Save a step (housing)", "PATCH", "/api/assessment/3", {"step": 3, "answers": {"housing": {"type": "RENT", "rent": 18000, "city": "Dhaka"}}}),
         req("5. Compare versions 2 → 3", "GET", "/api/assessment/compare", query=[("from", "2"), ("to", "3")]),
         req("6. Submit version 3", "POST", "/api/assessment/3/submit"),
         req("7. Start a new version", "POST", "/api/assessment"),
     ],
     "Personalized Budget & Festival Planner", [
         req("1. Generate December budget", "POST", "/api/budgets", {"month": "2026-12"}),
         req("2. November budget", "GET", "/api/budgets/2026-11", tests=[
             "const lines = pm.response.json().groups.flatMap(g => g.lines);",
             "pm.collectionVariables.set('transportLineId', lines.find(l => l.name === 'Transport').id);",
             "pm.collectionVariables.set('eatingOutLineId', lines.find(l => l.name === 'Eating out').id);"]),
         req("3. Edit a budget line", "PATCH", "/api/budgets/2026-11/lines/{{transportLineId}}", {"planned": 2200}),
         req("4. Rebalancer preview", "POST", "/api/budgets/2026-11/rebalance", {"apply": False}),
         req("5. Accept rebalanced plan", "POST", "/api/budgets/2026-11/rebalance", {"apply": True}),
         req("6. Trade-off (cut eating out)", "GET", "/api/budgets/2026-11/trade-off", query=[("lineId", "{{eatingOutLineId}}"), ("cut", "1500")]),
         req("7. Festival Shield", "GET", "/api/festivals", tests=["pm.collectionVariables.set('festivalId', pm.response.json()[0].id);"]),
         req("8. Plan a festival", "POST", "/api/festivals", {"name": "Durga Puja", "date": "2027-10-15", "shares": [{"label": "Clothes", "percent": 50, "color": "ink"}, {"label": "Gifts", "percent": 30, "color": "violet"}, {"label": "Travel", "percent": 20, "color": "blue"}]}),
         with_pre(req("9. Add festival bonus", "POST", "/api/festivals/{{festivalId}}/bonus", {"amount": 10000, "walletId": "{{walletId}}", "note": "Eid bonus from client"}), WALLET_PRE),
         # Module 2 additions (Dec 2026)
         req("10. List budget months", "GET", "/api/budgets"),
         req("11. Budget templates", "GET", "/api/budget-templates"),
         req("12. Regenerate December (template)", "POST", "/api/budgets/2026-12/regenerate", {"template": "Young professional"}),
         req("13. Comfort-first cut limit", "PATCH", "/api/budgets/2026-11", {"maxCutPct": 15}),
         req("14. Accept trade-off", "POST", "/api/budgets/2026-11/trade-off", {"lineId": "{{eatingOutLineId}}", "cut": 1500}),
         with_pre(req("Setup · record ৳6,000 extra income (tracker)", "POST", "/api/transactions",
                      {"type": "INCOME", "amount": 6000, "walletId": "{{walletId}}", "description": "Extra milestone from a client", "date": "2026-11-09"}), WALLET_PRE),
         req("15. Share income above plan (surplus)", "POST", "/api/budgets/2026-11/surplus"),
         req("16. Catch-up plans", "GET", "/api/catch-ups", tests=[
             "const c = pm.response.json().find(x => x.status === 'ACTIVE');",
             "if (c) pm.collectionVariables.set('catchUpId', c.id);"]),
         with_pre(req("17. Record catch-up saving", "POST", "/api/catch-ups/{{catchUpId}}/save", {"walletId": "{{walletId}}"}), WALLET_PRE),
         req("18. Festival templates", "GET", "/api/festival-templates"),
         req("19. Plan festival from template", "POST", "/api/festivals", {"name": "Eid-ul-Adha", "date": "2027-05-17", "template": "Eid-ul-Adha"},
             tests=["pm.collectionVariables.set('newFestivalId', pm.response.json().id);"]),
         req("20. Edit a festival", "PATCH", "/api/festivals/{{newFestivalId}}", {"date": "2027-05-16"}),
         with_pre(req("21. Top up the vault", "POST", "/api/festivals/{{festivalId}}/top-up", {"amount": 2000, "walletId": "{{walletId}}"}), WALLET_PRE),
         with_pre(req("22. Top-up refused (guardrail)", "POST", "/api/festivals/{{festivalId}}/top-up", {"amount": 20000, "walletId": "{{walletId}}"}), WALLET_PRE),
         req("23. Delete a festival", "DELETE", "/api/festivals/{{newFestivalId}}"),
         req("24. Delete December budget", "DELETE", "/api/budgets/2026-12"),
     ], [login()], ["transportLineId", "eatingOutLineId", "festivalId", "catchUpId", "newFestivalId"])

# ── Member 3 · Taufiqur (port 1373) ──
SHOCKS = [{"type": "JOB_LOSS", "startMonth": 1, "months": 4, "severance": 30000}, {"type": "MEDICAL", "month": 3, "bill": 80000, "insurancePct": 40}]
save("Taufiqur", "LifeLedger — Emergency Fund & Shock APIs (Taufiqur)", 1373,
     "Emergency Fund & Cash-Runway Analyzer", [
         req("1. Emergency-fund target", "GET", "/api/emergency-fund"),
         req("2. Cash runway", "GET", "/api/emergency-fund/runway"),
         req("3. Resilience score", "GET", "/api/resilience"),
         req("4. Score history", "GET", "/api/resilience/snapshots"),
         req("5. Save this month's score", "POST", "/api/resilience/snapshots", {"month": "2026-11"}),
         with_pre(req("6. Add to fund", "POST", "/api/emergency-fund/contributions", {"amount": 3000, "walletId": "{{walletId}}"}), WALLET_PRE),
         req("7. Update fund inputs", "PUT", "/api/emergency-fund", {"monthlySaving": 10000}),
     ],
     "Shock Simulator & Recovery Planner", [
         req("1. Simulate shocks", "POST", "/api/shock/simulate", {"shocks": SHOCKS}),
         req("2. Saved scenarios", "GET", "/api/shock/scenarios", tests=["const j = pm.response.json();", "pm.collectionVariables.set('scenarioA', j[0].id);", "pm.collectionVariables.set('scenarioB', j[1].id);"]),
         req("3. Scenario results", "GET", "/api/shock/scenarios/{{scenarioA}}"),
         req("4. Save a scenario", "POST", "/api/shock/scenarios", {"name": "Scenario C · repair", "title": "Laptop breaks + rent rise", "shocks": [{"type": "REPAIR", "month": 2, "cost": 35000}, {"type": "DEPENDENT", "startMonth": 4, "monthlyCost": 3000}]},
             tests=["pm.collectionVariables.set('scenarioC', pm.response.json().scenario.id);"]),
         req("5. Rename / change a scenario", "PATCH", "/api/shock/scenarios/{{scenarioC}}",
             {"title": "Laptop breaks + parents move in", "shocks": [{"type": "REPAIR", "month": 2, "cost": 35000}, {"type": "DEPENDENT", "startMonth": 3, "monthlyCost": 5000}]}),
         req("6. Compare A · B · C", "GET", "/api/shock/compare", query=[("ids", "{{scenarioA}},{{scenarioB}},{{scenarioC}}")]),
         req("7. Delete a scenario", "DELETE", "/api/shock/scenarios/{{scenarioC}}"),
         # Recovery Planner (Module 2 additions, Dec 2026)
         req("8. Activate Recovery Mode", "POST", "/api/recovery", {"scenarioId": "{{scenarioA}}"}, tests=[
             "const j = pm.response.json();",
             "pm.collectionVariables.set('recoveryId', j.id);",
             "pm.collectionVariables.set('recoveryTaskId', j.weeks[0].tasks[0].id);"]),
         req("9. Recovery status", "GET", "/api/recovery"),
         req("10. Tick a checklist task", "PATCH", "/api/recovery/tasks/{{recoveryTaskId}}", {"done": True}),
         req("11. Restore normal plan (too early → 409)", "POST", "/api/recovery/{{recoveryId}}/restore"),
         req("12. Stop Recovery Mode", "POST", "/api/recovery/{{recoveryId}}/stop"),
     ], [login()], ["scenarioA", "scenarioB", "scenarioC", "recoveryId", "recoveryTaskId"])

# ── Member 4 · Shifat (port 1213) ──
save("Shifat", "LifeLedger — Counsellor & Consultation APIs (Shifat)", 1213,
     "Counsellor & Emergency Help Directory, Booking & Forum", [
         req("1. Search counsellors", "GET", "/api/counsellors", query=[("language", "English"), ("maxFee", "2000")],
             tests=["pm.collectionVariables.set('counsellorId', pm.response.json().counsellors[0].id);"]),
         req("2. Counsellor profile & slots", "GET", "/api/counsellors/{{counsellorId}}",
             tests=["const s = pm.response.json().week.flatMap(d => d.slots).find(x => x.available);", "pm.collectionVariables.set('slotId', s.id);"]),
         req("3. Book a slot", "POST", "/api/bookings", {"slotId": "{{slotId}}", "topic": "Freelancer finances — tax on Upwork income", "note": "How do I file tax on foreign freelance income?"},
             tests=["pm.collectionVariables.set('bookingId', pm.response.json().id);"]),
         req("4. Emergency help directory", "GET", "/api/emergency-help"),
         req("5. Forum posts", "GET", "/api/forum/posts", query=[("board", "Freelancing")], tests=["pm.collectionVariables.set('postId', pm.response.json()[0].id);"]),
         req("6. Ask the community", "POST", "/api/forum/posts", {"board": "Debt", "title": "Should I pay off my laptop loan early?", "body": "It is at 14% and I have BDT 36,000 left.", "anonymous": True}),
         as_counsellor(req("7. Counsellor replies (verified)", "POST", "/api/forum/posts/{{postId}}/replies", {"body": "Keep 3 months of essentials first, then prepay the 14% loan."})),
     ],
     "Paid Consultations & Action Plans (SSLCommerz + Google Meet)", [
         as_counsellor(req("1. Counsellor's booking requests", "GET", "/api/bookings")),
         as_counsellor(req("2. Counsellor accepts", "PATCH", "/api/bookings/{{bookingId}}/respond", {"action": "ACCEPT", "message": "See you on Google Meet"})),
         req("3. Pay with SSLCommerz", "POST", "/api/bookings/{{bookingId}}/pay", {"method": "BKASH"}, tests=["pm.collectionVariables.set('tranId', pm.response.json().tranId);"]),
         req("4. SSLCommerz IPN (validation)", "POST", "/api/payments/sslcommerz/ipn", {"tran_id": "{{tranId}}", "val_id": "mock_{{tranId}}_BKASH", "status": "VALID"}, auth=None),
         req("5. Session detail", "GET", "/api/bookings/{{bookingId}}"),
         as_counsellor(req("6. Counsellor adds a task", "POST", "/api/bookings/{{bookingId}}/tasks", {"title": "Collect Upwork payout statements for July–June", "dueOn": "2026-11-30"},
             tests=["pm.collectionVariables.set('taskId', pm.response.json().id);"])),
         req("7. User updates the task", "PATCH", "/api/tasks/{{taskId}}", {"progress": 50, "progressLabel": "6 of 12 months collected"}),
         req("8. My bookings", "GET", "/api/bookings", tests=["pm.collectionVariables.set('completedId', pm.response.json().find(b => b.status === 'COMPLETED').id);"]),
         req("9. Rate a completed session", "POST", "/api/bookings/{{completedId}}/review", {"rating": 5, "review": "Clear plan for lean months."}),
         req("10. Cancel (refund rule)", "POST", "/api/bookings/{{bookingId}}/cancel", {"reason": "Client meeting moved"}),
         # Module 2 additions (Dec 2026): consent sharing, notes, follow-ups, receipts, earnings, commission
         req("11. Share my finances", "POST", "/api/bookings/{{completedId}}/share", {"sections": ["cashflow", "budget", "emergencyFund"], "days": 7},
             tests=["pm.collectionVariables.set('grantId', pm.response.json().id);"]),
         as_counsellor(req("12. Counsellor reads shared summary", "GET", "/api/share-grants/{{grantId}}/summary")),
         req("13. Change / extend access", "PATCH", "/api/share-grants/{{grantId}}", {"simulations": True, "extendDays": 3}),
         req("14. Revoke access", "PATCH", "/api/share-grants/{{grantId}}", {"revoke": True}),
         as_counsellor(req("15. Counsellor after revoke (403)", "GET", "/api/share-grants/{{grantId}}/summary")),
         as_counsellor(req("16. Private notes", "PATCH", "/api/bookings/{{completedId}}/notes",
                           {"privateNotes": "Income swings 45–80k. Parents' support is non-negotiable. Open the FDR once the fund passes 2L."})),
         with_pre(as_counsellor(req("17. Propose paid follow-up", "POST", "/api/bookings/{{completedId}}/follow-up",
                                    {"slotId": "{{followSlotId}}", "minutes": 30, "fee": 1200, "note": "Review December results and open the FDR."},
                                    tests=["pm.collectionVariables.set('followUpId', pm.response.json().id);"])), FOLLOW_SLOT_PRE),
         req("Setup · pay the follow-up (Nagad)", "POST", "/api/bookings/{{followUpId}}/pay", {"method": "NAGAD"},
             tests=["pm.collectionVariables.set('followTranId', pm.response.json().tranId);"]),
         form_req("18. SSLCommerz browser return", "/api/payments/sslcommerz/return",
                  [("tran_id", "{{followTranId}}"), ("val_id", "mock_{{followTranId}}_NAGAD"), ("status", "VALID")]),
         req("19. Payment receipt", "GET", "/api/receipts/{{followTranId}}"),
         as_counsellor(req("20. Counsellor removes a task", "DELETE", "/api/tasks/{{taskId}}")),
         as_counsellor(req("21. Counsellor earnings", "GET", "/api/counsellor/earnings")),
         as_admin(req("22. Admin: commission setting", "GET", "/api/admin/settings")),
         as_admin(req("23. Admin: change commission", "PATCH", "/api/admin/settings", {"commissionPct": 12})),
     ], [login(), login("Login as counsellor", "counsellor@lifeledger.test", "counsellorToken"), login("Login as admin", "admin@lifeledger.test", "adminToken")],
     ["counsellorToken", "adminToken", "counsellorId", "slotId", "bookingId", "postId", "tranId", "taskId", "completedId",
      "grantId", "followSlotId", "followUpId", "followTranId"])
