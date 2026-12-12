/**
 * Uji logika pemilihan dropdown Peran (PeranSelector).
 *
 * Mengapa uji ini ada: bug "Tanpa Peran" muncul karena `<select value="1">`
 * tidak memiliki `<option value="1">` ketika daftar opsi belum tiba, sehingga
 * browser diam-diam jatuh ke opsi pertama. Uji ini meniru perhitungan
 * `pilihan` + `pilihanLengkap` + `nilaiAwal` dengan bentuk data persis seperti
 * respons `GET /koperasi/:id/anggota/:idAnggota` dan `GET /koperasi/:id/peran`.
 *
 * Jalankan: node --test lib/peran-dropdown.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";

const TANPA_PERAN = "tanpa-peran";

/** Replika `useMemo` pertama pada PeranSelector. */
function hitungPilihan(opsi) {
  const dasar = opsi.map((p) => ({
    nilai: String(p.id_peran),
    label: p.nama_peran,
    id_peran: p.id_peran,
  }));
  if (!dasar.some((p) => p.label.toLowerCase() === "tanpa peran")) {
    dasar.push({ nilai: TANPA_PERAN, label: "Tanpa Peran", id_peran: -1 });
  }
  return dasar;
}

/** Replika `pilihanLengkap`. */
function hitungPilihanLengkap(pilihan, peranSekarang) {
  if (
    !peranSekarang ||
    pilihan.some((p) => p.nilai === String(peranSekarang.id_peran))
  ) {
    return pilihan;
  }
  return [
    {
      nilai: String(peranSekarang.id_peran),
      label: peranSekarang.nama_peran,
      id_peran: peranSekarang.id_peran,
    },
    ...pilihan,
  ];
}

const nilaiAwal = (peranSekarang) =>
  peranSekarang ? String(peranSekarang.id_peran) : TANPA_PERAN;

/** Browser memilih opsi pertama bila `value` tidak ada di daftar opsi. */
function yangDitampilkanBrowser(pilihanLengkap, nilai) {
  return pilihanLengkap.some((p) => p.nilai === nilai)
    ? nilai
    : pilihanLengkap[0].nilai;
}

const OPSI_API = [
  { id_peran: 1, nama_peran: "Pengurus", urutan: 1 },
  { id_peran: 2, nama_peran: "Pengawas", urutan: 2 },
  { id_peran: 3, nama_peran: "Pengelola", urutan: 3 },
];

const peranPengurus = {
  id_peran: 1,
  nama_peran: "Pengurus",
  periode_mulai: "2026-04-01",
};

test("opsiPeran belum tiba: peran aktif tetap tampil, bukan 'Tanpa Peran'", () => {
  // Kondisi asli bug: detail sudah ada, daftar opsi masih kosong.
  const pilihan = hitungPilihan([]);
  const lengkap = hitungPilihanLengkap(pilihan, peranPengurus);
  const nilai = nilaiAwal(peranPengurus);

  assert.equal(nilai, "1");
  assert.ok(
    lengkap.some((p) => p.nilai === "1"),
    "opsi '1' harus ada agar <select> tidak jatuh ke opsi pertama",
  );
  assert.equal(yangDitampilkanBrowser(lengkap, nilai), "1");
});

test("opsiPeran sudah tiba: tidak ada duplikat peran aktif", () => {
  const pilihan = hitungPilihan(OPSI_API);
  const lengkap = hitungPilihanLengkap(pilihan, peranPengurus);

  assert.equal(lengkap.filter((p) => p.nilai === "1").length, 1);
  assert.equal(lengkap.length, OPSI_API.length + 1); // 3 peran + sentinel
});

test("anggota tanpa peran menampilkan 'Tanpa Peran'", () => {
  const peran = null;
  const lengkap = hitungPilihanLengkap(hitungPilihan(OPSI_API), peran);
  const nilai = nilaiAwal(peran);

  assert.equal(nilai, TANPA_PERAN);
  assert.equal(yangDitampilkanBrowser(lengkap, nilai), TANPA_PERAN);
});

test("peran di luar daftar opsi disisipkan saat opsi tiba (tidak ada option hilang)", () => {
  // Mis. koperasi lain punya peran id 9 yang tidak ada di OPSI_API.
  const peranLain = { id_peran: 9, nama_peran: "Pengurus Khusus" };
  const lengkap = hitungPilihanLengkap(hitungPilihan(OPSI_API), peranLain);
  const nilai = nilaiAwal(peranLain);

  assert.equal(nilai, "9");
  assert.equal(yangDitampilkanBrowser(lengkap, nilai), "9");
});

test("setiap anggota contoh menghasilkan opsi yang cocok dengan nilai awal", () => {
  const kasus = [
    { peran: peranPengurus }, // 7 & 9
    { peran: { id_peran: 2, nama_peran: "Pengawas" } }, // 21
    { peran: { id_peran: 3, nama_peran: "Pengelola" } }, // 12
    { peran: null }, // 33
  ];
  for (const opsiTibaLebihDulu of [true, false]) {
    for (const { peran } of kasus) {
      const daftar = opsiTibaLebihDulu ? OPSI_API : [];
      const lengkap = hitungPilihanLengkap(hitungPilihan(daftar), peran);
      const nilai = nilaiAwal(peran);
      assert.equal(
        yangDitampilkanBrowser(lengkap, nilai),
        nilai,
        `peran=${peran?.nama_peran ?? "null"} opsiDulu=${opsiTibaLebihDulu}`,
      );
    }
  }
});
