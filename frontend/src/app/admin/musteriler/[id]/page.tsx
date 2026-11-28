import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CustomerBalanceForm } from "@/components/admin/CustomerBalanceForm";
import { RentalTable } from "@/components/admin/RentalTable";
import { DocFields } from "@/components/doc/DocFields";
import { SectionHead } from "@/components/layout/SectionHead";
import { BlockSkeleton } from "@/components/ui/Skeleton";
import { Notice } from "@/components/ui/Notice";
import { buttonClass } from "@/components/ui/button";
import { serverApi } from "@/lib/api/server";
import { isApiError } from "@/lib/api/errors";
import { attempt } from "@/lib/attempt";
import { istanbulNow, toLocalDateTime } from "@/lib/datetime";
import { formatTL } from "@/lib/format";
import { errorMessage } from "@/lib/messages";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Müşteri" };

export default function AdminCustomerPage({ params }: PageProps<"/admin/musteriler/[id]">) {
  return (
    <Suspense fallback={<BlockSkeleton className="h-[36rem]" />}>
      <Customer params={params} />
    </Suspense>
  );
}

async function Customer({ params }: { params: PageProps<"/admin/musteriler/[id]">["params"] }) {
  const { id } = await params;
  await requireRole("ADMIN");
  const [customer, rentals, cars] = await Promise.all([
    attempt(serverApi.customers.get(id)),
    attempt(serverApi.rentals.byCustomer(id)),
    attempt(serverApi.cars.list()),
  ]);
  if (!customer.ok) {
    if (isApiError(customer.error) && [400, 404].includes(customer.error.status)) notFound();
    return <Notice tone="err" title="Müşteri yüklenemedi.">{errorMessage(customer.error, "load")}</Notice>;
  }
  const c = customer.data;
  const name = `${c.firstName} ${c.lastName}`;

  return (
    <div className="space-y-10">
      <SectionHead
        code="DEFTER 04 · MÜŞTERİ DOSYASI"
        title={name}
        aside={
          <Link href="/admin/musteriler" className={buttonClass("quiet", "sm")}>
            ← Müşteriler
          </Link>
        }
      />

      <section aria-labelledby="musteri-bilgi" className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 id="musteri-bilgi" className="doc-label mb-3 text-navy!">
            Bilgiler
          </h2>
          <DocFields
            fields={[
              { label: "E-posta", value: c.email, mono: true, wide: true },
              { label: "Ehliyet yılı", value: String(c.licenseYear), mono: true },
              { label: "Bakiye", value: formatTL(c.balance), mono: true },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <h2 className="doc-label mb-3 text-navy!">Bakiye yükle</h2>
          <CustomerBalanceForm customerId={c.id} customerName={name} />
        </div>
      </section>

      <section aria-labelledby="musteri-kiralama">
        <h2 id="musteri-kiralama" className="doc-label mb-3 text-navy!">
          Kiralamaları
        </h2>
        {!rentals.ok ? (
          <Notice tone="err" title="Kiralamalar yüklenemedi.">{errorMessage(rentals.error, "load")}</Notice>
        ) : rentals.data.length === 0 ? (
          <p className="border-t border-navy py-4 text-sm text-muted">Bu müşterinin kiralaması yok.</p>
        ) : (
          <RentalTable
            rentals={[...rentals.data].sort((a, b) => b.rentalStart.localeCompare(a.rentalStart))}
            cars={cars.ok ? cars.data : []}
            now={toLocalDateTime(istanbulNow())}
            showCustomer={false}
          />
        )}
      </section>
    </div>
  );
}
