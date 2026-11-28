"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plate } from "@/components/doc/Plate";
import { ReceiptLine } from "@/components/doc/Receipt";
import { Stamp } from "@/components/doc/Stamp";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SelectInput } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { buttonClass } from "@/components/ui/button";
import { clientApi } from "@/lib/api/client";
import type { BreakdownResolution, CarResponse, LocalDateTime, RentalResponse, RollbackRequest } from "@/lib/api/types";
import { compareParts, formatDateTimeNumeric, istanbulNow, parseLocalDateTime, type DateTimeParts } from "@/lib/datetime";
import { formatPlate, formatTL } from "@/lib/format";
import { rentalStamp } from "@/lib/labels";
import { conflictKind, errorMessage } from "@/lib/messages";
import {
  amountDueAtPickup,
  hoursLate,
  pickupDeadline,
  rentalPhase,
  rollbackRefund,
  type RollbackReason,
} from "@/lib/rentals";
import { ledger } from "./ledger";

const REASONS: { value: RollbackReason; label: string; effect: (pickedUp: boolean) => string }[] = [
  {
    value: "COMPANY_DECISION",
    label: "Şirket kararı",
    effect: (p) =>
      p ? "Kullanılmayan günlerin ücreti müşteriye iade edilir, araç müsait olur." : "Rezervasyon iptal edilir, ön ödeme müşteriye iade edilir.",
  },
  {
    value: "CUSTOMER_VIOLATION",
    label: "Müşteri kural ihlali",
    effect: (p) => (p ? "Ücret iade edilmez, araç müsait olur." : "Rezervasyon iptal edilir, ön ödeme iade edilmez."),
  },
  { value: "BREAKDOWN", label: "Arıza", effect: () => "Araç bakıma alınır." },
];

type ActionKind = "pickup" | "return" | "rollback";
type Action = { kind: ActionKind; rental: RentalResponse };
type BalanceCheck = { value: number | null; failed: boolean };

