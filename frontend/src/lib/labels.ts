import type { StampTone } from "@/components/doc/Stamp";
import type {
  CancellationReason,
  CarStatus,
  FuelType,
  RentalResponse,
  TransactionStatus,
  TransmissionType,
} from "@/lib/api/types";
import type { DateTimeParts } from "@/lib/datetime";
import { rentalPhase } from "@/lib/rentals";

export const FUEL_LABELS: Record<FuelType, string> = {
  GASOLINE: "Benzin",
  DIESEL: "Dizel",
  ELECTRIC: "Elektrik",
  HYBRID: "Hibrit",
};

export const TRANSMISSION_LABELS: Record<TransmissionType, string> = {
  MANUAL: "Manuel",
  AUTOMATIC: "Otomatik",
};

export const CAR_STATUS_LABELS: Record<CarStatus, string> = {
  AVAILABLE: "Müsait",
  RENTED: "Kirada",
  MAINTENANCE: "Bakımda",
};

export const CAR_STATUS_TONES: Record<CarStatus, StampTone> = {
  AVAILABLE: "ok",
  RENTED: "navy",
  MAINTENANCE: "warn",
};

export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = {
  PENDING: "Açık",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal edildi",
  ROLLED_BACK: "Geri alındı",
};

export const CANCELLATION_REASON_LABELS: Record<CancellationReason, string> = {
  CUSTOMER_REQUEST: "Müşteri isteği",
  NO_SHOW: "Teslim alınmadı",
  BREAKDOWN: "Arıza",
  COMPANY_DECISION: "Şirket kararı",
  CUSTOMER_VIOLATION: "Kural ihlali",
};

/** Kiralama damgası: durum + teslim bilgisi birlikte okunur. */
export function rentalStamp(
  rental: Pick<RentalResponse, "status" | "pickedUpAt" | "cancellationReason" | "replacesRentalId" | "rentalStart" | "rentalEnd">,
  now?: DateTimeParts,
): {
  label: string;
  tone: StampTone;
  note?: string;
} {
  const reason = rental.cancellationReason ? CANCELLATION_REASON_LABELS[rental.cancellationReason] : undefined;
  const phase = now ? rentalPhase(rental, now) : null;
  const replacement = rental.replacesRentalId ? "Yedek araç" : undefined;
  switch (rental.status) {
    case "PENDING":
      if (phase === "overdue") return { label: "Gecikti", tone: "err", note: replacement ?? "İade zamanı geçti" };
      if (rental.pickedUpAt) return { label: "Kirada", tone: "navy", note: replacement };
      if (phase === "pickup-due") return { label: "Teslim bekliyor", tone: "warn" };
      if (phase === "missed") return { label: "Süre doldu", tone: "muted", note: "Teslim alınmadı" };
      return { label: "Rezerve", tone: "navy" };
    case "COMPLETED":
      return { label: "Tamamlandı", tone: "ok" };
    case "CANCELLED":
      return { label: "İptal", tone: "err", note: reason };
    case "ROLLED_BACK":
      return { label: "Geri alındı", tone: "warn", note: reason };
  }
}
