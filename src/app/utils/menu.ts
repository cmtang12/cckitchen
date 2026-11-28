import type { MealPlan } from "../types";

export function countMenuItems(plan: Pick<MealPlan, "menu">): number {
  return (plan.menu?.sections || []).reduce((n, s) => n + s.items.length, 0);
}

export function formatMenuDate(date?: string): string {
  if (!date) return "";
  // yyyy-mm-dd, read as a local date (not UTC) so it doesn't shift a day.
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
