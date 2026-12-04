"use client";

import Link from "next/link";

export interface SegmentedTabOption<T extends string = string> {
  id: T;
  label: string;
  description?: string;
}

interface SegmentedTabsProps<T extends string> {
  tabs: readonly SegmentedTabOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  /** Kelas grid kolom (default menyesuaikan jumlah tab). */
  columnsClassName?: string;
}

/**
 * Tab bar segmented bergaya lembut (fintech/SaaS) yang reusable di semua workspace.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  ariaLabel = "Navigasi tab",
  columnsClassName,
}: SegmentedTabsProps<T>) {
  const cols =
    columnsClassName ??
    (tabs.length <= 2
      ? "grid-cols-1 sm:grid-cols-2"
      : tabs.length === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : tabs.length === 4
      ? "grid-cols-2 lg:grid-cols-4"
      : "grid-cols-2 md:grid-cols-5");

  return (
    <div className="rounded-[18px] border border-slate-200/70 bg-white p-1.5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.09),0_2px_6px_-2px_rgba(15,23,42,0.03)]">
      <div role="tablist" aria-label={ariaLabel} className={`grid gap-1.5 ${cols}`}>
        {tabs.map((tab) => {
          const selected = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.id)}
              className={`rounded-[13px] px-3.5 py-2.5 text-left transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-1 ${
                selected
                  ? "bg-[#0B1120] text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)]"
                  : "text-slate-600 hover:bg-[#F4F7FF] hover:text-[#0B1120]"
              }`}
            >
              <div className="text-[13px] font-semibold leading-snug">
                {tab.label}
              </div>
              {tab.description && (
                <div
                  className={`mt-0.5 text-[11px] line-clamp-1 ${
                    selected ? "text-white/70" : "text-slate-400"
                  }`}
                >
                  {tab.description}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface NavTabOption {
  id: string;
  label: string;
  href: string;
  active: boolean;
}

/**
 * Tab bar berbasis route (`<Link>`) bergaya pill lembut untuk halaman multi-route.
 */
export function NavTabBar({
  tabs,
  ariaLabel,
}: {
  tabs: readonly NavTabOption[];
  ariaLabel: string;
}) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-[16px] border border-slate-200/70 bg-white p-1.5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.09),0_2px_6px_-2px_rgba(15,23,42,0.03)]">
      <nav aria-label={ariaLabel} className="flex items-center gap-1.5">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`whitespace-nowrap rounded-[11px] px-4 py-2 text-[13px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] ${
              tab.active
                ? "bg-[#0B1120] text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)]"
                : "text-slate-600 hover:bg-[#F4F7FF] hover:text-[#0B1120]"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
