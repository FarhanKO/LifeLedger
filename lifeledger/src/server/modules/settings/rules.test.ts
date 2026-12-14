import { describe, expect, it } from "vitest";
import {
  csvCell, DEFAULT_DISPLAY, deletionProblem, displayFrom, exportFileName, householdsToDelete, passwordChangeProblem, transactionsCsv,
} from "./rules";

describe("displayFrom", () => {
  it("uses the defaults before the user ever saves", () => {
    expect(displayFrom(null)).toEqual(DEFAULT_DISPLAY);
  });

  it("keeps saved choices", () => {
    expect(displayFrom({ language: "bn", textSize: "large", reduceMotion: true, startPage: "/bills" })).toEqual({ language: "bn", textSize: "large", reduceMotion: true, startPage: "/bills" });
  });

  it("falls back to the default for a value that is no longer offered", () => {
    const d = displayFrom({ language: "fr", textSize: "huge", reduceMotion: false, startPage: "/admin" });
    expect(d).toEqual({ ...DEFAULT_DISPLAY, reduceMotion: false });
  });
});

describe("csvCell", () => {
  it("leaves plain text and numbers alone", () => {
    expect(csvCell("Groceries")).toBe("Groceries");
    expect(csvCell(1420.5)).toBe("1420.5");
    expect(csvCell(null)).toBe("");
  });

  it("quotes text with a comma, quote or line break", () => {
    expect(csvCell("Rent, November")).toBe('"Rent, November"');
    expect(csvCell('The "big" shop')).toBe('"The ""big"" shop"');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });

  it("stops a spreadsheet from running text as a formula (CSV injection)", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+8801712345678")).toBe("'+8801712345678");
    expect(csvCell("@home")).toBe("'@home");
  });
});

describe("transactionsCsv", () => {
  it("writes a header and one line per transaction", () => {
    const csv = transactionsCsv([
      { date: "2026-11-01", type: "INCOME", amountTaka: 45000, category: "Freelance", wallet: "DBBL Bank", description: "Upwork payout", note: null, method: "BANK" },
      { date: "2026-11-03", type: "EXPENSE", amountTaka: 1420.5, category: "Groceries", wallet: "bKash", description: "Shwapno, Dhanmondi", note: "weekly", method: "MFS" },
    ]);
    expect(csv.split("\r\n")).toEqual([
      "Date,Type,Amount (BDT),Category,Wallet,Description,Note,Method",
      "2026-11-01,INCOME,45000,Freelance,DBBL Bank,Upwork payout,,BANK",
      '2026-11-03,EXPENSE,1420.5,Groceries,bKash,"Shwapno, Dhanmondi",weekly,MFS',
      "",
    ]);
  });
});

describe("exportFileName", () => {
  it("names the file after what it holds and the day", () => {
    expect(exportFileName("data", "2026-11-09")).toBe("lifeledger-data-2026-11-09.json");
    expect(exportFileName("transactions", "2026-11-09")).toBe("lifeledger-transactions-2026-11-09.csv");
  });
});

describe("passwordChangeProblem", () => {
  it("needs the current password on a password account", () => {
    expect(passwordChangeProblem({ hasPassword: true, currentCorrect: false, next: "newpass123" })).toBe("Type your current password");
    expect(passwordChangeProblem({ hasPassword: true, currentCorrect: false, current: "guess", next: "newpass123" })).toBe("Your current password is wrong");
  });

  it("refuses the same password again", () => {
    expect(passwordChangeProblem({ hasPassword: true, currentCorrect: true, current: "rafi12345", next: "rafi12345" })).toMatch(/different/);
  });

  it("lets a Google-only account set its first password", () => {
    expect(passwordChangeProblem({ hasPassword: false, currentCorrect: false, next: "newpass123" })).toBeNull();
  });

  it("allows a correct change", () => {
    expect(passwordChangeProblem({ hasPassword: true, currentCorrect: true, current: "rafi12345", next: "newpass123" })).toBeNull();
  });
});

describe("deletionProblem", () => {
  const ok = { confirm: "DELETE", hasPassword: true, passwordCorrect: true, upcomingSessions: 0 };

  it("allows deletion when everything checks out", () => {
    expect(deletionProblem(ok)).toBeNull();
  });

  it("needs DELETE typed exactly (capitals)", () => {
    expect(deletionProblem({ ...ok, confirm: "delete" })).toMatch(/DELETE/);
  });

  it("needs the right password on a password account, but not on a Google-only one", () => {
    expect(deletionProblem({ ...ok, passwordCorrect: false })).toBe("Your password is wrong");
    expect(deletionProblem({ ...ok, hasPassword: false, passwordCorrect: false })).toBeNull();
  });

  it("waits until upcoming counsellor sessions are cancelled", () => {
    expect(deletionProblem({ ...ok, upcomingSessions: 1 })).toMatch(/upcoming counsellor session on/);
    expect(deletionProblem({ ...ok, upcomingSessions: 2 })).toMatch(/2 upcoming counsellor sessions/);
  });
});

describe("householdsToDelete", () => {
  it("deletes only the households the user owns", () => {
    expect(householdsToDelete([{ householdId: "h1", role: "OWNER" }, { householdId: "h2", role: "CONTRIBUTOR" }])).toEqual(["h1"]);
  });
});
