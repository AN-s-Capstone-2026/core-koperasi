"use client";

import Link from "next/link";
import { useMemo } from "react";

import PengurusShell, {
  namaTampilan,
} from "./_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
} from "./_components/PengurusStates";
import { usePengurusSession } from "./_hooks/usePengurusSession";

const BULAN_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** Format tanggal ISO (`YYYY-MM-DD`) → "15 Jan 2026". Aman terhadap nilai invalid. */
function formatTanggal(iso: string | null): string {
  if (!iso) return "—";
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!cocok) return iso;
  const [, tahun, bulan, hari] = cocok;
  const idx = Number(bulan) - 1;
  const namaBulan = BULAN_ID[idx] ?? bulan;
  return `${Number(hari)} ${namaBulan} ${tahun}`;
}

/** "15 Jan 2026 – 15 Jan 2029" atau "15 Jan 2026 – Selesai" bila belum berakhir. */
function formatPeriode(mulai: string, selesai: string | null): string {
  const akhir = selesai ? formatTanggal(selesai) : "Selesai";
  return `${formatTanggal(mulai)} – ${akhir}`;
}

export default function DashboardPengurusPage() {
  const session = usePengurusSession();

  const daftarPengurus = useMemo(() => {
    const list =
      session.semuaPengurus.length > 0
        ? session.semuaPengurus
        : session.koperasiAktif
        ? [session.koperasiAktif]
        : [];
    return [...list].sort((a, b) => {
      const aAktif = a.status === "Aktif" ? 0 : 1;
      const bAktif = b.status === "Aktif" ? 0 : 1;
      if (aAktif !== bAktif) return aAktif - bAktif;
      return a.koperasi.nama_koperasi.localeCompare(b.koperasi.nama_koperasi);
    });
  }, [session.semuaPengurus, session.koperasiAktif]);

  if (session.loading) {
    return <FullPageSpinner />;
  }

  return (
    <PengurusShell
      session={session}
      activeId="ringkasan"
      title="Dashboard Pengurus"
      subtitle="Jabatan dan periode Anda di koperasi"
    >
      {daftarPengurus.length === 0 ? (
        <BukanPengurusCard
          judul="Anda Belum Terdaftar Sebagai Pengurus"
          deskripsi="Akun ini tidak memiliki jabatan pengurus di koperasi mana pun. Jika Anda seharusnya terdaftar, hubungi pengurus koperasi untuk menambahkan data keanggotaan dan jabatan Anda."
          tautanLabel="Kembali ke Ringkasan"
          tautanHref="/dashboard"
        />
      ) : (
        <>
          {/* Pintasan fitur */}
          {session.koperasiAktif ? (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Link
                href="/dashboard/pengurus/pendaftaran"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Verifikasi Pendaftaran
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Tinjau formulir pendaftaran anggota, lalu setujui atau
                      tolak dengan alasan.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>

              <Link
                href="/dashboard/pengurus/anggota"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Buku Anggota
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Lihat seluruh anggota koperasi, telusuri data lengkapnya,
                      lalu perbarui keanggotaan dan jabatannya.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>

              <Link
                href="/dashboard/pengurus/koperasi"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Profil Koperasi
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Lihat identitas badan hukum serta perbarui nama, jenis,
                      kontak, dan alamat resmi koperasi.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>

              <Link
                href="/dashboard/pengurus/hak-akses"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Hak Akses (RBAC)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Kelola permission jabatan struktural, pengelola, jenis
                      anggota, dan delegasi user istimewa.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>

              <Link
                href="/dashboard/pengurus/organisasi"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Organisasi, Jenis & Unit
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Atur struktur jabatan, pengangkatan pengurus, jenis
                      keanggotaan, dan daftar unit kerja aktif.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>

              <Link
                href="/dashboard/pengurus/audit-log"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Audit Log &amp; Keputusan
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Telusuri riwayat keputusan pemberhentian, pencopotan
                      jabatan, dan audit aktivitas sistem.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>

              <Link
                href="/dashboard/pengurus/pengguna"
                className="group rounded-xl border border-slate-200 bg-white p-6 shadow-xs hover:border-slate-300 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Akun Pengguna
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Pantau seluruh akun pengguna terdaftar serta kelola status
                      aktif, nonaktif, atau kunci akses.
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-300 group-hover:text-slate-500 transition">
                    →
                  </span>
                </div>
              </Link>
            </section>
          ) : (
            <AlertBox tone="info">
              Fitur verifikasi pendaftaran anggota membutuhkan `id_koperasi`
              pada respons `GET /me/pengurus`. Selama backend belum
              mengirimkannya, menu verifikasi pendaftaran belum dapat dibuka.
            </AlertBox>
          )}

          {/* Daftar kartu identitas pengurus */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Kartu Identitas Pengurus
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Satu kartu per jabatan pada setiap koperasi
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
                {daftarPengurus.length} entri
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {daftarPengurus.map((p, idx) => (
                <article
                  key={`${p.koperasi.nama_koperasi}-${p.jabatan}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Nama Pengurus
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-slate-900 truncate">
                        {namaTampilan(session.user)}
                      </h3>
                      <p className="text-[11px] text-slate-500 truncate">
                        {session.user?.email ?? "—"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        p.status === "Aktif"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-slate-100 border-slate-200 text-slate-600"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          p.status === "Aktif"
                            ? "bg-emerald-500"
                            : "bg-slate-400"
                        }`}
                      />
                      {p.status}
                    </span>
                  </div>

                  <div className="border-t border-slate-100 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Jabatan
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {p.jabatan}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Koperasi
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {p.koperasi.nama_koperasi}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Periode Jabatan
                      </p>
                      <p className="mt-1 text-sm text-slate-700">
                        {formatPeriode(p.periode_mulai, p.periode_selesai)}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </PengurusShell>
  );
}
