"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";

import type { JenisSimpanan, TransaksiSimpanan } from "@/types/simpanan";

import { AlertBox } from "../../pengurus/_components/PengurusStates";
import CatatTransaksiPanel from "../../pengurus/simpanan/_components/CatatTransaksiPanel";
import DetailTransaksiDialog from "../../pengurus/simpanan/_components/DetailTransaksiDialog";
import TransaksiTable, {
  FILTER_TRANSAKSI_KOSONG,
  type FilterTransaksiUI,
} from "../../pengurus/simpanan/_components/TransaksiTable";
import { useKonfigurasi } from "../../pengurus/simpanan/_hooks/useKonfigurasi";
import { useTagihan } from "../../pengurus/simpanan/_hooks/useTagihan";
import { useTransaksi } from "../../pengurus/simpanan/_hooks/useTransaksi";

const BATAS_RIWAYAT = 20;

interface SimpananTransaksiWorkspaceProps {
  idKoperasi: number | null;
  permissions?: readonly string[];
  basePath?: string;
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

function parseIdAnggota(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePeriode(raw: string | null): string | null {
  if (!raw) return null;
  return /^\d{4}-\d{2}$/.test(raw) ? raw : null;
}

function parseJenis(raw: string | null): JenisSimpanan | null {
  if (raw === "Wajib" || raw === "Pokok" || raw === "Sukarela") {
    return raw;
  }
  return null;
}

function SimpananTransaksiContent({
  idKoperasi,
  permissions,
  basePath = "/dashboard/pengurus/simpanan",
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: SimpananTransaksiWorkspaceProps) {
  const normBase = basePath.endsWith("/") ? basePath.slice(0, -1) : basePath;
  const canView =
    !Array.isArray(permissions) || permissions.includes("simpanan.view");
  const canRecord =
    !Array.isArray(permissions) || permissions.includes("simpanan.record");
  const canConfig =
    !Array.isArray(permissions) || permissions.includes("simpanan.config");

  const searchParams = useSearchParams();
  const awalIdAnggota = parseIdAnggota(searchParams.get("id_anggota"));
  const awalPeriode = parsePeriode(searchParams.get("periode"));
  const awalJenis = parseJenis(searchParams.get("jenis"));

  const [filter, setFilter] = useState<FilterTransaksiUI>(
    FILTER_TRANSAKSI_KOSONG,
  );
  const [halaman, setHalaman] = useState(1);
  const [detailDialog, setDetailDialog] = useState<{
    idTransaksi: number;
    awal: TransaksiSimpanan | null;
  } | null>(null);
  const pemicuDialogRef = useRef<HTMLElement | null>(null);

  const tagihan = useTagihan(canView ? idKoperasi : null, {
    filter: { limit: 1 },
  });
  const konfig = useKonfigurasi(canView ? idKoperasi : null);
  const tx = useTransaksi(idKoperasi, {
    enabled: canView,
    filter: {
      page: halaman,
      limit: BATAS_RIWAYAT,
      jenis: filter.jenis || undefined,
      id_anggota: filter.anggota?.id_anggota,
      dari: filter.dari || undefined,
      sampai: filter.sampai || undefined,
    },
  });

  if (!canView && !canRecord) {
    return (
      <AlertBox tone="info">
        Anda memerlukan izin <code>simpanan.record</code> atau{" "}
        <code>simpanan.view</code> untuk mengakses halaman transaksi simpanan.
      </AlertBox>
    );
  }

  const bulanBerjalan = canView
    ? (tagihan.ringkasan?.periode_berjalan ?? null)
    : bulanSekarangFallback();

  return (
    <div className="space-y-6">
      {!canRecord && (
        <AlertBox tone="info">
          Mode lihat saja (<code>simpanan.view</code>). Untuk mencatat setoran
          baru diperlukan izin <code>simpanan.record</code>.
        </AlertBox>
      )}

      {!canView && canRecord && (
        <AlertBox tone="info">
          Anda memiliki izin <code>simpanan.record</code> tanpa{" "}
          <code>simpanan.view</code>. Form pencatatan setoran aktif; riwayat
          transaksi dan rincian bukti memerlukan izin{" "}
          <code>simpanan.view</code>.
        </AlertBox>
      )}

      {canRecord && (
        <CatatTransaksiPanel
          idKoperasi={idKoperasi}
          bulanBerjalan={bulanBerjalan}
          konfigurasi={konfig.konfigurasi}
          nominalPeriode={konfig.nominalPeriode}
          awal={{
            idAnggota: awalIdAnggota,
            periode: awalPeriode,
            jenis: awalJenis,
          }}
          catat={tx.catat}
          mencatat={tx.mencatat}
          pengaturanHref={canConfig ? `${normBase}/pengaturan` : null}
          onSukses={() => {
            if (canView) {
              tagihan.reload();
            }
          }}
          onLihatBukti={(idTransaksi) => {
            if (!canView) return;
            pemicuDialogRef.current = null;
            setDetailDialog({ idTransaksi, awal: null });
          }}
        />
      )}

      {canView && (
        <TransaksiTable
          idKoperasi={idKoperasi}
          transaksi={tx.transaksi}
          meta={tx.meta}
          loading={tx.loading}
          error={tx.error}
          filter={filter}
          onUbahFilter={(patch) => {
            setFilter((prev) => ({ ...prev, ...patch }));
            setHalaman(1);
          }}
          halaman={halaman}
          onPindahHalaman={setHalaman}
          onPilih={(item, pemicu) => {
            pemicuDialogRef.current = pemicu;
            setDetailDialog({ idTransaksi: item.id_transaksi, awal: item });
          }}
          onMuatUlang={tx.reload}
        />
      )}

      {canView && detailDialog && (
        <DetailTransaksiDialog
          idTransaksi={detailDialog.idTransaksi}
          awal={detailDialog.awal}
          ambilDetail={tx.ambilDetail}
          anggotaHrefPrefix={anggotaHrefPrefix}
          onTutup={() => {
            setDetailDialog(null);
            queueMicrotask(() => pemicuDialogRef.current?.focus());
          }}
        />
      )}
    </div>
  );
}

/**
 * Workspace tab Transaksi Simpanan (form catat setoran + riwayat transaksi).
 */
export function SimpananTransaksiWorkspace(
  props: SimpananTransaksiWorkspaceProps,
) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-xs">
          Memuat halaman transaksi…
        </div>
      }
    >
      <SimpananTransaksiContent {...props} />
    </Suspense>
  );
}
