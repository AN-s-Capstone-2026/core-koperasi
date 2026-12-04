import test from "node:test";
import assert from "node:assert/strict";

import {
  adalahAkunAnggota,
  adalahAkunPengurus,
  bolehAksesAreaAnggota,
  tujuanDashboardSetelahLogin,
  turunkanRole,
  turunkanRoleDariUser,
} from "./roles.ts";

test("pengguna null, umum, atau anggota biasa tidak dianggap akun pengurus", () => {
  assert.equal(adalahAkunPengurus(null), false);
  assert.deepEqual(turunkanRoleDariUser(null), []);

  const userUmum = {
    id_user: 10,
    email: "umum@example.com",
    username: null,
    status: "Aktif",
    email_terverifikasi: true,
    is_pengurus: false,
    jabatan: [],
  };
  assert.equal(adalahAkunPengurus(userUmum), false);
  assert.deepEqual(turunkanRoleDariUser(userUmum), []);

  const userAnggotaBiasa = {
    ...userUmum,
    id_user: 11,
    is_anggota: true,
  };
  assert.equal(adalahAkunPengurus(userAnggotaBiasa), false);
  assert.deepEqual(
    turunkanRoleDariUser(userAnggotaBiasa).map((r) => r.role),
    ["Anggota"],
  );
});

test("role dashboard mengikuti flag otoritatif /me", () => {
  const userPengawas = {
    id_user: 12,
    email: "pengawas@example.com",
    username: null,
    status: "Aktif",
    email_terverifikasi: true,
    is_pengurus: true,
    jabatan: [
      {
        id_jabatan: 4,
        nama_jabatan: "Ketua Pengawas",
        periode_mulai: "2026-01-01",
        status: "Aktif",
      },
    ],
  };
  assert.equal(adalahAkunPengurus(userPengawas), false);
  assert.deepEqual(
    turunkanRoleDariUser(userPengawas).map((r) => r.role),
    ["Pengurus"],
  );

  const eksPengurus = {
    id_user: 13,
    email: "eks@example.com",
    username: null,
    status: "Aktif",
    email_terverifikasi: true,
    is_pengurus: false,
    jabatan: [
      {
        id_jabatan: 1,
        nama_jabatan: "Ketua",
        periode_mulai: "2024-01-01",
        periode_selesai: "2025-12-31",
        status: "Selesai",
      },
    ],
  };
  assert.equal(adalahAkunPengurus(eksPengurus), false);
  assert.deepEqual(turunkanRoleDariUser(eksPengurus), []);
});

test("akun pengurus hanya membuka role yang dibuktikan flag /me", () => {
  const pengurusKetua = {
    id_user: 1,
    email: "admin@koperasi.local",
    username: null,
    status: "Aktif",
    email_terverifikasi: true,
    is_pengurus: true,
    jabatan: [
      {
        id_jabatan: 1,
        nama_jabatan: "Ketua",
        periode_mulai: "2026-01-01",
        status: "Aktif",
      },
    ],
  };
  assert.equal(adalahAkunPengurus(pengurusKetua), true);
  assert.deepEqual(
    turunkanRoleDariUser(pengurusKetua).map((r) => r.role),
    ["Pengurus"],
  );

  const pengurusFlagOnly = {
    id_user: 2,
    email: "sekretaris@koperasi.local",
    username: null,
    status: "Aktif",
    email_terverifikasi: true,
    is_pengurus: true,
    jabatan: [],
  };
  assert.equal(adalahAkunPengurus(pengurusFlagOnly), true);
  assert.deepEqual(
    turunkanRoleDariUser(pengurusFlagOnly).map((r) => r.role),
    ["Pengurus"],
  );
});

test("turunkanRole menurunkan role anggota dan jabatan aktif tanpa elevasi", () => {
  assert.deepEqual(turunkanRole([]), []);
  assert.deepEqual(
    turunkanRole([
      {
        jabatan: "Anggota Pengawas",
        periode_mulai: "2026-01-01",
        periode_selesai: null,
        status: "Aktif",
        koperasi: { nama_koperasi: "Koperasi Sejahtera" },
      },
    ]),
    [
      { role: "Anggota", href: "/dashboard/anggota" },
      { role: "Pengawas", href: "/dashboard/pengawas/rapat" },
    ],
  );
  assert.deepEqual(
    turunkanRole([
      {
        jabatan: "Sekretaris",
        periode_mulai: "2026-01-01",
        periode_selesai: null,
        status: "Aktif",
        koperasi: { nama_koperasi: "Koperasi Sejahtera" },
      },
    ]).map((r) => r.role),
    ["Anggota", "Pengurus"],
  );
});

test("otorisasi login dan akses area sesuai status pengguna baru, anggota aktif, dan pengurus", () => {
  const userBaru = {
    id_user: 20,
    email: "baru@example.com",
    username: null,
    status: "Aktif",
    email_terverifikasi: true,
    is_pengurus: false,
    jabatan: [],
  };

  assert.equal(adalahAkunAnggota(userBaru, null), false);
  assert.equal(bolehAksesAreaAnggota(userBaru, null), false);
  assert.equal(tujuanDashboardSetelahLogin(userBaru, null), "/dashboard");

  const anggotaAktif = {
    id_anggota: 5,
    no_anggota: "ANG-005",
    nama_jenis: "Anggota Biasa",
    tanggal_masuk: "2026-02-01",
    status_keanggotaan: "Aktif",
  };
  assert.equal(adalahAkunAnggota(userBaru, anggotaAktif), true);
  assert.equal(bolehAksesAreaAnggota(userBaru, anggotaAktif), true);
  assert.equal(
    tujuanDashboardSetelahLogin(userBaru, anggotaAktif),
    "/dashboard/anggota",
  );

  const anggotaKeluar = { ...anggotaAktif, status_keanggotaan: "Keluar" };
  assert.equal(adalahAkunAnggota(userBaru, anggotaKeluar), false);
  assert.equal(bolehAksesAreaAnggota(userBaru, anggotaKeluar), false);
  assert.equal(
    tujuanDashboardSetelahLogin(userBaru, anggotaKeluar),
    "/dashboard",
  );

  const userPengawas = {
    ...userBaru,
    id_user: 21,
    is_pengurus: true,
    jabatan: [
      {
        id_jabatan: 4,
        nama_jabatan: "Ketua Pengawas",
        periode_mulai: "2026-01-01",
        status: "Aktif",
      },
    ],
  };
  assert.equal(adalahAkunPengurus(userPengawas), false);
  assert.equal(
    tujuanDashboardSetelahLogin(userPengawas, anggotaAktif),
    "/dashboard/anggota",
  );

  const userPengurus = {
    ...userBaru,
    id_user: 1,
    is_pengurus: true,
    jabatan: [
      {
        id_jabatan: 1,
        nama_jabatan: "Ketua",
        periode_mulai: "2026-01-01",
        status: "Aktif",
      },
    ],
  };
  assert.equal(bolehAksesAreaAnggota(userPengurus, anggotaAktif), true);
  assert.equal(
    tujuanDashboardSetelahLogin(userPengurus, anggotaAktif),
    "/dashboard/pengurus",
  );
  assert.equal(
    tujuanDashboardSetelahLogin(userPengurus, null),
    "/dashboard/pengurus",
  );
});
