import { describe, expect, it } from "vitest";
import type { RentalResponse } from "@/lib/api/types";
import { parseLocalDateTime, type DateTimeParts } from "./datetime";
import { rentalStamp } from "./labels";
import {
  amountDueAtPickup,
  hoursLate,
  isReturnDueToday,
  pickupDeadline,
  rentalPhase,
  rollbackRefund,
  unusedDaysRefund,
} from "./rentals";

const at = (value: string): DateTimeParts => parseLocalDateTime(value)!;

function rental(overrides: Partial<RentalResponse> = {}): RentalResponse {
  return {
    id: "r1",
    carId: "c1",
    carPlate: "34ABC123",
    carBrand: "Renault",
    carModel: "Clio",
    customerId: "u1",
    customerFullName: "Ayşe Yılmaz",
    rentalStart: "2026-12-05T10:00:00",
    rentalEnd: "2026-12-08T10:00:00",
    transactionDate: "2026-11-28T09:00:00",
    dailyPrice: 1000,
    discountRate: 0,
    totalAmount: 3000,
    depositAmount: 600,
    refundedAmount: 0,
    pickedUpAt: null,
    status: "PENDING",
    cancellationReason: null,
    replacesRentalId: null,
    ...overrides,
  };
}

describe("rentalPhase", () => {
  it("başlangıç gününden önce yaklaşan sayar", () => {
    expect(rentalPhase(rental(), at("2026-12-04T23:59:00"))).toBe("upcoming");
  });

  it("başlangıç günü saat gelmeden de teslim edilebilir", () => {
    expect(rentalPhase(rental(), at("2026-12-05T08:00:00"))).toBe("pickup-due");
  });

  it("başlangıçtan 4 saat sonrasına kadar teslim bekler, sonra süre dolar", () => {
    expect(rentalPhase(rental(), at("2026-12-05T14:00:00"))).toBe("pickup-due");
    expect(rentalPhase(rental(), at("2026-12-05T14:01:00"))).toBe("missed");
    expect(pickupDeadline(rental())).toEqual(at("2026-12-05T14:00:00"));
  });

  it("teslim alınmış kiralama bitişe kadar kirada, sonra gecikmiş", () => {
    const picked = rental({ pickedUpAt: "2026-12-05T10:05:00" });
    expect(rentalPhase(picked, at("2026-12-08T10:00:00"))).toBe("active");
    expect(rentalPhase(picked, at("2026-12-08T10:01:00"))).toBe("overdue");
  });

  it("kapanmış kiralamaları ayırır", () => {
    expect(rentalPhase(rental({ status: "COMPLETED" }), at("2026-12-06T10:00:00"))).toBe("completed");
    expect(rentalPhase(rental({ status: "CANCELLED" }), at("2026-12-06T10:00:00"))).toBe("closed");
    expect(rentalPhase(rental({ status: "ROLLED_BACK" }), at("2026-12-06T10:00:00"))).toBe("closed");
  });
});

describe("iade günü ve gecikme", () => {
  const picked = rental({ pickedUpAt: "2026-12-05T10:05:00" });

  it("iadesi bugün olan kirayı bulur", () => {
    expect(isReturnDueToday(picked, at("2026-12-08T08:00:00"))).toBe(true);
    expect(isReturnDueToday(picked, at("2026-12-07T08:00:00"))).toBe(false);
    expect(isReturnDueToday(rental(), at("2026-12-08T08:00:00"))).toBe(false);
  });

  it("gecikmeyi tam saat olarak hesaplar", () => {
    expect(hoursLate(picked, at("2026-12-08T09:00:00"))).toBe(0);
    expect(hoursLate(picked, at("2026-12-08T13:30:00"))).toBe(3);
  });
});

describe("para önizlemeleri", () => {
  it("teslimde kalan tutarı kuruş hatasız verir", () => {
    expect(amountDueAtPickup(rental({ totalAmount: 1234.56, depositAmount: 246.91 }))).toBe(987.65);
  });

  it("kullanılmayan günleri backend gibi hesaplar", () => {
    expect(unusedDaysRefund(rental(), at("2026-12-05T09:00:00"))).toBe(3000);
    expect(unusedDaysRefund(rental(), at("2026-12-06T11:00:00"))).toBe(2000);
    expect(unusedDaysRefund(rental(), at("2026-12-09T10:00:00"))).toBe(0);
    expect(unusedDaysRefund(rental({ totalAmount: 1000 }), at("2026-12-06T10:00:00"))).toBe(666.67);
  });

  it("geri alma sebebine göre iadeyi seçer", () => {
    const now = at("2026-12-06T11:00:00");
    const reserved = rental();
    const picked = rental({ pickedUpAt: "2026-12-05T10:00:00" });
    expect(rollbackRefund(reserved, "COMPANY_DECISION", "REFUND", now)).toBe(600);
    expect(rollbackRefund(reserved, "CUSTOMER_VIOLATION", "REFUND", now)).toBe(0);
    expect(rollbackRefund(picked, "COMPANY_DECISION", "REFUND", now)).toBe(2000);
    expect(rollbackRefund(picked, "BREAKDOWN", "REFUND", now)).toBe(2000);
    expect(rollbackRefund(picked, "BREAKDOWN", "REPLACEMENT", now)).toBe(0);
  });
});

describe("rentalStamp", () => {
  it("zamana göre teslim bekliyor ve gecikti damgası basar", () => {
    expect(rentalStamp(rental(), at("2026-12-01T10:00:00")).label).toBe("Rezerve");
    expect(rentalStamp(rental(), at("2026-12-05T09:00:00")).label).toBe("Teslim bekliyor");
    const picked = rental({ pickedUpAt: "2026-12-05T10:00:00" });
    expect(rentalStamp(picked, at("2026-12-06T10:00:00")).label).toBe("Kirada");
    expect(rentalStamp(picked, at("2026-12-09T10:00:00"))).toMatchObject({ label: "Gecikti", tone: "err" });
  });

  it("zaman verilmezse eski davranışı korur", () => {
    expect(rentalStamp(rental()).label).toBe("Rezerve");
    expect(rentalStamp(rental({ pickedUpAt: "2026-12-05T10:00:00", replacesRentalId: "r0" }))).toMatchObject({
      label: "Kirada",
      note: "Yedek araç",
    });
  });
});
