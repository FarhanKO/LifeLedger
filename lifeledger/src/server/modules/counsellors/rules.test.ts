import { describe, expect, it } from "vitest";
import { dhakaTime, fillTemplate, initialsOf, slotStarts, smartMatch, specializationFor } from "./rules";

const mon9 = new Date(Date.UTC(2026, 10, 9)); // Mon 9 Nov 2026 (a Dhaka calendar day)

describe("weekly availability → slots", () => {
  it("turns Tuesday 19:00 Dhaka into 13:00 UTC", () => {
    expect(dhakaTime(new Date(Date.UTC(2026, 10, 10)), "19:00").toISOString()).toBe("2026-11-10T13:00:00.000Z");
  });
  it("creates one slot per matching weekday, sorted", () => {
    const rules = [{ weekday: 2, time: "19:00" }, { weekday: 2, time: "10:00" }, { weekday: 5, time: "11:00" }];
    const slots = slotStarts(rules, mon9, 7, new Set());
    expect(slots.map((d) => d.toISOString())).toEqual(["2026-11-10T04:00:00.000Z", "2026-11-10T13:00:00.000Z", "2026-11-13T05:00:00.000Z"]);
  });
  it("skips leave days (Fri 13 Nov)", () => {
    const slots = slotStarts([{ weekday: 5, time: "11:00" }], mon9, 14, new Set(["2026-11-13"]));
    expect(slots.map((d) => d.toISOString())).toEqual(["2026-11-20T05:00:00.000Z"]);
  });
});

describe("Smart Match", () => {
  it("recommends freelancer-finance specialists for Rafi (irregular income, fund at 56%)", () => {
    expect(smartMatch({ dtiPercent: 10, fundPercent: 56, irregular: true, dependents: 2 }).topic).toBe("Freelancer finances");
  });
  it("recommends a debt specialist when the debt-to-income ratio is high", () => {
    expect(smartMatch({ dtiPercent: 35, fundPercent: 80, irregular: false, dependents: 0 }).topic).toBe("Debt & rescheduling");
  });
  it("falls back sensibly", () => {
    expect(smartMatch(null).topic).toBe("Budgeting");
    expect(smartMatch({ dtiPercent: 5, fundPercent: 30, irregular: false, dependents: 0 }).topic).toBe("Budgeting");
    expect(smartMatch({ dtiPercent: 5, fundPercent: 80, irregular: false, dependents: 3 }).topic).toBe("Family planning");
    expect(smartMatch({ dtiPercent: 5, fundPercent: 120, irregular: false, dependents: 0 }).topic).toBe("Tax & investment");
  });
});

describe("Emergency Help Directory", () => {
  it("matches an emergency to a counsellor speciality", () => {
    expect(specializationFor("DEBT")).toBe("Debt & rescheduling");
    expect(specializationFor("JOB_LOSS")).toBe("Budgeting");
  });
  it("fills the letter template and leaves unknown placeholders", () => {
    expect(fillTemplate("I am {name}; EMI {emi}; {other}", { name: "Rafi Ahmed", emi: "৳4,500" })).toBe("I am Rafi Ahmed; EMI ৳4,500; {other}");
  });
  it("makes avatar initials", () => {
    expect(initialsOf("Nusrat Jahan")).toBe("NJ");
    expect(initialsOf("md farhan ahmed")).toBe("MF");
  });
});
