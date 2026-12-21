import type { RiwayatRat } from "@/types/rat";

export default function RatHistory({
  rows,
}: {
  rows?: RiwayatRat[] | null;
}) {
  const items = Array.isArray(rows) ? rows : [];

  return (
    <section aria-labelledby="riwayat-rat">
      <h2 id="riwayat-rat" className="text-base font-bold text-slate-900">
        Pembaruan RAT
      </h2>
      <ol className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-[20px] border border-slate-200/80 bg-white shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]">
        {items.length === 0 ? (
          <li className="p-6 text-sm text-slate-500">Belum ada pembaruan.</li>
        ) : (
          items.map((row) => (
            <li
              key={row.id_riwayat}
              className="grid gap-1 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:grid-cols-[11rem_1fr]"
            >
              <time className="text-xs font-medium text-slate-500">
                {new Date(row.dibuat_pada).toLocaleString("id-ID", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {row.pesan}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {row.pelaku} · {row.jenis}
                </p>
              </div>
            </li>
          ))
        )}
      </ol>
    </section>
  );
}
