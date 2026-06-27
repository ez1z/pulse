import type { Category, SignalType } from "@prisma/client";

/**
 * Provider-agnostic, normalized view of an email used by the detection engine.
 * Keeping this decoupled from Prisma lets the rules be pure and unit-testable.
 */
export interface DetectInput {
  subject: string;
  bodyText: string;
  snippet: string;
  fromEmail: string;
  fromName: string;
  fromDomain: string;
  toEmails: string;
  gmailLabels: string[];
  internalDate: Date;
}

export interface CategoryResult {
  category: Category;
  /** Human-readable explanations of why this category was chosen. */
  reasons: string[];
}

export interface DetectedSignal {
  type: SignalType;
  title: string;
  reason: string;
  dueDate?: Date;
  amount?: number;
  currency?: string;
  confidence: number; // 0-100
}

export interface DetectionResult {
  category: Category;
  importanceScore: number; // 0-100
  signals: DetectedSignal[];
  reasons: string[];
}
