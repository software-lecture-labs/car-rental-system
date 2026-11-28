"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Field, TextInput } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { buttonClass } from "@/components/ui/button";
import { clientApi } from "@/lib/api/client";
import { formatTL } from "@/lib/format";
import { errorMessage } from "@/lib/messages";
import { parseMoney, validateMoney } from "@/lib/validation";

const QUICK = [500, 1000, 2500, 5000];
const MAX_LOAD = 1_000_000;

export function CustomerBalanceForm({ customerId, customerName }: { customerId: string; customerName: string }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateMoney(amount, "Tutar", { max: MAX_LOAD });
    setError(problem);
    setResult(null);
    if (problem) return;
    const parsed = parseMoney(amount)!;

    startTransition(async () => {
      try {
        await clientApi.customers.loadBalance(customerId, parsed.text);
        setResult({ tone: "ok", text: `${customerName} hesabına ${formatTL(parsed.value)} eklendi.` });
        setAmount("");
        router.refresh();
      } catch (e) {
        setResult({ tone: "err", text: errorMessage(e, "balance") });
      }
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className="max-w-xl space-y-4">
      {result ? <Notice tone={result.tone} title={result.text} /> : null}
      <Field id="yukle-tutar" label="Yüklenecek tutar (TL)" error={error} hint="Kuruşlu tutar için virgül kullan: 1250,50">
        <TextInput
          id="yukle-tutar"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          className="figures max-w-60"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={error}
          hint
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {QUICK.map((value) => (
          <button key={value} type="button" className={buttonClass("outline", "sm", "figures")} onClick={() => setAmount(String(value))}>
            {formatTL(value)}
          </button>
        ))}
      </div>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>
        {pending ? "Yükleniyor…" : "Bakiyeye ekle"}
      </button>
    </form>
  );
}
