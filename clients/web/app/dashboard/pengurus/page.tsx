"use client";

import { useMemo } from "react";
import {
  Badge,
  ButtonLink,
  Card,
  IconBuilding,
  IconShieldCheck,
  IconUserCheck,
  InfoRow,
  ShortcutCard,
  StatCard,
} from "@/components/ui";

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

  const jumlahAktif = useMemo(
    () => daftarPengurus.filter((p) => p.status === "Aktif").length,
    [daftarPengurus],
  );

  if (session.loading) {
    return <FullPageSpinner />;
  }

  return (
    <PengurusShell
      session={session}
      activeId="ringkasan"
      title="Dashboard Pengurus"
      subtitle="Jabatan, kewenangan, dan ruang kerja administrasi koperasi"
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
          {/* 1. Welcome Banner Pengurus */}
          <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 sm:p-7">
            <div className="space-y-2.5">
              <Badge variant="success" dot>
                {session.koperasiAktif
                  ? `Pengurus Aktif • ${session.koperasiAktif.jabatan}`
                  : "Area Pengurus Koperasi"}
              </Badge>
              <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] text-[#0B1120] leading-tight">
                Selamat Datang, {namaTampilan(session.user)}
              </h2>
              <p className="text-[13px] text-slate-500 max-w-2xl leading-relaxed">
                Kelola verifikasi pendaftaran, buku anggota, pengunduran diri,
                pengelola, struktur organisasi, hak akses RBAC, serta audit
                keputusan koperasi dari satu panel terpadu.
              </p>
            </div>
            {session.koperasiAktif && (
              <div className="shrink-0">
                <ButtonLink
                  href="/dashboard/pengurus/pendaftaran"
                  variant="primary"
                  size="lg"
                  leftIcon={<IconUserCheck className="h-4 w-4" />}
                >
                  Verifikasi Pendaftaran
                </ButtonLink>
              </div>
            )}
          </Card>

          {/* 2. Ringkasan Status Jabatan (3 Kartu Statistik) */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="Jabatan Aktif Saat Ini"
              value={session.koperasiAktif?.jabatan ?? "—"}
              caption={
                session.koperasiAktif
                  ? `Periode: ${formatPeriode(
                      session.koperasiAktif.periode_mulai,
                      session.koperasiAktif.periode_selesai,
                    )}`
                  : "Tidak ada jabatan aktif"
              }
              icon={<IconShieldCheck className="h-4 w-4" />}
              statusDot={session.koperasiAktif ? "success" : null}
            />
            <StatCard
              label="Koperasi Dikelola"
              value={
                session.koperasiAktif?.koperasi.nama_koperasi ?? "—"
              }
              caption={`${session.daftarKoperasi.length} koperasi aktif terhubung`}
              icon={<IconBuilding className="h-4 w-4" />}
            />
            <StatCard
              label="Total Riwayat Jabatan"
              value={`${jumlahAktif} Aktif / ${daftarPengurus.length} Total`}
              caption="Tercatat pada struktur organisasi koperasi"
              icon={<IconUserCheck className="h-4 w-4" />}
            />
          </section>

          {/* 3. Pintasan Modul Pengurus */}
          {session.koperasiAktif ? (
            <Card className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
                    Menu Utama Pengurus
                  </h3>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    Pintasan cepat ke modul operasional dan tata kelola koperasi
                  </p>
                </div>
                <Badge
                  variant="info"
                  className="uppercase tracking-[0.08em] text-[10px]"
                >
                  Area Pengurus
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <ShortcutCard
                  href="/dashboard/pengurus/pendaftaran"
                  badgeText="VP"
                  title="Verifikasi Pendaftaran"
                  description="Tinjau formulir pendaftaran anggota, lalu setujui atau tolak dengan alasan."
                />
                <ShortcutCard
                  href="/dashboard/pengurus/anggota"
                  badgeText="BA"
                  title="Buku Anggota"
                  description="Lihat seluruh anggota koperasi, telusuri data lengkapnya, lalu perbarui keanggotaan dan jabatannya."
                />
                <ShortcutCard
                  href="/dashboard/pengurus/pengunduran-diri"
                  badgeText="PD"
                  title="Pengunduran Diri"
                  description="Proses pengajuan keluar anggota, periksa kewajiban, susun settlement, dan sahkan pencairan."
                />
                <ShortcutCard
                  href="/dashboard/pengurus/koperasi"
                  badgeText="PK"
                  title="Profil Koperasi"
                  description="Lihat identitas badan hukum serta perbarui nama, jenis, kontak, dan alamat resmi koperasi."
                />
                <ShortcutCard
                  href="/dashboard/pengurus/hak-akses"
                  badgeText="RB"
                  title="Hak Akses (RBAC)"
                  description="Kelola permission jabatan struktural, pengelola, jenis anggota, dan delegasi user istimewa."
                />
                <ShortcutCard
                  href="/dashboard/pengurus/organisasi"
                  badgeText="OR"
                  title="Organisasi, Jenis & Unit"
                  description="Atur struktur jabatan, pengangkatan pengurus, jenis keanggotaan, dan daftar unit kerja aktif."
                />
                <ShortcutCard
                  href="/dashboard/pengurus/audit-log"
                  badgeText="AL"
                  title="Audit Log & Keputusan"
                  description="Telusuri riwayat keputusan pemberhentian, pencopotan jabatan, dan audit aktivitas sistem."
                />
              </div>
            </Card>
          ) : (
            <AlertBox tone="info">
              Fitur verifikasi pendaftaran anggota membutuhkan `id_koperasi`
              pada respons `GET /me/pengurus`. Selama backend belum
              mengirimkannya, menu verifikasi pendaftaran belum dapat dibuka.
            </AlertBox>
          )}

          {/* 4. Daftar Kartu Identitas Pengurus */}
          <Card className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
                  Kartu Identitas Pengurus
                </h2>
                <p className="text-[12px] text-slate-500 mt-0.5">
                  Satu kartu per jabatan pada setiap koperasi
                </p>
              </div>
              <Badge variant="neutral">{daftarPengurus.length} entri</Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {daftarPengurus.map((p, idx) => (
                <article
                  key={`${p.koperasi.nama_koperasi}-${p.jabatan}-${idx}`}
                  className="rounded-[16px] border border-blue-100/70 bg-[#F8FAFC] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Nama Pengurus
                      </p>
                      <h3 className="mt-1 text-[15px] font-bold text-[#0B1120] truncate">
                        {namaTampilan(session.user)}
                      </h3>
                      <p className="text-[12px] text-slate-500 truncate">
                        {session.user?.email ?? "—"}
                      </p>
                    </div>
                    <Badge
                      variant={p.status === "Aktif" ? "success" : "neutral"}
                      dot
                    >
                      {p.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <InfoRow label="Jabatan" value={p.jabatan} />
                    <InfoRow
                      label="Koperasi"
                      value={p.koperasi.nama_koperasi}
                    />
                    <div className="sm:col-span-2">
                      <InfoRow
                        label="Periode Jabatan"
                        value={formatPeriode(
                          p.periode_mulai,
                          p.periode_selesai,
                        )}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Card>
        </>
      )}
    </PengurusShell>
  );
}
