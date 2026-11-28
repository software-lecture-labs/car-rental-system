"use client";

import { useId, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";

export function MobileFilters({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={buttonClass("outline", "md", "w-full justify-between! lg:hidden")}
      >
        <span>
          Filtrele ve sırala
          {active > 0 ? <span className="figures"> ({active})</span> : null}
        </span>
        <span aria-hidden className="figures text-lg leading-none">
          {open ? "−" : "+"}
        </span>
      </button>
      <div id={panelId} className={`${open ? "mt-4 block" : "hidden"} lg:mt-0 lg:block`}>
        {children}
      </div>
    </div>
  );
}
