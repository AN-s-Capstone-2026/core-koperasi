import type { RingkasanShu as Ringkasan } from "@/types/shu";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function RingkasanShu({ data }: { data: Ringkasan }) {
  const metrics = [
    ["Pendapatan", data.total_pendapatan],
    ["HPP", data.total_hpp],
    ["Beban", data.total_beban],
    ["Penghasilan bersih", data.penghasilan_bersih],
  ] as const;

  return (
    <section aria-labelledby="ringkasan-shu" className="space-y-3.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="ringkasan-shu"
            className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]"
          >
            Ringkasan penghasilan Toko
          </h2>
          <p className="text-xs text-slate-500">
            Informasi dasar, bukan hasil pembagian SHU.
          </p>
        </div>
        <p className="text-xs text-slate-400">
          Versi {data.versi_perhitungan} · dihitung{" "}
          {new Date(data.dihitung_pada).toLocaleString("id-ID")}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div
            key={label}
            className="rounded-[18px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.09)]"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              {label}
            </p>
            <p
              className={`mt-2 font-mono text-lg font-bold ${
                value < 0 ? "text-rose-700" : "text-[#0B1120]"
              }`}
            >
              {rupiah.format(value)}
            </p>
            {value < 0 && (
              <p className="mt-1 text-[11px] font-medium text-rose-600">
                Nilai negatif
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
