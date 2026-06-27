import type { Category, SignalType } from "@prisma/client";
import {
  GraduationCap,
  Briefcase,
  Wallet,
  ShoppingBag,
  Plane,
  HeartPulse,
  User,
  Receipt,
  Megaphone,
  Mail,
  CalendarClock,
  CreditCard,
  Stamp,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_META: Record<
  Category,
  { label: string; icon: LucideIcon; dot: string }
> = {
  EDUCATION: { label: "Education", icon: GraduationCap, dot: "bg-blue-500" },
  WORK: { label: "Work", icon: Briefcase, dot: "bg-violet-500" },
  FINANCE: { label: "Finance", icon: Wallet, dot: "bg-emerald-500" },
  SHOPPING: { label: "Shopping", icon: ShoppingBag, dot: "bg-amber-500" },
  TRAVEL: { label: "Travel", icon: Plane, dot: "bg-sky-500" },
  HEALTH: { label: "Health", icon: HeartPulse, dot: "bg-rose-500" },
  PERSONAL: { label: "Personal", icon: User, dot: "bg-teal-500" },
  RECEIPTS: { label: "Receipts", icon: Receipt, dot: "bg-lime-600" },
  PROMOTIONS: { label: "Promotions", icon: Megaphone, dot: "bg-zinc-400" },
  OTHER: { label: "Other", icon: Mail, dot: "bg-zinc-400" },
};

export const SIGNAL_META: Record<
  SignalType,
  { label: string; icon: LucideIcon }
> = {
  DEADLINE: { label: "Deadline", icon: CalendarClock },
  PAYMENT: { label: "Payment", icon: CreditCard },
  INTERVIEW: { label: "Interview", icon: Briefcase },
  EXAM: { label: "Exam", icon: GraduationCap },
  VISA: { label: "Visa", icon: Stamp },
  EVENT: { label: "Event", icon: CalendarDays },
  APPOINTMENT: { label: "Appointment", icon: CalendarClock },
};
