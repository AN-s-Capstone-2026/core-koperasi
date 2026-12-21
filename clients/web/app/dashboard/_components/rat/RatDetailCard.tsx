import RatStatusBadge from "./RatStatusBadge";
import { tautanHttpAman } from "@/lib/rat-helpers.mjs";
import type { Rat } from "@/types/rat";

const tanggal = (nilai: string) =>
  new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(
    new Date(`${nilai}T00:00:00+07:00`),
  );
const tanggalWaktu = (nilai: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(nilai));

export default function RatDetailCard({ rat }: { rat: Rat }) {
  const tautan = tautanHttpAman(rat.tautan);
  return (
    <section
      aria-labelledby="detail-rat"
      className="rounded-[20px] border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Tahun buku {rat.tahun_buku}
          </p>
          <h2
            id="detail-rat"
            className="mt-1 text-xl font-bold tracking-tight text-slate-900"
          >
            Rapat Anggota Tahunan
          </h2>
        </div>
        <RatStatusBadge status={rat.status} />
      </div>

      <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Detail label="Tanggal" value={tanggal(rat.tanggal)} />
        <Detail label="Waktu" value={`${rat.waktu_mulai} WIB`} />
        <Detail label="Mode" value={rat.mode} />
        <Detail
          label="Batas unggah"
          value={tanggalWaktu(rat.batas_upload_dokumen)}
        />
      </dl>

      <div className="mt-6 grid gap-6 border-t border-slate-100 pt-5 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4 text-sm">
          {rat.lokasi && (
            <div className="rounded-[14px] border border-slate-200/70 bg-[#F4F7FF]/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Lokasi
              </p>
              <p className="mt-1 font-semibold text-slate-900">{rat.lokasi}</p>
            </div>
          )}
          {tautan && (
            <div className="rounded-[14px] border border-slate-200/70 bg-[#F4F7FF]/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Tautan rapat
              </p>
              <a
                className="mt-1 block break-all font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-800"
                href={tautan}
                target="_blank"
                rel="noreferrer"
              >
                {tautan}
              </a>
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-900">Agenda rapat</h3>
          <ol className="mt-3 space-y-2">
            {(rat.agenda ?? []).map((item, index) => (
              <li
                key={`${index}-${item}`}
                className="flex items-start gap-3 rounded-[12px] border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-700"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B1120] text-[11px] font-bold text-white">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="pt-0.5">{item}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[14px] border border-slate-200/70 bg-[#F4F7FF]/60 p-4">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-1.5 text-sm font-bold text-slate-900">{value}</dd>
    </div>
  );
}
