"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { JenisTagihan, TagihanSimpanan } from "@/types/simpanan";

import { usePengurusSession } from "../_hooks/usePengurusSession";
import BukuArisanMatrix from "./_components/BukuArisanMatrix";
import DetailTagihanDialog from "./_components/DetailTagihanDialog";
import GenerateTagihanDialog from "./_components/GenerateTagihanDialog";
import RingkasanTagihan from "./_components/RingkasanTagihan";
import SimpananPageShell from "./_components/SimpananPageShell";
import TagihanTable, {
  FILTER_TAGIHAN_KOSONG,
  type FilterTagihanUI,
} from "./_components/TagihanTable";
import { useKonfigurasi } from "./_hooks/useKonfigurasi";
import { useTagihan } from "./_hooks/useTagihan";

/**
 * Bagian Tagihan — halaman default Simpanan & Tagihan.
 *
 * Filter, pencarian, dan halaman disimpan dalam **satu** state (`kueri`) agar
 * perubahan filter selalu mereset halaman ke 1 dalam render yang sama. Kalau
 * keduanya dipisah, memilih filter dari halaman 3 sempat mengirim permintaan
 * untuk halaman 3 dengan filter baru sebelum permintaan halaman 1 menyusul.
 *
 * S6 (kartu ringkasan) dipanggil **tanpa** parameter `periode`: server memakai
 * bulan berjalan menurut `Asia/Jakarta`, sehingga HTML statis tidak pernah
 * menampilkan nama bulan yang basi.
 */

const LIMIT = 20;
const JEDA_CARI_MS = 300;

interface Kueri {
  filter: FilterTagihanUI;
  /** Pencarian yang sudah melewati debounce. */
  q: string;
  page: number;
}

const KUERI_AWAL: Kueri = {
  filter: FILTER_TAGIHAN_KOSONG,
  q: "",
  page: 1,
};

/** Dua cara membaca data yang sama: daftar bertumpuk atau matriks setahun. */
type Tampilan = "daftar" | "matriks";

interface KueriMatriks {
  jenis: JenisTagihan;
  /** `null` = ikuti tahun berjalan dari server. */
  tahun: number | null;
  page: number;
}

const KUERI_MATRIKS_AWAL: KueriMatriks = {
  jenis: "Wajib",
  tahun: null,
  page: 1,
};

