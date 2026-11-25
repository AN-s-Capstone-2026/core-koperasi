import RatStatusBadge from "./RatStatusBadge";
import { tautanHttpAman } from "@/lib/rat-helpers.mjs";
import type { Rat } from "@/types/rat";

const tanggal = (nilai: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(`${nilai}T00:00:00+07:00`));
const tanggalWaktu = (nilai: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(nilai));

export default function RatDetailCard({ rat }: { rat: Rat }) {
  const tautan = tautanHttpAman(rat.tautan);
  return (
    <section aria-labelledby="detail-rat" className="border border-slate-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tahun buku {rat.tahun_buku}</p>
          <h2 id="detail-rat" className="mt-1 text-xl font-semibold text-slate-950">Rapat Anggota Tahunan</h2>
        </div>
        <RatStatusBadge status={rat.status} />
      </div>
      <dl className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        <Detail label="Tanggal" value={tanggal(rat.tanggal)} />
        <Detail label="Waktu" value={`${rat.waktu_mulai} WIB`} />
        <Detail label="Mode" value={rat.mode} />
        <Detail label="Batas unggah" value={tanggalWaktu(rat.batas_upload_dokumen)} />
      </dl>
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4 text-sm">
          {rat.lokasi && <div><p className="text-xs font-medium text-slate-500">Lokasi</p><p className="mt-1 font-medium text-slate-900">{rat.lokasi}</p></div>}
          {tautan && <div><p className="text-xs font-medium text-slate-500">Tautan rapat</p><a className="mt-1 block break-all font-medium text-blue-700 underline" href={tautan} target="_blank" rel="noreferrer">{tautan}</a></div>}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Agenda rapat</h3>
          <ol className="mt-3 space-y-2">
            {rat.agenda.map((item, index) => <li key={`${index}-${item}`} className="flex gap-3 text-sm text-slate-700"><span className="font-semibold text-slate-600">{String(index + 1).padStart(2, "0")}</span><span>{item}</span></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="bg-white p-4"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">{label}</dt><dd className="mt-1 text-sm font-medium text-slate-900">{value}</dd></div>;
}
