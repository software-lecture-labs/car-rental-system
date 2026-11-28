import type { BreakdownResolution, RentalResponse, RollbackRequest } from "@/lib/api/types";
import {
  addHours,
  compareParts,
  hoursBetween,
  parseLocalDateTime,
  rentalDaysBetween,
  toDateInput,
  type DateTimeParts,
} from "@/lib/datetime";

export const NO_SHOW_GRACE_HOURS = 4;

export type RentalPhase = "upcoming" | "pickup-due" | "missed" | "active" | "overdue" | "completed" | "closed";

type Timing = Pick<RentalResponse, "status" | "pickedUpAt" | "rentalStart" | "rentalEnd">;

export function rentalPhase(rental: Timing, now: DateTimeParts): RentalPhase {
  if (rental.status === "COMPLETED") return "completed";
  if (rental.status !== "PENDING") return "closed";
  const start = parseLocalDateTime(rental.rentalStart);
  const end = parseLocalDateTime(rental.rentalEnd);
  if (!start || !end) return "upcoming";
  if (rental.pickedUpAt) return compareParts(now, end) > 0 ? "overdue" : "active";
  if (toDateInput(now) < toDateInput(start)) return "upcoming";
  return compareParts(now, addHours(start, NO_SHOW_GRACE_HOURS)) > 0 ? "missed" : "pickup-due";
}

export function pickupDeadline(rental: Pick<RentalResponse, "rentalStart">): DateTimeParts | null {
  const start = parseLocalDateTime(rental.rentalStart);
  return start ? addHours(start, NO_SHOW_GRACE_HOURS) : null;
}

export function isReturnDueToday(rental: Timing, now: DateTimeParts): boolean {
  const end = parseLocalDateTime(rental.rentalEnd);
  return rentalPhase(rental, now) === "active" && end !== null && toDateInput(end) === toDateInput(now);
}

export function hoursLate(rental: Pick<RentalResponse, "rentalEnd">, now: DateTimeParts): number {
  const end = parseLocalDateTime(rental.rentalEnd);
  if (!end) return 0;
  return Math.max(0, Math.floor(hoursBetween(end, now)));
}

const toKurus = (amount: number) => Math.round(amount * 100);

export function amountDueAtPickup(rental: Pick<RentalResponse, "totalAmount" | "depositAmount">): number {
  return (toKurus(rental.totalAmount) - toKurus(rental.depositAmount)) / 100;
}

export function unusedDaysRefund(
  rental: Pick<RentalResponse, "rentalStart" | "rentalEnd" | "totalAmount">,
  now: DateTimeParts,
): number {
  const start = parseLocalDateTime(rental.rentalStart);
  if (!start) return 0;
  const days = rentalDaysBetween(rental.rentalStart, rental.rentalEnd);
  const fullDaysUsed = Math.trunc(hoursBetween(start, now) / 24);
  const usedDays = Math.min(Math.max(fullDaysUsed, 0), days);
  const total = toKurus(rental.totalAmount);
  const used = Math.round((total * usedDays) / days);
  return (total - used) / 100;
}

export type RollbackReason = RollbackRequest["reason"];

export function rollbackRefund(
  rental: Pick<RentalResponse, "rentalStart" | "rentalEnd" | "totalAmount" | "depositAmount" | "pickedUpAt">,
  reason: RollbackReason,
  resolution: BreakdownResolution,
  now: DateTimeParts,
): number {
  if (reason === "CUSTOMER_VIOLATION") return 0;
  if (reason === "BREAKDOWN") return resolution === "REFUND" ? unusedDaysRefund(rental, now) : 0;
  return rental.pickedUpAt ? unusedDaysRefund(rental, now) : rental.depositAmount;
}
