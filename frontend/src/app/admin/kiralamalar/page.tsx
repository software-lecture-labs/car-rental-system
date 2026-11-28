import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RentalTable } from "@/components/admin/RentalTable";
import { SectionHead } from "@/components/layout/SectionHead";
import { BlockSkeleton } from "@/components/ui/Skeleton";
import { Notice } from "@/components/ui/Notice";
import { serverApi } from "@/lib/api/server";
import type { RentalResponse } from "@/lib/api/types";
import { attempt } from "@/lib/attempt";
import { istanbulNow, toLocalDateTime, type DateTimeParts } from "@/lib/datetime";
import { errorMessage } from "@/lib/messages";
import { rentalPhase } from "@/lib/rentals";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Kiralamalar" };

type Tab = {
  value: string | null;
  label: string;
  match: (rental: RentalResponse, now: DateTimeParts) => boolean;
  oldestFirst?: boolean;
};

const TABS: Tab[] = [
  { value: null, label: "Tümü", match: () => true },
  { value: "teslim", label: "Teslim bekleyen", match: (r, now) => rentalPhase(r, now) === "pickup-due", oldestFirst: true },
  { value: "yaklasan", label: "Yaklaşan", match: (r, now) => rentalPhase(r, now) === "upcoming", oldestFirst: true },
  { value: "kirada", label: "Kirada", match: (r, now) => rentalPhase(r, now) === "active", oldestFirst: true },
  { value: "geciken", label: "Geciken", match: (r, now) => rentalPhase(r, now) === "overdue", oldestFirst: true },
  { value: "tamamlanan", label: "Tamamlandı", match: (r) => r.status === "COMPLETED" },
  { value: "iptal", label: "İptal edildi", match: (r) => r.status === "CANCELLED" },
  { value: "geri-alinan", label: "Geri alındı", match: (r) => r.status === "ROLLED_BACK" },
];

export default function AdminRentalsPage({ searchParams }: PageProps<"/admin/kiralamalar">) {
  return (
    <>
      <SectionHead
        code="DEFTER 03"
        title="Kiralamalar"
        lead="Teslimde kalan tutar müşterinin bakiyesinden düşülür. Başlangıçtan 4 saat sonra teslim alınmayan rezervasyonları backend kendisi iptal eder."
      />
      <Suspense fallback={<BlockSkeleton className="mt-4 h-80" />}>
        <Rentals searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Rentals({ searchParams }: { searchParams: PageProps<"/admin/kiralamalar">["searchParams"] }) {
  const params = await searchParams;
  await requireRole("ADMIN");
  const raw = Array.isArray(params.durum) ? params.durum[0] : params.durum;
  const tab = TABS.find((t) => t.value === raw) ?? TABS[0];

  const [rentals, cars] = await Promise.all([attempt(serverApi.rentals.list()), attempt(serverApi.cars.list())]);
  const nowParts = istanbulNow();

  return (
    <div className="pt-4">
      <nav aria-label="Duruma göre filtre" className="mb-3 flex flex-wrap gap-1">
        {TABS.map((t) => {
          const active = t === tab;
          return (
            <Link
              key={t.label}
              href={t.value ? `/admin/kiralamalar?durum=${t.value}` : "/admin/kiralamalar"}
              aria-current={active ? "page" : undefined}
              className={`border px-3 py-1.5 text-[0.8125rem] font-semibold ${active ? "border-navy bg-navy text-white" : "border-rule text-navy hover:border-navy"}`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      {!rentals.ok ? (
        <Notice tone="err" title="Kiralamalar yüklenemedi.">{errorMessage(rentals.error, "load")}</Notice>
      ) : (
        <RentalList rentals={rentals.data.filter((r) => tab.match(r, nowParts))} tab={tab} cars={cars.ok ? cars.data : []} now={toLocalDateTime(nowParts)} />
      )}
    </div>
  );
}

function RentalList({
  rentals,
  tab,
  cars,
  now,
}: {
  rentals: RentalResponse[];
  tab: Tab;
  cars: Parameters<typeof RentalTable>[0]["cars"];
  now: string;
}) {
  const sorted = [...rentals].sort((a, b) =>
    tab.oldestFirst ? a.rentalStart.localeCompare(b.rentalStart) : b.rentalStart.localeCompare(a.rentalStart),
  );
  return (
    <>
      <p className="figures pb-2 text-xs text-muted">{rentals.length} KAYIT</p>
      <RentalTable rentals={sorted} cars={cars} now={now} emptyText="Bu durumda kiralama yok." />
    </>
  );
}
