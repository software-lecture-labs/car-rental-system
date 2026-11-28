"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DayPicker, type ChevronProps } from "@daypicker/react";
import { tr } from "@daypicker/react/locale";
import { inputClass } from "./Field";

export function parseDateValue(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

export function toDateValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const display = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });

function Chevron({ orientation, className }: ChevronProps) {
  return (
    <svg viewBox="0 0 10 16" width="10" height="16" aria-hidden className={className}>
      <path d={orientation === "left" ? "M8 1 2 8l6 7" : "M2 1l6 7-6 7"} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

const navButton =
  "inline-flex h-9 w-9 items-center justify-center rounded-sm text-navy hover:bg-card aria-disabled:cursor-not-allowed aria-disabled:opacity-30 aria-disabled:hover:bg-transparent";

const dayButton = "figures inline-flex h-9 w-9 items-center justify-center rounded-sm text-sm text-navy hover:bg-card";

export function DatePicker({
  id,
  value,
  min,
  error,
  onChange,
}: {
  id: string;
  value: string;
  min: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const valueId = useId();
  const selected = parseDateValue(value);
  const minDate = parseDateValue(min);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        if (open && !containerRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        id={id}
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-labelledby={`${id}-label ${valueId}`}
        aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => setOpen((current) => !current)}
        className={`${inputClass} flex cursor-pointer items-center justify-between gap-2 text-left ${error ? "border-err bg-err-bg/40" : ""}`}
      >
        <span id={valueId} className="figures truncate">
          {selected ? display.format(selected) : "Tarih seç"}
        </span>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-navy">
          <rect x="1.5" y="3" width="13" height="11.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M1.5 6.5h13M5 1v4M11 1v4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>

      {open ? (
        <div
          id={dialogId}
          role="dialog"
          aria-label="Tarih seç"
          className="absolute top-full left-0 z-30 mt-1 border border-navy bg-paper p-3 shadow-[0_8px_24px_rgb(10_37_64/0.18)]"
        >
          <DayPicker
            mode="single"
            selected={selected}
            onSelect={(date) => {
              if (date) {
                onChange(toDateValue(date));
                setOpen(false);
                triggerRef.current?.focus();
              }
            }}
            defaultMonth={selected ?? minDate}
            startMonth={minDate}
            disabled={minDate ? { before: minDate } : undefined}
            locale={tr}
            weekStartsOn={1}
            autoFocus
            components={{ Chevron }}
            classNames={{
              root: "relative",
              months: "flex flex-col",
              month: "flex flex-col gap-2",
              month_caption: "flex h-9 items-center pl-1 pr-20",
              caption_label: "font-display text-base font-bold text-navy",
              nav: "absolute top-0 right-0 flex items-center gap-1",
              button_previous: navButton,
              button_next: navButton,
              chevron: "",
              month_grid: "border-collapse",
              weekday: "doc-label h-8 w-9 p-0.5 text-center",
              day: "p-0.5 text-center",
              day_button: dayButton,
              today: "[&>button]:font-bold [&>button]:ring-1 [&>button]:ring-navy",
              selected: "[&>button]:bg-navy [&>button]:text-white [&>button]:ring-0 [&>button]:hover:bg-navy-soft",
              disabled: "[&>button]:cursor-not-allowed [&>button]:text-rule-strong [&>button]:opacity-50 [&>button]:hover:bg-transparent",
              outside: "invisible",
              hidden: "invisible",
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