export function RentalTable({
  rentals,
  cars,
  now: nowText,
  showCar = true,
  showCustomer = true,
  emptyText = "Kiralama yok.",
}: {
  rentals: RentalResponse[];
  cars: CarResponse[];
  now: LocalDateTime;
  showCar?: boolean;
  showCustomer?: boolean;
  emptyText?: string;
}) {
  const router = useRouter();
  const now = parseLocalDateTime(nowText) ?? istanbulNow();
  const [pending, startTransition] = useTransition();
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [balance, setBalance] = useState<BalanceCheck | null>(null);
  const [reason, setReason] = useState<RollbackReason>("COMPANY_DECISION");
  const [resolution, setResolution] = useState<BreakdownResolution>("REFUND");
  const [replacementId, setReplacementId] = useState("");

  function open(kind: ActionKind, rental: RentalResponse) {
    setAction({ kind, rental });
    setError(null);
    setMessage(null);
    setReason("COMPANY_DECISION");
    setResolution("REFUND");
    setReplacementId("");
    setBalance(null);
    if (kind === "pickup") {
      clientApi.customers.get(rental.customerId).then(
        (customer) => setBalance({ value: customer.balance, failed: false }),
        () => setBalance({ value: null, failed: true }),
      );
    }
  }

  function close() {
    if (!pending) setAction(null);
  }

  function rollbackBody(): RollbackRequest {
    if (reason !== "BREAKDOWN") return { reason };
    return resolution === "REPLACEMENT" ? { reason, resolution, replacementCarId: replacementId } : { reason, resolution };
  }

  function confirm() {
    if (!action) return;
    const { kind, rental } = action;
    if (kind === "rollback" && reason === "BREAKDOWN" && resolution === "REPLACEMENT" && !replacementId) {
      setError("Yedek araç seç.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        let text: string;
        if (kind === "pickup") {
          await clientApi.rentals.pickup(rental.id);
          text = `${formatPlate(rental.carPlate)} teslim edildi. Müşterinin bakiyesinden ${formatTL(amountDueAtPickup(rental))} düşüldü.`;
        } else if (kind === "return") {
          await clientApi.rentals.complete(rental.id);
          text = `${formatPlate(rental.carPlate)} iade alındı.`;
        } else {
          const result = await clientApi.rentals.rollback(rental.id, rollbackBody());
          const done = rental.pickedUpAt ? "Kiralama sonlandırıldı." : "Rezervasyon iptal edildi.";
          const refunded = result.id === rental.id ? result.refundedAmount : 0;
          const replaced = result.id !== rental.id ? ` Yedek araç ${formatPlate(result.carPlate)} müşteriye verildi.` : "";
          text = `${done}${refunded > 0 ? ` Müşteriye ${formatTL(refunded)} iade edildi.` : ""}${replaced}`;
        }
        setMessage(text);
        setAction(null);
        router.refresh();
      } catch (e) {
        setError(
          conflictKind(e) === "insufficient-balance"
            ? `Müşterinin bakiyesi teslimde alınacak ${formatTL(amountDueAtPickup(rental))} tutarı karşılamıyor.`
            : errorMessage(e, "rental-action"),
        );
      }
    });
  }

  const replacements = (rental: RentalResponse) => cars.filter((c) => c.status === "AVAILABLE" && c.id !== rental.carId);
  const columns = 6 + (showCar ? 1 : 0) + (showCustomer ? 1 : 0);

  return (
    <div className="space-y-3">
      {message ? <Notice tone="ok" title={message} /> : null}
      {rentals.length === 0 ? (
        <p className="border-t border-navy py-4 text-sm text-muted">{emptyText}</p>
      ) : (
        <div className={ledger.wrap}>
          <table className={`${ledger.table} ${columns > 7 ? "min-w-[980px]" : ""}`}>
            <caption className="sr-only">Kiralamalar</caption>
            <thead>
              <tr>
                <th scope="col" className={ledger.th}>No</th>
                {showCar ? <th scope="col" className={ledger.th}>Araç</th> : null}
                {showCustomer ? <th scope="col" className={ledger.th}>Müşteri</th> : null}
                <th scope="col" className={ledger.th}>Dönem</th>
                <th scope="col" className={ledger.thNum}>Toplam</th>
                <th scope="col" className={ledger.thNum}>Ön ödeme</th>
                <th scope="col" className={ledger.th}>Durum</th>
                <th scope="col" className={ledger.th}><span className="sr-only">İşlemler</span></th>
              </tr>
            </thead>
            <tbody>
              {rentals.map((r) => {
                const stamp = rentalStamp(r, now);
                const phase = rentalPhase(r, now);
                const label = `${formatPlate(r.carPlate)}, ${r.customerFullName}`;
                const busy = pending && action?.rental.id === r.id;
                return (
                  <tr key={r.id} className={ledger.tr} aria-busy={busy}>
                    <td className={ledger.tdMono}>{r.id.slice(0, 8).toUpperCase()}</td>
                    {showCar ? (
                      <td className={ledger.td}>
                        <Link href={`/admin/araclar/${r.carId}`} className="flex items-center gap-2 hover:underline">
                          <Plate plate={r.carPlate} size="sm" />
                          <span className="whitespace-nowrap text-muted">
                            {r.carBrand} {r.carModel}
                          </span>
                        </Link>
                      </td>
                    ) : null}
                    {showCustomer ? (
                      <td className={`${ledger.td} font-medium whitespace-nowrap text-navy`}>
                        <Link href={`/admin/musteriler/${r.customerId}`} className="underline-offset-4 hover:underline">
                          {r.customerFullName}
                        </Link>
                      </td>
                    ) : null}
                    <td className={`${ledger.tdMono} text-xs leading-snug`}>
                      {formatDateTimeNumeric(r.rentalStart)}
                      <br />
                      <span className={phase === "overdue" ? "font-semibold text-err" : "text-muted"}>→ {formatDateTimeNumeric(r.rentalEnd)}</span>
                    </td>
                    <td className={ledger.tdNum}>{formatTL(r.totalAmount)}</td>
                    <td className={ledger.tdNum}>{formatTL(r.depositAmount)}</td>
                    <td className={ledger.td}>
                      <Stamp label={stamp.label} tone={stamp.tone} note={stamp.note} size="sm" animate={false} />
                    </td>
                    <td className={`${ledger.td} whitespace-nowrap`}>
                      <RowActions phase={phase} label={label} busy={busy} onAction={(kind) => open(kind, r)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={action !== null}
        title={dialogTitle(action)}
        confirmLabel={confirmLabel(action)}
        pendingLabel="İşleniyor…"
        tone={action?.kind === "rollback" ? "danger" : "primary"}
        pending={pending}
        error={error}
        confirmDisabled={action?.kind === "pickup" && pickupBlocked(action.rental, balance)}
        onClose={close}
        onConfirm={confirm}
      >
        {action ? <RentalSummary rental={action.rental} /> : null}
        {action?.kind === "pickup" ? <PickupDetails rental={action.rental} balance={balance} /> : null}
        {action?.kind === "return" ? <ReturnDetails rental={action.rental} now={now} /> : null}
        {action?.kind === "rollback" ? (
          <RollbackDetails
            rental={action.rental}
            now={now}
            reason={reason}
            resolution={resolution}
            replacementId={replacementId}
            replacements={replacements(action.rental)}
            onReason={setReason}
            onResolution={setResolution}
            onReplacement={setReplacementId}
          />
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

function RowActions({
  phase,
  label,
  busy,
  onAction,
}: {
  phase: ReturnType<typeof rentalPhase>;
  label: string;
  busy: boolean;
  onAction: (kind: ActionKind) => void;
}) {
  const sr = <span className="sr-only">: {label}</span>;
  if (phase === "pickup-due") {
    return (
      <span className="inline-flex items-center gap-1.5">
        <button type="button" className={buttonClass("primary", "sm")} disabled={busy} onClick={() => onAction("pickup")}>
          Teslim et{sr}
        </button>
        <button type="button" className={buttonClass("danger", "sm")} disabled={busy} onClick={() => onAction("rollback")}>
          İptal et…{sr}
        </button>
      </span>
    );
  }
  if (phase === "upcoming" || phase === "missed") {
    return (
      <button type="button" className={buttonClass("danger", "sm")} disabled={busy} onClick={() => onAction("rollback")}>
        İptal et…{sr}
      </button>
    );
  }
  if (phase === "active" || phase === "overdue") {
    return (
      <span className="inline-flex items-center gap-1.5">
        <button type="button" className={buttonClass("primary", "sm")} disabled={busy} onClick={() => onAction("return")}>
          İade al{sr}
        </button>
        <button type="button" className={buttonClass("danger", "sm")} disabled={busy} onClick={() => onAction("rollback")}>
          Sonlandır…{sr}
        </button>
      </span>
    );
  }
  return <span className="text-xs text-muted">—</span>;
}

function dialogTitle(action: Action | null): string {
  if (!action) return "";
  if (action.kind === "pickup") return "Aracı teslim et";
  if (action.kind === "return") return "İadeyi al";
  return action.rental.pickedUpAt ? "Kiralamayı sonlandır" : "Rezervasyonu iptal et";
}

function confirmLabel(action: Action | null): string {
  if (!action) return "";
  if (action.kind === "pickup") return "Teslim et";
  if (action.kind === "return") return "İade al";
  return action.rental.pickedUpAt ? "Sonlandır" : "İptal et";
}

function pickupBlocked(rental: RentalResponse, balance: BalanceCheck | null): boolean {
  if (!balance) return true;
  if (balance.failed || balance.value === null) return false;
  return balance.value < amountDueAtPickup(rental);
}

function RentalSummary({ rental }: { rental: RentalResponse }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border border-rule bg-card px-3 py-2">
      <dt className="doc-label self-center">Araç</dt>
      <dd className="text-navy">
        <span className="figures">{formatPlate(rental.carPlate)}</span> · {rental.carBrand} {rental.carModel}
      </dd>
      <dt className="doc-label self-center">Müşteri</dt>
      <dd className="text-navy">{rental.customerFullName}</dd>
      <dt className="doc-label self-center">Dönem</dt>
      <dd className="figures text-navy">
        {formatDateTimeNumeric(rental.rentalStart)} → {formatDateTimeNumeric(rental.rentalEnd)}
      </dd>
    </dl>
  );
}

function PickupDetails({ rental, balance }: { rental: RentalResponse; balance: BalanceCheck | null }) {
  const due = amountDueAtPickup(rental);
  const deadline = pickupDeadline(rental);
  const short = balance?.value != null && balance.value < due ? Math.round((due - balance.value) * 100) / 100 : 0;
  return (
    <>
      <div>
        <ReceiptLine label="Kiralama toplamı" value={formatTL(rental.totalAmount)} tone="muted" />
        <ReceiptLine label="Rezervasyonda alınan ön ödeme" value={formatTL(rental.depositAmount)} tone="muted" />
        <ReceiptLine label="Şimdi bakiyeden düşülecek" value={formatTL(due)} />
        <ReceiptLine
          label="Müşterinin bakiyesi"
          value={!balance ? "Kontrol ediliyor…" : balance.failed || balance.value === null ? "Okunamadı" : formatTL(balance.value)}
        />
      </div>
      {short > 0 ? (
        <Notice tone="warn" title="Bakiye yetersiz.">
          Teslim için <span className="figures">{formatTL(short)}</span> daha gerekiyor.{" "}
          <Link href={`/admin/musteriler/${rental.customerId}`}>Müşterinin sayfasından bakiye yükle</Link>.
        </Notice>
      ) : null}
      <p className="text-muted">
        Araç kirada durumuna geçer.
        {deadline ? (
          <>
            {" "}
            Son teslim zamanı <span className="figures">{formatDateTimeNumeric(deadline)}</span>.
          </>
        ) : null}
      </p>
    </>
  );
}

function ReturnDetails({ rental, now }: { rental: RentalResponse; now: DateTimeParts }) {
  const end = parseLocalDateTime(rental.rentalEnd);
  const late = hoursLate(rental, now);
  const early = end !== null && compareParts(now, end) < 0;
  return (
    <>
      {late > 0 ? (
        <Notice tone="warn" title={`İade ${late} saat gecikti.`}>
          Gecikme ücreti şu an uygulanmıyor; müşteriden ek tutar alınmaz.
        </Notice>
      ) : early ? (
        <p>
          Planlanan iadeden önce geliyor. Kiralamanın bitişi şimdiye çekilir; kullanılmayan günlerin ücreti iade edilmez.
        </p>
      ) : (
        <p>Zamanında iade.</p>
      )}
      <p className="text-muted">Müşterinin bakiyesi değişmez. Araç müsait durumuna geçer.</p>
    </>
  );
}

function RollbackDetails({
  rental,
  now,
  reason,
  resolution,
  replacementId,
  replacements,
  onReason,
  onResolution,
  onReplacement,
}: {
  rental: RentalResponse;
  now: DateTimeParts;
  reason: RollbackReason;
  resolution: BreakdownResolution;
  replacementId: string;
  replacements: CarResponse[];
  onReason: (reason: RollbackReason) => void;
  onResolution: (resolution: BreakdownResolution) => void;
  onReplacement: (carId: string) => void;
}) {
  const pickedUp = Boolean(rental.pickedUpAt);
  const refund = rollbackRefund(rental, reason, resolution, now);
  const options = REASONS.filter((x) => x.value !== "BREAKDOWN" || pickedUp);
  return (
    <>
      <fieldset>
        <legend className="doc-label mb-2 text-navy!">Sebep</legend>
        <div className="space-y-1.5">
          {options.map((x) => (
            <label key={x.value} className="flex items-start gap-2.5">
              <input
                type="radio"
                name="geri-alma-sebep"
                className="mt-1 h-4 w-4 accent-navy"
                checked={reason === x.value}
                onChange={() => onReason(x.value)}
              />
              <span>
                <span className="font-semibold text-navy">{x.label}</span>
                <span className="block text-xs text-muted">{x.effect(pickedUp)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {reason === "BREAKDOWN" ? (
        <fieldset className="border-t border-rule pt-3">
          <legend className="doc-label mb-2 text-navy!">Çözüm</legend>
          <div className="space-y-1.5">
            <label className="flex items-center gap-2.5">
              <input type="radio" name="geri-alma-cozum" className="h-4 w-4 accent-navy" checked={resolution === "REFUND"} onChange={() => onResolution("REFUND")} />
              Kalan günlerin ücretini iade et
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="radio"
                name="geri-alma-cozum"
                className="h-4 w-4 accent-navy"
                checked={resolution === "REPLACEMENT"}
                onChange={() => onResolution("REPLACEMENT")}
              />
              Yedek araç ver (ücretsiz, aynı bitişe kadar)
            </label>
          </div>
          {resolution === "REPLACEMENT" ? (
            <SelectInput id="yedek-arac" aria-label="Yedek araç" className="mt-3" value={replacementId} onChange={(e) => onReplacement(e.target.value)}>
              <option value="">Müsait araç seç…</option>
              {replacements.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatPlate(c.plate)} · {c.brand} {c.model}
                </option>
              ))}
            </SelectInput>
          ) : null}
        </fieldset>
      ) : null}
      <div className="border-t border-rule pt-2">
        <ReceiptLine label="Müşteriye iade" value={formatTL(refund)} tone={refund > 0 ? "credit" : "default"} />
      </div>
    </>
  );
}
