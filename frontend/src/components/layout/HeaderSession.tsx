import Link from "next/link";
import { serverApi } from "@/lib/api/server";
import { attempt } from "@/lib/attempt";
import { formatTL } from "@/lib/format";
import { getSessionUser } from "@/lib/session";
import { buttonClass } from "@/components/ui/button";
import { LogoutButton } from "./LogoutButton";

/** Üst çubuktaki oturum alanı. Cookie okuduğu için root layout'ta <Suspense> içinde durur. */
export async function HeaderSession() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <>
        <Link href="/giris" className={buttonClass("quiet", "sm")}>
          Giriş yap
        </Link>
        <Link href="/kayit" className={buttonClass("outline", "sm")}>
          Kayıt ol
        </Link>
      </>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const customer = isAdmin ? null : await attempt(serverApi.customers.get(user.id));
  const balance = customer?.ok ? customer.data.balance : null;

  return (
    <>
      <span className="hidden text-right leading-tight sm:block">
        <span className="doc-label block">{isAdmin ? "Yönetici" : "Müşteri"}</span>
        <span className="text-sm font-semibold text-navy">
          {user.firstName} {user.lastName}
        </span>
      </span>
      {balance !== null ? (
        <Link
          href="/hesabim/bakiye"
          className="border border-rule px-2.5 py-1 leading-tight hover:border-navy"
          aria-label={`Bakiye: ${formatTL(balance)}`}
        >
          <span className="doc-label block">Bakiye</span>
          <span className="figures text-sm font-semibold text-navy">{formatTL(balance)}</span>
        </Link>
      ) : null}
      <Link href={isAdmin ? "/admin" : "/hesabim"} className={buttonClass("primary", "sm")}>
        {isAdmin ? "Yönetim" : "Hesabım"}
      </Link>
      <LogoutButton />
    </>
  );
}

export function HeaderSessionFallback() {
  return <span aria-hidden className="block h-8 w-40" />;
}
