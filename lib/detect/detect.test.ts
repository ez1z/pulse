import { describe, it, expect } from "vitest";
import { detect } from "./index";
import type { DetectInput } from "./types";

const NOW = new Date("2026-06-26T12:00:00Z");

function makeInput(p: Partial<DetectInput>): DetectInput {
  return {
    subject: "",
    bodyText: "",
    snippet: "",
    fromEmail: "someone@example.com",
    fromName: "Someone",
    fromDomain: "example.com",
    toEmails: "me@example.com",
    gmailLabels: [],
    internalDate: NOW,
    ...p,
  };
}

describe("categorize", () => {
  it("flags .edu senders as Education", () => {
    const r = detect(
      makeInput({ fromDomain: "stanford.edu", subject: "Course registration" }),
      NOW
    );
    expect(r.category).toBe("EDUCATION");
  });

  it("flags banks as Finance", () => {
    const r = detect(
      makeInput({ fromDomain: "chase.com", subject: "Your statement is ready" }),
      NOW
    );
    expect(r.category).toBe("FINANCE");
  });

  it("flags promotional mail via Gmail label", () => {
    const r = detect(
      makeInput({ gmailLabels: ["CATEGORY_PROMOTIONS"], subject: "Big sale!" }),
      NOW
    );
    expect(r.category).toBe("PROMOTIONS");
    expect(r.importanceScore).toBeLessThanOrEqual(15);
  });

  it("treats webmail person as Personal", () => {
    const r = detect(
      makeInput({ fromEmail: "jane@gmail.com", fromDomain: "gmail.com", subject: "lunch?" }),
      NOW
    );
    expect(r.category).toBe("PERSONAL");
  });

  it("defaults unknown automated senders to Other", () => {
    const r = detect(
      makeInput({ fromEmail: "noreply@randomservice.io", fromDomain: "randomservice.io" }),
      NOW
    );
    expect(r.category).toBe("OTHER");
  });
});

describe("signals", () => {
  it("detects a payment with amount and due date", () => {
    const r = detect(
      makeInput({
        fromDomain: "chase.com",
        subject: "Payment due July 1, 2026",
        bodyText: "Your minimum payment of $120.50 is due by July 1, 2026.",
      }),
      NOW
    );
    const pay = r.signals.find((s) => s.type === "PAYMENT");
    expect(pay).toBeTruthy();
    expect(pay?.amount).toBeCloseTo(120.5);
    expect(pay?.currency).toBe("USD");
    expect(pay?.dueDate?.getFullYear()).toBe(2026);
    expect(pay?.reason).toContain("USD");
  });

  it("detects an interview", () => {
    const r = detect(
      makeInput({
        subject: "Interview invitation",
        bodyText: "We'd like to schedule a phone screen with you.",
      }),
      NOW
    );
    expect(r.signals.some((s) => s.type === "INTERVIEW")).toBe(true);
  });

  it("detects a deadline only when a date is present", () => {
    const withDate = detect(
      makeInput({ subject: "Application deadline", bodyText: "Submit by August 15, 2026." }),
      NOW
    );
    expect(withDate.signals.some((s) => s.type === "DEADLINE")).toBe(true);

    const noDate = detect(
      makeInput({ subject: "deadline reminder", bodyText: "the deadline is approaching" }),
      NOW
    );
    expect(noDate.signals.some((s) => s.type === "DEADLINE")).toBe(false);
  });

  it("parses relative dates like tomorrow", () => {
    const r = detect(
      makeInput({ subject: "Appointment", bodyText: "Your appointment is scheduled for tomorrow." }),
      NOW
    );
    const appt = r.signals.find((s) => s.type === "APPOINTMENT");
    // tomorrow relative to NOW (Jun 26) -> Jun 27
    expect(appt?.dueDate && appt.dueDate.getDate()).toBe(27);
  });

  it("every signal carries a non-empty reason", () => {
    const r = detect(
      makeInput({
        fromDomain: "uscis.gov",
        subject: "Visa appointment confirmation",
        bodyText: "Your biometrics appointment is on July 3, 2026.",
      }),
      NOW
    );
    expect(r.signals.length).toBeGreaterThan(0);
    for (const s of r.signals) expect(s.reason.length).toBeGreaterThan(0);
  });
});

describe("noise suppression", () => {
  it("emits no signals for promotional mail", () => {
    const r = detect(
      makeInput({
        gmailLabels: ["CATEGORY_PROMOTIONS"],
        subject: "Webinar invitation — join us!",
        bodyText: "You're invited to our webinar on August 10, 2026. RSVP now.",
      }),
      NOW
    );
    expect(r.signals).toHaveLength(0);
  });

  it("emits no signals for the user's own sent mail and damps its score", () => {
    const r = detect(
      makeInput({
        gmailLabels: ["SENT"],
        subject: "URGENT: payment due",
        bodyText: "Reminder, the invoice of $500 is due by August 1, 2026.",
      }),
      NOW
    );
    expect(r.signals).toHaveLength(0);
    expect(r.importanceScore).toBeLessThan(45); // below the dashboard attention bar
  });

  it("ignores due dates that are stale relative to now", () => {
    // Email arrived in January referencing a January deadline; by NOW (late
    // June) it is long gone and should not fire a date-required signal.
    const r = detect(
      makeInput({
        internalDate: new Date("2026-01-05T12:00:00Z"),
        subject: "Application deadline",
        bodyText: "The application deadline is January 20, 2026.",
      }),
      NOW
    );
    expect(r.signals.some((s) => s.type === "DEADLINE")).toBe(false);
  });

  it("collapses overlapping signals on one message to a single strongest one", () => {
    const r = detect(
      makeInput({
        fromDomain: "uscis.gov",
        subject: "Visa interview appointment",
        bodyText:
          "Your visa biometrics appointment is on July 10, 2026. Deadline to confirm by July 5, 2026.",
      }),
      NOW
    );
    expect(r.signals).toHaveLength(1);
    expect(r.signals[0].type).toBe("VISA");
  });

  it("does not treat a generic marketing 'schedule a call' as an interview", () => {
    const r = detect(
      makeInput({
        fromDomain: "university.example",
        subject: "Discover our programs",
        bodyText: "Schedule a call with an admissions counselor today!",
      }),
      NOW
    );
    expect(r.signals.some((s) => s.type === "INTERVIEW")).toBe(false);
  });
});

describe("importance", () => {
  it("ranks an overdue payment above a promo", () => {
    const pay = detect(
      makeInput({
        fromDomain: "chase.com",
        subject: "Overdue payment",
        bodyText: "Your payment of $50 was due June 20, 2026.",
      }),
      NOW
    );
    const promo = detect(
      makeInput({ gmailLabels: ["CATEGORY_PROMOTIONS"], subject: "50% off everything" }),
      NOW
    );
    expect(pay.importanceScore).toBeGreaterThan(promo.importanceScore);
  });

  it("scores are clamped to 0-100", () => {
    const r = detect(
      makeInput({
        fromDomain: "chase.com",
        subject: "Final notice: payment overdue",
        bodyText: "Payment of $999 was due June 1, 2026. Interview tomorrow. Exam June 27, 2026.",
      }),
      NOW
    );
    expect(r.importanceScore).toBeGreaterThanOrEqual(0);
    expect(r.importanceScore).toBeLessThanOrEqual(100);
  });
});