export default function TagihanSimpananPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const dapatGenerate = session.user?.permissions?.includes("simpanan.config") ?? false;

  const [kueri, setKueri] = useState<Kueri>(KUERI_AWAL);
  const [tampilan, setTampilan] = useState<Tampilan>("daftar");
  /**
   * Kueri matriks sengaja terpisah dari kueri daftar: filter tabel (jenis,
   * status, periode, pencarian, halaman) tidak boleh mengubah matriks, dan
   * sebaliknya. Halaman matriks juga per-anggota, bukan per-tagihan.
   */
  const [kueriMatriks, setKueriMatriks] =
    useState<KueriMatriks>(KUERI_MATRIKS_AWAL);
  /** Nilai mentah kotak pencarian; `kueri.q` baru ikut setelah jeda. */
  const [qInput, setQInput] = useState("");
  const [dipilih, setDipilih] = useState<TagihanSimpanan | null>(null);
  const [dialogGenerate, setDialogGenerate] = useState(false);
  /** Elemen yang membuka dialog; fokus dikembalikan ke sini saat ditutup. */
  const pemicuRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      const q = qInput.trim();
      setKueri((k) => (k.q === q ? k : { ...k, q, page: 1 }));
    }, JEDA_CARI_MS);

    return () => clearTimeout(id);
  }, [qInput]);

  const {
    tagihan,
    meta,
    ringkasan,
    matriks,
    metaMatriks,
    loading: memuatTagihan,
    error,
    reload,
  } = useTagihan(idKoperasi, {
    filter: {
      jenis: kueri.filter.jenis || undefined,
      status: kueri.filter.status || undefined,
      periode: kueri.filter.periode || undefined,
      q: kueri.q || undefined,
      page: kueri.page,
      limit: LIMIT,
    },
    /*
      Matriks hanya diminta saat tampilannya dibuka. Saat mode daftar, S7
      tidak dipanggil sama sekali sehingga berpindah filter tidak memicu
      permintaan matriks yang tidak terpakai.
    */
    matriks:
      tampilan === "matriks"
        ? {
            tahun: kueriMatriks.tahun ?? undefined,
            jenis: kueriMatriks.jenis,
            page: kueriMatriks.page,
            limit: LIMIT,
          }
        : undefined,
  });

  const { konfigurasi, loading: memuatKonfigurasi } =
    useKonfigurasi(idKoperasi);

  const nominalBelumDiatur =
    konfigurasi !== null &&
    konfigurasi.nominal_pokok === 0 &&
    konfigurasi.nominal_wajib === 0;

  const ubahFilter = useCallback((patch: Partial<FilterTagihanUI>) => {
    setKueri((k) => ({
      ...k,
      filter: { ...k.filter, ...patch },
      page: 1,
    }));
  }, []);

  const hapusFilter = useCallback(() => {
    setQInput("");
    setKueri((k) => ({ ...k, filter: FILTER_TAGIHAN_KOSONG, q: "", page: 1 }));
  }, []);

  const pindahHalaman = useCallback((tujuan: number) => {
    setKueri((k) => (tujuan === k.page ? k : { ...k, page: tujuan }));
  }, []);

  const ubahJenisMatriks = useCallback((jenis: JenisTagihan) => {
    // Tahun dipertahankan: pengurus biasanya membandingkan jenis yang sama
    // pada tahun yang sedang dilihat, bukan kembali ke tahun berjalan.
    setKueriMatriks((k) => ({ ...k, jenis, page: 1 }));
  }, []);

  const ubahTahunMatriks = useCallback((tahun: number) => {
    setKueriMatriks((k) => ({ ...k, tahun, page: 1 }));
  }, []);

  const pindahHalamanMatriks = useCallback((tujuan: number) => {
    setKueriMatriks((k) => (tujuan === k.page ? k : { ...k, page: tujuan }));
  }, []);

  const bukaDetail = useCallback(
    (tagihan: TagihanSimpanan, pemicu: HTMLElement | null) => {
      pemicuRef.current = pemicu;
      setDipilih(tagihan);
    },
    [],
  );

  const tutupDetail = useCallback(() => {
    setDipilih(null);
    // Dikembalikan ke elemen pemicu pada klik/tombol berikutnya, sehingga
    // pengguna keyboard tidak terlempar ke awal halaman.
    pemicuRef.current?.focus();
    pemicuRef.current = null;
  }, []);

  const badgeTunggakan =
    ringkasan && ringkasan.jumlah_anggota_menunggak > 0
      ? `${ringkasan.jumlah_anggota_menunggak} anggota menunggak`
      : undefined;

  /**
   * Kartu hanya menampilkan skeleton saat belum ada angka sama sekali. Saat
   * filter berubah, angka lama tetap tampil (ringkasan tidak bergantung pada
   * filter) agar tata letak tidak melompat pada setiap ketikan.
   */
  const memuatRingkasan =
    (memuatTagihan || memuatKonfigurasi) && ringkasan === null;

  return (
    <>
      <SimpananPageShell
        session={session}
        title="Simpanan & Tagihan"
        deskripsi="Tagihan bulanan dan buku arisan anggota"
        topbarBadge={badgeTunggakan}
      >
        <div className="space-y-4">
          <RingkasanTagihan
            ringkasan={ringkasan}
            loading={memuatRingkasan}
            nominalBelumDiatur={nominalBelumDiatur}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Tampilan data tagihan"
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
            >
              {(
                [
                  { id: "daftar", label: "Daftar" },
                  { id: "matriks", label: "Matriks" },
                ] as { id: Tampilan; label: string }[]
              ).map((opsi) => (
                <button
                  key={opsi.id}
                  type="button"
                  aria-pressed={tampilan === opsi.id}
                  onClick={() => setTampilan(opsi.id)}
                  className={`rounded-md px-3 py-1 text-[11px] font-medium transition ${
                    tampilan === opsi.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opsi.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[11px] text-slate-500">
                {tampilan === "daftar"
                  ? "Satu baris per tagihan, bisa difilter dan dicari."
                  : "Satu sel = satu anggota pada satu bulan."}
              </p>
              {dapatGenerate && <button
                type="button"
                disabled={!idKoperasi || !ringkasan?.periode_berjalan || nominalBelumDiatur}
                onClick={() => setDialogGenerate(true)}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                Generate Tagihan
              </button>}
            </div>
          </div>

          {tampilan === "daftar" ? (
            <TagihanTable
              tagihan={tagihan}
              meta={meta}
              loading={memuatTagihan}
              error={error}
              filter={kueri.filter}
              qInput={qInput}
              onUbahFilter={ubahFilter}
              onUbahCari={setQInput}
              onHapusFilter={hapusFilter}
              halaman={kueri.page}
              onPindahHalaman={pindahHalaman}
              onPilih={bukaDetail}
              onMuatUlang={reload}
              nominalBelumDiatur={nominalBelumDiatur}
            />
          ) : (
            <BukuArisanMatrix
              matriks={matriks}
              meta={metaMatriks}
              loading={memuatTagihan}
              error={error}
              jenis={kueriMatriks.jenis}
              tahun={kueriMatriks.tahun}
              halaman={kueriMatriks.page}
              nominalBelumDiatur={nominalBelumDiatur}
              onUbahJenis={ubahJenisMatriks}
              onUbahTahun={ubahTahunMatriks}
              onPindahHalaman={pindahHalamanMatriks}
              onMuatUlang={reload}
            />
          )}
        </div>
      </SimpananPageShell>

      {/*
        Dialog sengaja di luar `SimpananPageShell`: shell memberi `space-y-6`
        pada anak-anaknya, dan margin itu akan menyusutkan overlay `fixed`
        sehingga muncul celah tipis di tepi layar.

        Dipasang hanya saat dibuka agar S8 selalu dimuat ulang setiap kali
        dialog dibuka — tidak ada riwayat basi dari pembukaan sebelumnya.
      */}
      {dipilih && (
        <DetailTagihanDialog
          tagihan={dipilih}
          idKoperasi={idKoperasi}
          onTutup={tutupDetail}
        />
      )}
      {dialogGenerate && dapatGenerate && idKoperasi && ringkasan?.periode_berjalan && (
        <GenerateTagihanDialog
          idKoperasi={idKoperasi}
          bulanBerjalan={ringkasan.periode_berjalan}
          nominalBelumDiatur={nominalBelumDiatur}
          onTutup={() => setDialogGenerate(false)}
          onSukses={reload}
        />
      )}
    </>
  );
}
