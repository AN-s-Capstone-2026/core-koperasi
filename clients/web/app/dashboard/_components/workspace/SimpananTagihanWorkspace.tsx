"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { JenisTagihan, TagihanSimpanan } from "@/types/simpanan";

import { AlertBox } from "../../pengurus/_components/PengurusStates";
import BukuArisanMatrix from "../../pengurus/simpanan/_components/BukuArisanMatrix";
import DetailTagihanDialog from "../../pengurus/simpanan/_components/DetailTagihanDialog";
import RingkasanTagihan from "../../pengurus/simpanan/_components/RingkasanTagihan";
import TagihanTable, {
  FILTER_TAGIHAN_KOSONG,
  type FilterTagihanUI,
} from "../../pengurus/simpanan/_components/TagihanTable";
import { useKonfigurasi } from "../../pengurus/simpanan/_hooks/useKonfigurasi";
import { useTagihan } from "../../pengurus/simpanan/_hooks/useTagihan";

const JEDA_CARI_MS = 300;
const BATAS_DAFTAR = 20;
const BATAS_MATRIKS = 15;

export interface SimpananWorkspaceProps {
  idKoperasi: number | null;
  /** Jika diisi (area tugas anggota), kontrol dan fetch difilter per permission. */
  permissions?: readonly string[];
  /** Base route modul simpanan (default `/dashboard/pengurus/simpanan`). */
  basePath?: string;
  /** Prefix tautan Buku Anggota; `null` menonaktifkan tautan ke Buku Anggota. */
  anggotaHrefPrefix?: string | null;
}

/**
 * Workspace tab Tagihan & Matriks Arisan Simpanan.
 * Dipakai oleh halaman pengurus maupun menu Tugas & Wewenang anggota.
 */
export function SimpananTagihanWorkspace({
  idKoperasi,
  permissions,
  basePath = "/dashboard/pengurus/simpanan",
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: SimpananWorkspaceProps) {
  const normBase = basePath.endsWith("/") ? basePath.slice(0, -1) : basePath;
  const canView =
    !Array.isArray(permissions) || permissions.includes("simpanan.view");
  const canRecord =
    !Array.isArray(permissions) || permissions.includes("simpanan.record");
  const canConfig =
    !Array.isArray(permissions) || permissions.includes("simpanan.config");

  const [filter, setFilter] = useState<FilterTagihanUI>(FILTER_TAGIHAN_KOSONG);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [halaman, setHalaman] = useState(1);

  const [tahunMatriks, setTahunMatriks] = useState<number | null>(null);
  const [jenisMatriks, setJenisMatriks] = useState<JenisTagihan>("Wajib");
  const [halamanMatriks, setHalamanMatriks] = useState(1);

  const [tagihanTerpilih, setTagihanTerpilih] =
    useState<TagihanSimpanan | null>(null);
  const pemicuDialogRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      const bersih = qInput.trim();
      setQ((sebelumnya) => {
        if (sebelumnya !== bersih) {
          setHalaman(1);
        }
        return bersih;
      });
    }, JEDA_CARI_MS);

    return () => clearTimeout(id);
  }, [qInput]);

  const data = useTagihan(canView ? idKoperasi : null, {
    filter: {
      page: halaman,
      limit: BATAS_DAFTAR,
      jenis: filter.jenis || undefined,
      status: filter.status || undefined,
      periode: filter.periode || undefined,
      q: q || undefined,
    },
    matriks: {
      tahun: tahunMatriks ?? undefined,
      jenis: jenisMatriks,
      page: halamanMatriks,
      limit: BATAS_MATRIKS,
    },
  });

  const konfig = useKonfigurasi(canView ? idKoperasi : null);

  if (!canView) {
    return (
      <div className="space-y-4">
        <AlertBox tone="info">
          <p className="font-semibold">
            Izin <code>simpanan.view</code> diperlukan untuk melihat daftar
            tagihan dan matriks simpanan.
          </p>
          <p className="mt-1">
            Anda tetap dapat membuka tab lain sesuai izin yang Anda miliki.
          </p>
        </AlertBox>
        <div className="flex flex-wrap gap-2">
          {canRecord && (
            <Link
              href={`${normBase}/transaksi`}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              Buka Tab Transaksi
            </Link>
          )}
          {canConfig && (
            <Link
              href={`${normBase}/pengaturan`}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Buka Tab Pengaturan
            </Link>
          )}
        </div>
      </div>
    );
  }

  const nominalBelumDiatur =
    konfig.konfigurasi !== null &&
    konfig.konfigurasi.nominal_pokok === 0 &&
    konfig.konfigurasi.nominal_wajib === 0;

  const memuatRingkasan = data.loading || konfig.loading;
  const pengaturanHref = canConfig ? `${normBase}/pengaturan` : null;
  const transaksiBaseHref = `${normBase}/transaksi`;

  return (
    <div className="space-y-6">
      <RingkasanTagihan
        ringkasan={data.ringkasan}
        loading={memuatRingkasan}
        nominalBelumDiatur={nominalBelumDiatur}
        pengaturanHref={pengaturanHref}
      />

      <TagihanTable
        tagihan={data.tagihan}
        meta={data.meta}
        loading={data.loading}
        error={data.error}
        filter={filter}
        qInput={qInput}
        onUbahFilter={(patch) => {
          setFilter((prev) => ({ ...prev, ...patch }));
          setHalaman(1);
        }}
        onUbahCari={setQInput}
        onHapusFilter={() => {
          setFilter(FILTER_TAGIHAN_KOSONG);
          setQInput("");
          setQ("");
          setHalaman(1);
        }}
        halaman={halaman}
        onPindahHalaman={setHalaman}
        onPilih={(item, pemicu) => {
          pemicuDialogRef.current = pemicu;
          setTagihanTerpilih(item);
        }}
        onMuatUlang={data.reload}
        nominalBelumDiatur={nominalBelumDiatur}
        pengaturanHref={pengaturanHref}
        transaksiBaseHref={transaksiBaseHref}
        canRecord={canRecord}
      />

      <BukuArisanMatrix
        matriks={data.matriks}
        meta={data.metaMatriks}
        loading={data.loading}
        error={data.error}
        jenis={jenisMatriks}
        tahun={tahunMatriks}
        halaman={halamanMatriks}
        nominalBelumDiatur={nominalBelumDiatur}
        onUbahJenis={(jenis) => {
          setJenisMatriks(jenis);
          setHalamanMatriks(1);
        }}
        onUbahTahun={(tahun) => {
          setTahunMatriks(tahun);
          setHalamanMatriks(1);
        }}
        onPindahHalaman={setHalamanMatriks}
        onMuatUlang={data.reload}
        pengaturanHref={pengaturanHref}
        anggotaHrefPrefix={anggotaHrefPrefix}
        transaksiBaseHref={transaksiBaseHref}
        canRecord={canRecord}
      />

      {tagihanTerpilih && (
        <DetailTagihanDialog
          tagihan={tagihanTerpilih}
          idKoperasi={idKoperasi}
          anggotaHrefPrefix={anggotaHrefPrefix}
          transaksiBaseHref={transaksiBaseHref}
          canRecord={canRecord}
          onTutup={() => {
            setTagihanTerpilih(null);
            queueMicrotask(() => pemicuDialogRef.current?.focus());
          }}
        />
      )}
    </div>
  );
}
