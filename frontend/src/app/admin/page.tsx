import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RentalTable } from "@/components/admin/RentalTable";
import { SectionHead } from "@/components/layout/SectionHead";
import { BlockSkeleton } from "@/components/ui/Skeleton";
import { Notice } from "@/components/ui/Notice";
import { serverApi } from "@/lib/api/server";
import type { CarResponse, RentalResponse } from "@/lib/api/types";
import { attempt } from "@/lib/attempt";
import { formatDateNumeric, istanbulNow, toLocalDateTime } from "@/lib/datetime";
import { errorMessage } from "@/lib/messages";
import { isReturnDueToday, rentalPhase } from "@/lib/rentals";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Bugün" };

export default function AdminTodayPage() {
  return (
    <>
      <SectionHead
        code="DEFTER 01"
        title="Bugün"
        lead="Bugün teslim edilecek, iadesi gelen ve iadesi geciken kiralamalar. Teslim ve iade işlemleri buradan da yapılır."
      />
      <Suspense fallback={<BlockSkeleton className="mt-4 h-96" />}>
        <Today />
      </Suspense>
    </>
  );
}

async function Today() {
  await requireRole("ADMIN");
  const [rentals, cars] = await Promise.all([attempt(serverApi.rentals.list()), attempt(serverApi.cars.list())]);
  if (!rentals.ok) {
    return (
      <Notice tone="err" title="Kiralamalar yüklenemedi." className="mt-4">
        {errorMessage(rentals.error, "load")}
      </Notice>
    );
  }

  const nowParts = istanbulNow();
  const now = toLocalDateTime(nowParts);
  const carList = cars.ok ? cars.data : [];
  const list = rentals.data;
  const byStart = (a: RentalResponse, b: RentalResponse) => a.rentalStart.localeCompare(b.rentalStart);
  const byEnd = (a: RentalResponse, b: RentalResponse) => a.rentalEnd.localeCompare(b.rentalEnd);
  const inPhase = (phase: ReturnType<typeof rentalPhase>) => list.filter((r) => rentalPhase(r, nowParts) === phase);

  const pickups = inPhase("pickup-due").sort(byStart);
  const overdue = inPhase("overdue").sort(byEnd);
  const returns = list.filter((r) => isReturnDueToday(r, nowParts)).sort(byEnd);
  const active = inPhase("active").length;
  const upcoming = inPhase("upcoming").length;
  const available = carList.filter((c) => c.status === "AVAILABLE").length;

  const stats: { label: string; value: string; href: string; alert?: boolean }[] = [
    { label: "Teslim bekleyen", value: String(pickups.length), href: "/admin/kiralamalar?durum=teslim" },
    { label: "Bugün iade", value: String(returns.length), href: "/admin/kiralamalar?durum=kirada" },
    { label: "Geciken", value: String(overdue.length), href: "/admin/kiralamalar?durum=geciken", alert: overdue.length > 0 },
    { label: "Kirada", value: String(active + overdue.length), href: "/admin/kiralamalar?durum=kirada" },
    { label: "Yaklaşan", value: String(upcoming), href: "/admin/kiralamalar?durum=yaklasan" },
    { label: "Müsait araç", value: `${available}/${carList.length}`, href: "/admin/araclar" },
  ];

  return (
    <div className="space-y-10 pt-4">
      <p className="figures text-xs text-muted">{formatDateNumeric(nowParts)} · İSTANBUL SAATİ</p>
      <ul className="grid grid-cols-2 border-t border-l border-rule sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <li key={s.label} className="border-r border-b border-rule">
            <Link href={s.href} className="block px-3 py-3 hover:bg-card">
              <span className="doc-label block">{s.label}</span>
              <span className={`figures mt-1 block text-2xl font-semibold ${s.alert ? "text-err" : "text-navy"}`}>{s.value}</span>
            </Link>
          </li>
        ))}
      </ul>

      <TodaySection
        id="geciken"
        title="İadesi gecikenler"
        empty="İadesi geciken kiralama yok."
        rentals={overdue}
        cars={carList}
        now={now}
      />
      <TodaySection
        id="teslim"
        title="Bugün teslim edilecekler"
        empty="Bugün teslim bekleyen rezervasyon yok."
        rentals={pickups}
        cars={carList}
        now={now}
      />
      <TodaySection
        id="iade"
        title="Bugün iade edilecekler"
        empty="Bugün iadesi gelecek araç yok."
        rentals={returns}
        cars={carList}
        now={now}
      />

      <Link href="/admin/kiralamalar" className="inline-block text-sm font-semibold text-navy underline underline-offset-4">
        Bütün kiralamalar →
      </Link>
    </div>
  );
}

function TodaySection({
  id,
  title,
  empty,
  rentals,
  cars,
  now,
}: {
  id: string;
  title: string;
  empty: string;
  rentals: RentalResponse[];
  cars: CarResponse[];
  now: string;
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="doc-label mb-2 text-navy!">
        {title} · <span className="figures">{rentals.length}</span>
      </h2>
      <RentalTable rentals={rentals} cars={cars} now={now} emptyText={empty} />
    </section>
  );
}
