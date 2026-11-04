import type { DampakKonfigurasi } from "@/types/simpanan";

import { formatPeriodePanjang } from "../../_utils/format";

/**
 * Ringkasan angka dampak konfigurasi (S13).
 *
 * Angka ini juga sama dengan `dampak` pada respons S2 untuk body yang identik,
 * jadi komponen yang sama dipakai di pratinjau, dialog konfirmasi, dan pesan
 * sukses.
 */
export default function DampakKonfigurasiRingkas({
  dampak,
}: {
  dampak: DampakKonfigurasi;
}) {
  const selesai =
    dampak.periode_selesai === null
      ? "seterusnya"
      : formatPeriodePanjang(dampak.periode_selesai);

  const butir = [
    { label: "Tagihan dibuat", nilai: dampak.tagihan_dibuat, nada: "text-sky-700" },
    {
      label: "Dihitung ulang",
      nilai: dampak.tagihan_dihitung_ulang,
      nada: "text-amber-700",
    },
    { label: "Tetap", nilai: dampak.tagihan_tetap, nada: "text-slate-600" },
    {
      label: "Anggota terdampak",
      nilai: dampak.anggota_terdampak,
      nada: "text-slate-900",
    },
  ];

  return (
    <div>
      <p className="text-[11px] text-slate-500">
        Berlaku{" "}
        <span className="font-medium text-slate-900">
          {formatPeriodePanjang(dampak.periode_berlaku)}
        </span>{" "}
        sampai {selesai}.
      </p>

      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {butir.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2"
          >
            <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {item.label}
            </dt>
            <dd
              className={`mt-0.5 text-base font-semibold tabular-nums ${item.nada}`}
            >
              {item.nilai}
            </dd>
          </div>
        ))}
      </dl>

      {dampak.konflik_terbayar > 0 && (
        <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
          {dampak.konflik_terbayar} tagihan sudah dibayar melebihi nominal baru.
          Penyimpanan akan ditolak sampai nominal dinaikkan.
        </p>
      )}

      {dampak.konflik_terbayar === 0 && !dampak.dapat_disimpan && (
        <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
          Pratinjau menandai perubahan ini belum dapat disimpan. Periksa kembali
          nominal dan periode berlakunya.
        </p>
      )}
    </div>
  );
}
