"use client";

import { AlertBox } from "../../pengurus/_components/PengurusStates";
import KonfigurasiSimpananForm from "../../pengurus/simpanan/_components/KonfigurasiSimpananForm";
import OverrideNominalPanel from "../../pengurus/simpanan/_components/OverrideNominalPanel";
import RiwayatKonfigurasiTable from "../../pengurus/simpanan/_components/RiwayatKonfigurasiTable";
import { useKonfigurasi } from "../../pengurus/simpanan/_hooks/useKonfigurasi";
import { useTagihan } from "../../pengurus/simpanan/_hooks/useTagihan";

interface SimpananPengaturanWorkspaceProps {
  idKoperasi: number | null;
  permissions?: readonly string[];
  anggotaHrefPrefix?: string | null;
}

const bulanSekarangFallback = (): string => {
  try {
    const bagian = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(new Date());
    const y = bagian.find((p) => p.type === "year")?.value ?? "2026";
    const m = bagian.find((p) => p.type === "month")?.value ?? "01";
    return `${y}-${m}`;
  } catch {
    return new Date().toISOString().slice(0, 7);
  }
};

/**
 * Workspace tab Pengaturan Simpanan (konfigurasi nominal, riwayat, override).
 * Mendukung mode baca saja (`simpanan.view`) dan ubah penuh (`simpanan.config`).
 */
export function SimpananPengaturanWorkspace({
  idKoperasi,
  permissions,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: SimpananPengaturanWorkspaceProps) {
  const canView =
    !Array.isArray(permissions) || permissions.includes("simpanan.view");
  const canConfig =
    !Array.isArray(permissions) || permissions.includes("simpanan.config");

  const tagihan = useTagihan(canView ? idKoperasi : null, {
    filter: { limit: 1 },
  });
  const konfig = useKonfigurasi(canView ? idKoperasi : null);

  if (!canView) {
    return (
      <AlertBox tone="info">
        <p className="font-semibold">
          Izin <code>simpanan.view</code> diperlukan untuk memuat pengaturan
          nominal saat ini.
        </p>
        <p className="mt-1">
          Pastikan jabatan atau delegasi Anda menyertakan{" "}
          <code>simpanan.view</code>
          {canConfig ? " di samping simpanan.config" : ""}.
        </p>
      </AlertBox>
    );
  }

  const memuatAwal =
    (konfig.loading && konfig.konfigurasi === null) ||
    (tagihan.loading && tagihan.ringkasan === null);

  if (memuatAwal) {
    return (
      <div className="space-y-6" role="status" aria-live="polite">
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-6 shadow-xs" />
        <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-6 shadow-xs" />
        <span className="sr-only">Memuat pengaturan simpanan…</span>
      </div>
    );
  }

  if (konfig.error && konfig.konfigurasi === null) {
    return (
      <AlertBox tone="error">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{konfig.error}</span>
          <button
            type="button"
            onClick={() => {
              konfig.reload();
              tagihan.reload();
            }}
            className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 transition hover:bg-red-100"
          >
            Coba lagi
          </button>
        </div>
      </AlertBox>
    );
  }

  const bulanBerjalan =
    tagihan.ringkasan?.periode_berjalan ?? bulanSekarangFallback();

  return (
    <div className="space-y-6">
      <KonfigurasiSimpananForm
        konfigurasi={konfig.konfigurasi}
        bulanBerjalan={bulanBerjalan}
        menyimpan={konfig.menyimpan}
        pratinjau={konfig.pratinjau}
        simpan={konfig.simpan}
        canConfig={canConfig}
        anggotaHrefPrefix={anggotaHrefPrefix}
        onSukses={() => {
          tagihan.reload();
        }}
      />

      <RiwayatKonfigurasiTable riwayat={konfig.konfigurasi?.riwayat ?? []} />

      <OverrideNominalPanel
        konfigurasi={konfig.konfigurasi}
        nominalPeriode={konfig.nominalPeriode}
        meta={konfig.metaNominalPeriode}
        bulanBerjalan={bulanBerjalan}
        menyimpan={konfig.menyimpanNominal}
        simpanNominal={konfig.simpanNominal}
        canConfig={canConfig}
        anggotaHrefPrefix={anggotaHrefPrefix}
      />

      {konfig.error && <AlertBox tone="error">{konfig.error}</AlertBox>}
    </div>
  );
}
