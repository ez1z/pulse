import type { DetectInput, DetectionResult } from "./types";
import { categorize } from "./categorize";
import { extractSignals } from "./signals";
import { scoreImportance } from "./importance";

export type { DetectInput, DetectionResult, DetectedSignal } from "./types";
export { categorize } from "./categorize";
export { extractSignals } from "./signals";
export { scoreImportance } from "./importance";

/**
 * Run the full detection pipeline on a normalized message.
 * Pure function: same input -> same output (given a fixed `now`).
 */
export function detect(m: DetectInput, now: Date = new Date()): DetectionResult {
  const { category, reasons: catReasons } = categorize(m);

  // Signals are pure noise on marketing blasts and on the user's own outbound
  // mail (Gmail tags those with SENT/DRAFT). Skip extraction entirely there.
  const isPromotions = category === "PROMOTIONS";
  const isOwnMail =
    m.gmailLabels.includes("SENT") || m.gmailLabels.includes("DRAFT");
  const signals = isPromotions || isOwnMail ? [] : extractSignals(m, now);

  const { score, reasons: scoreReasons } = scoreImportance(m, category, signals, now);

  return {
    category,
    importanceScore: score,
    signals,
    reasons: [...catReasons, ...scoreReasons],
  };
}
