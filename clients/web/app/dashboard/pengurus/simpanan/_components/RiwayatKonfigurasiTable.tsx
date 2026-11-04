import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { RiwayatKonfigurasi } from "@/types/simpanan";

import { formatPeriodePanjang, formatWaktu } from "../../_utils/format";

/**
 * Riwayat effective-dated konfigurasi nominal (T16).
 *
 * Setiap baris menyimpan nilai yang berlaku sejak `berlaku_mulai` sampai bulan
 * sebelum baris berikutnya. Kolom nominal menampilkan "lama → baru" agar
 * pengurus melihat apa yang berubah, bukan hanya nilai akhirnya.
 */

function Nominal({
  lama,
  baru,
}: {
  lama: number | null;
  baru: number;
}) {
  const berubah = lama !== null && lama !== baru;

  if (!berubah) {
    return (
      <span className="tabular-nums text-slate-700">{formatRupiah(baru)}</span>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-baseline gap-1 tabular-nums">
      <s className="text-slate-400">{formatRupiah(lama)}</s>
      <span aria-hidden="true" className="text-slate-400">
        →
      </span>
      <span className="font-medium text-slate-900">{formatRupiah(baru)}</span>
    </span>
  );
}

export default function RiwayatKonfigurasiTable({
  riwayat,
}: {
  riwayat: readonly RiwayatKonfigurasi[];
}) {
  if (riwayat.length === 0) {
    return (
      <p className="px-6 py-8 text-center text-xs text-slate-500">
        Belum ada riwayat. Baris pertama muncul setelah nominal pertama disimpan.
      </p>
    );
  }

  // Server mengirim urut menaik; tampilkan yang terbaru lebih dulu.
  const urut = [...riwayat].sort((a, b) =>
    b.berlaku_mulai.localeCompare(a.berlaku_mulai),
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/70">
            {[
              "Berlaku mulai",
              "Simpanan pokok",
              "Simpanan wajib",
              "Jatuh tempo",
              "Diubah oleh",
              "Waktu perubahan",
            ].map((judul) => (
              <th
                key={judul}
                scope="col"
                className="whitespace-nowrap px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500"
              >
                {judul}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {urut.map((baris, indeks) => {
            // `urut` menurun, jadi baris sebelumnya (nilai lama) ada di indeks + 1.
            const sebelum = urut[indeks + 1] ?? null;
            const terbaru = indeks === 0;

            return (
              <tr
                key={baris.id_konfigurasi}
                className="border-b border-slate-50 last:border-0"
              >
                <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-900">
                  <span className="flex items-center gap-2">
                    {formatPeriodePanjang(baris.berlaku_mulai)}
                    {terbaru && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                        aktif
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-xs">
                  <Nominal
                    lama={sebelum?.nominal_pokok ?? null}
                    baru={baris.nominal_pokok}
                  />
                </td>
                <td className="px-4 py-2.5 text-xs">
                  <Nominal
                    lama={sebelum?.nominal_wajib ?? null}
                    baru={baris.nominal_wajib}
                  />
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-xs tabular-nums text-slate-700">
                  Tanggal {baris.jatuh_tempo_hari}
                </td>
                <td className="max-w-36 truncate px-4 py-2.5 text-xs text-slate-600">
                  {baris.diperbarui_oleh}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-slate-500">
                  {formatWaktu(baris.diperbarui_pada)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
