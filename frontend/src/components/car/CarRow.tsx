import Link from "next/link";
import { Plate } from "@/components/doc/Plate";
import { Stamp } from "@/components/doc/Stamp";
import { CarImage } from "@/components/car/CarImage";
import { buttonClass } from "@/components/ui/button";
import type { AvailableCarResponse, CarResponse, PricingPolicyResponse } from "@/lib/api/types";
import { coverImageUrl } from "@/lib/api/urls";
import { formatPercent, formatTL } from "@/lib/format";
import { CAR_STATUS_LABELS, CAR_STATUS_TONES, FUEL_LABELS, TRANSMISSION_LABELS } from "@/lib/labels";
import { pickTier } from "@/lib/pricing";

export const CAR_LIST_CLASS = "grid grid-cols-2 gap-3 pt-3 max-[359px]:grid-cols-1 md:block md:pt-0";

/**
 * Listede bir araç: solda kapak, ortada plaka + ruhsat özetleri, sağda fiyat sütunu.
 * Kart değil, defter satırı: araçları 1px çizgiler ayırır.
 */
export function CarRow({
  car,
  offer,
  policies,
  href,
}: {
  car: CarResponse;
  offer?: AvailableCarResponse;
  policies: PricingPolicyResponse[];
  href: string;
}) {
  const title = `${car.brand} ${car.model}`;
  const tier = offer ? pickTier(policies, offer.rentalDays) : null;

  return (
    <article
      className="flex min-w-0 flex-col border border-rule md:grid md:grid-cols-12 md:gap-x-6 md:gap-y-4 md:border-0 md:border-b md:py-6"
      aria-labelledby={`arac-${car.id}`}
    >
      <Link href={href} tabIndex={-1} aria-hidden className="block md:col-span-4">
        <CarImage src={coverImageUrl(car.id)} alt="" className="aspect-[4/3] w-full md:rounded-sm" />
      </Link>

      <div className="min-w-0 px-2.5 pt-2.5 md:col-span-5 md:p-0">
        <div className="hidden flex-wrap items-center gap-3 md:flex">
          <Plate plate={car.plate} />
          {car.status !== "AVAILABLE" ? (
            <Stamp label={CAR_STATUS_LABELS[car.status]} tone={CAR_STATUS_TONES[car.status]} size="sm" animate={false} />
          ) : null}
        </div>
        {car.status !== "AVAILABLE" ? (
          <p className="doc-label mb-1 md:hidden">{CAR_STATUS_LABELS[car.status]}</p>
        ) : null}
        <h3 id={`arac-${car.id}`} className="text-base md:mt-3 md:text-[1.4rem]">
          <Link href={href} className="hover:underline hover:decoration-2 hover:underline-offset-4">
            {title}
          </Link>
        </h3>
        <p className="mt-0.5 text-xs text-muted md:mt-1 md:text-sm">
          <span className="figures">{car.productionYear}</span>
          <span className="md:hidden"> · {TRANSMISSION_LABELS[car.transmission]}</span>
          <span className="hidden md:inline"> model · {car.color}</span>
        </p>
        <dl className="mt-4 hidden grid-cols-3 border-t border-l border-rule text-sm md:grid">
          {[
            ["Yakıt", FUEL_LABELS[car.fuelType]],
            ["Vites", TRANSMISSION_LABELS[car.transmission]],
            ["Koltuk", String(car.seatCount)],
          ].map(([label, value]) => (
            <div key={label} className="border-r border-b border-rule px-2.5 py-1.5">
              <dt className="doc-label">{label}</dt>
              <dd className="font-medium text-navy">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-auto flex flex-col justify-between gap-3 p-2.5 md:col-span-3 md:mt-0 md:gap-4 md:border-l md:border-rule md:p-0 md:pl-6">
        {offer ? (
          <div>
            <p className="doc-label">{offer.rentalDays} gün toplam</p>
            <p className="figures mt-1 text-lg leading-none font-semibold text-navy md:text-[1.6rem]">{formatTL(offer.totalAmount)}</p>
            <p className="figures mt-1.5 text-xs text-muted md:mt-2">günlük {formatTL(car.dailyBasePrice)}</p>
            {offer.discountRate > 0 ? (
              <p className="mt-1 text-xs font-semibold text-ok">
                <span className="hidden md:inline">{tier?.policyName ?? "İndirim"} kademesi: </span>
                {formatPercent(offer.discountRate)} indirim
              </p>
            ) : null}
          </div>
        ) : (
          <div>
            <p className="doc-label">Günlük</p>
            <p className="figures mt-1 text-lg leading-none font-semibold text-navy md:text-[1.6rem]">{formatTL(car.dailyBasePrice)}</p>
            <p className="mt-2 hidden text-xs text-muted md:block">Tarih seçince toplam ve indirim hesaplanır.</p>
          </div>
        )}
        <Link href={href} className={buttonClass("outline", "sm", "w-full md:h-10 md:w-auto md:px-4 md:text-sm")}>
          İncele <span className="sr-only">: {title}</span>
        </Link>
      </div>
    </article>
  );
}
