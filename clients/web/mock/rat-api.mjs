const sekarang = () => new Date().toISOString();

const state = {
  nextRat: 2,
  nextDokumen: 3,
  nextRiwayat: 4,
  rats: [
    {
      id_rat: 1,
      id_koperasi: 1,
      tahun_buku: 2026,
      tanggal: "2026-11-20",
      waktu_mulai: "09:00",
      mode: "Hybrid",
      lokasi: "Aula Koperasi Sejahtera",
      tautan: "https://meet.example.test/rat-2026",
      agenda: ["Laporan pertanggungjawaban pengurus", "Pengesahan rencana anggaran 2027", "Pemilihan pengurus periode berikutnya"],
      status: "Berlangsung",
      batas_upload_dokumen: "2026-11-30T23:59:59+07:00",
      dibuat_oleh: "Budi Santoso",
      dibuat_pada: "2026-11-15T08:00:00+07:00",
      diperbarui_pada: "2026-11-20T10:30:00+07:00",
      dokumen: [
        { id_dokumen: 1, jenis: "LPJ", nama_file: "lpj-pengurus-2026.pdf", mime: "application/pdf", ukuran: 2480000, versi: 1, diunggah_oleh: "Budi Santoso", peran_pengunggah: "Pengurus", diunggah_pada: "2026-11-18T09:15:00+07:00" },
        { id_dokumen: 2, jenis: "Rencana Anggaran", nama_file: "rencana-anggaran-2027.pdf", mime: "application/pdf", ukuran: 1840000, versi: 1, diunggah_oleh: "Budi Santoso", peran_pengunggah: "Pengurus", diunggah_pada: "2026-11-20T10:30:00+07:00" },
      ],
      riwayat: [
        { id_riwayat: 1, jenis: "Jadwal Dibuat", pesan: "Jadwal RAT 2026 tersedia untuk seluruh anggota.", pelaku: "Budi Santoso", dibuat_pada: "2026-11-15T08:00:00+07:00" },
        { id_riwayat: 2, jenis: "Dokumen Diunggah", pesan: "LPJ versi 1 tersedia.", pelaku: "Budi Santoso", dibuat_pada: "2026-11-18T09:15:00+07:00" },
        { id_riwayat: 3, jenis: "Dokumen Diunggah", pesan: "Rencana Anggaran versi 1 tersedia.", pelaku: "Budi Santoso", dibuat_pada: "2026-11-20T10:30:00+07:00" },
      ],
    },
  ],
};

function salinRat(rat) {
  return { ...rat, agenda: [...rat.agenda], dokumen: rat.dokumen.map((x) => ({ ...x })), riwayat: rat.riwayat.map((x) => ({ ...x })) };
}

function cariRat(idKoperasi, idRat) {
  return state.rats.find((rat) => rat.id_koperasi === idKoperasi && rat.id_rat === idRat);
}

function tambahRiwayat(rat, jenis, pesan, pelaku = "Budi Santoso") {
  rat.riwayat.unshift({ id_riwayat: state.nextRiwayat++, jenis, pesan, pelaku, dibuat_pada: sekarang() });
}

function payloadJadwalValid(payload) {
  const modeValid = ["Luring", "Daring", "Hybrid"].includes(payload.mode);
  const agendaValid = Array.isArray(payload.agenda) && payload.agenda.length > 0 && payload.agenda.every((x) => String(x).trim());
  const lokasiValid = payload.mode === "Daring" || String(payload.lokasi ?? "").trim();
  const tautanValid = payload.mode === "Luring" || /^https?:\/\//.test(String(payload.tautan ?? ""));
  return Number.isInteger(Number(payload.tahun_buku)) && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.tanggal ?? "")) && /^\d{2}:\d{2}$/.test(String(payload.waktu_mulai ?? "")) && modeValid && agendaValid && lokasiValid && tautanValid && !Number.isNaN(new Date(payload.batas_upload_dokumen).getTime());
}

/**
 * Parser `multipart/form-data` minimal untuk R5.
 *
 * Kontrak produksi hanya mengirim `jenis` dan `file`; MIME, ukuran, dan peran
 * pengunggah diturunkan server, sehingga mock pun tidak boleh meminta metadata
 * itu dari klien.
 */
function parseMultipart(raw, contentType) {
  const batas = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  const boundary = batas ? (batas[1] ?? batas[2]).trim() : null;
  if (!boundary) return { fields: {}, file: null };

  const pembatas = Buffer.from(`--${boundary}`);
  const fields = {};
  let file = null;
  let posisi = raw.indexOf(pembatas);

  while (posisi !== -1) {
    const mulai = posisi + pembatas.length;
    // `--batas--` menandai akhir body.
    if (raw.slice(mulai, mulai + 2).toString() === "--") break;
    const akhirBagian = raw.indexOf(pembatas, mulai);
    if (akhirBagian === -1) break;

    const bagian = raw.slice(mulai, akhirBagian);
    const pemisahHeader = bagian.indexOf("\r\n\r\n");
    if (pemisahHeader !== -1) {
      const header = bagian.slice(0, pemisahHeader).toString("utf8");
      const isi = bagian.slice(pemisahHeader + 4, bagian.length - 2); // buang CRLF akhir
      const nama = /name="([^"]*)"/i.exec(header)?.[1];
      const namaFile = /filename="([^"]*)"/i.exec(header)?.[1];
      if (nama) {
        if (namaFile !== undefined) {
          file = {
            field: nama,
            nama_file: namaFile,
            mime: /content-type:\s*([^\r\n;]+)/i.exec(header)?.[1]?.trim() ?? "",
            ukuran: isi.length,
            isi,
          };
        } else {
          fields[nama] = isi.toString("utf8");
        }
      }
    }

    posisi = akhirBagian;
  }

  return { fields, file };
}

/** Peran pengunggah diturunkan dari sesi, bukan dari body (kontrak §2 #6). */
function peranDariSesi(req) {
  const auth = String(req.headers.authorization ?? "");
  if (auth === "Bearer pengawas-token") return "Pengawas";
  if (auth === "Bearer pengelola-token") return "Pengelola";
  return "Pengurus";
}

const PDF_CONTOH = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "utf8",
);

export async function handleRatRequest({ req, res, url, payload, json, gagal, cors = {} }) {
  const p = url.pathname;
  let m;

  if ((m = p.match(/^\/koperasi\/(\d+)\/rat$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const data = state.rats.filter((rat) => rat.id_koperasi === idKoperasi).sort((a, b) => b.tahun_buku - a.tahun_buku || b.id_rat - a.id_rat).map(salinRat);
    json(res, { success: true, data });
    return true;
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/rat$/)) && req.method === "POST") {
    const idKoperasi = Number(m[1]);
    if (!payloadJadwalValid(payload)) {
      gagal(res, "VALIDATION_ERROR", "Lengkapi jadwal, mode, lokasi/tautan, agenda, dan batas unggah dengan benar.", 422);
      return true;
    }
    const tahun = Number(payload.tahun_buku);
    const aktif = state.rats.find((rat) => rat.id_koperasi === idKoperasi && rat.tahun_buku === tahun && rat.status !== "Dibatalkan");
    if (aktif && payload.lanjut_meski_ada !== true) {
      gagal(res, "RAT_TAHUN_SUDAH_ADA", `RAT aktif untuk tahun ${tahun} sudah tersedia.`, 409, { id_rat: aktif.id_rat });
      return true;
    }
    if (aktif) {
      aktif.status = "Dibatalkan";
      aktif.diperbarui_pada = sekarang();
      tambahRiwayat(aktif, "Status Diubah", `Jadwal digantikan oleh RAT ${tahun} yang baru.`);
    }
    const waktu = sekarang();
    const rat = {
      id_rat: state.nextRat++, id_koperasi: idKoperasi, tahun_buku: tahun,
      tanggal: payload.tanggal, waktu_mulai: payload.waktu_mulai, mode: payload.mode,
      lokasi: payload.mode === "Daring" ? null : String(payload.lokasi).trim(),
      tautan: payload.mode === "Luring" ? null : String(payload.tautan).trim(),
      agenda: payload.agenda.map((x) => String(x).trim()), status: "Terjadwal",
      batas_upload_dokumen: payload.batas_upload_dokumen, dibuat_oleh: "Budi Santoso",
      dibuat_pada: waktu, diperbarui_pada: waktu, dokumen: [], riwayat: [],
    };
    tambahRiwayat(rat, "Jadwal Dibuat", `Jadwal RAT ${tahun} tersedia untuk seluruh anggota.`);
    state.rats.push(rat);
    json(res, { success: true, data: salinRat(rat), message: "Jadwal RAT berhasil dibuat." }, 201);
    return true;
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/rat\/(\d+)$/)) && req.method === "GET") {
    const rat = cariRat(Number(m[1]), Number(m[2]));
    if (!rat) gagal(res, "RAT_NOT_FOUND", "Jadwal RAT tidak ditemukan.", 404);
    else json(res, { success: true, data: salinRat(rat) });
    return true;
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/rat\/(\d+)$/)) && req.method === "PATCH") {
    const rat = cariRat(Number(m[1]), Number(m[2]));
    if (!rat) { gagal(res, "RAT_NOT_FOUND", "Jadwal RAT tidak ditemukan.", 404); return true; }
    if (["Selesai", "Dibatalkan"].includes(rat.status)) { gagal(res, "RAT_TERKUNCI", "RAT yang selesai atau dibatalkan tidak dapat diubah.", 409); return true; }
    const statusLama = rat.status;
    if (payload.status && !["Terjadwal", "Berlangsung", "Selesai", "Dibatalkan"].includes(payload.status)) {
      gagal(res, "VALIDATION_ERROR", "Status RAT tidak valid.", 422); return true;
    }
    const calon = { ...rat, ...payload };
    if (!payloadJadwalValid(calon)) {
      gagal(res, "VALIDATION_ERROR", "Perubahan jadwal RAT tidak valid.", 422); return true;
    }
    const boleh = ["tanggal", "waktu_mulai", "mode", "lokasi", "tautan", "agenda", "batas_upload_dokumen", "status"];
    for (const field of boleh) if (payload[field] !== undefined) rat[field] = field === "agenda" ? payload[field].map((x) => String(x).trim()) : payload[field];
    rat.diperbarui_pada = sekarang();
    if (payload.status && payload.status !== statusLama) tambahRiwayat(rat, "Status Diubah", `Status RAT berubah dari ${statusLama} menjadi ${payload.status}.`);
    else tambahRiwayat(rat, "Jadwal Diubah", "Detail jadwal RAT diperbarui.");
    json(res, { success: true, data: salinRat(rat), message: "RAT berhasil diperbarui." });
    return true;
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/rat\/(\d+)\/dokumen$/)) && req.method === "POST") {
    const rat = cariRat(Number(m[1]), Number(m[2]));
    if (!rat) { gagal(res, "RAT_NOT_FOUND", "Jadwal RAT tidak ditemukan.", 404); return true; }
    if (["Selesai", "Dibatalkan"].includes(rat.status)) { gagal(res, "RAT_TERKUNCI", "Dokumen RAT sudah dikunci.", 409); return true; }

    // Kontrak produksi: multipart/form-data dengan `jenis` + `file` saja.
    if (!payload.__multipart) {
      gagal(res, "DOKUMEN_TIDAK_VALID", "Unggahan harus berupa multipart/form-data berisi jenis dan file.", 422);
      return true;
    }
    const { fields, file } = parseMultipart(payload.__multipart, payload.__contentType ?? "");
    const jenis = String(fields.jenis ?? "");
    const peran = peranDariSesi(req);
    const jenisValid = ["LPJ", "Rencana Anggaran", "LHP"].includes(jenis);
    const hakValid = (peran === "Pengurus" && ["LPJ", "Rencana Anggaran"].includes(jenis)) || (peran === "Pengawas" && jenis === "LHP");
    const fileValid = Boolean(file) && file.mime === "application/pdf" && file.nama_file.toLowerCase().endsWith(".pdf") && file.ukuran > 0 && file.ukuran <= 10 * 1024 * 1024 && file.isi.slice(0, 5).toString() === "%PDF-";
    if (!jenisValid || !hakValid || !fileValid) { gagal(res, "DOKUMEN_TIDAK_VALID", "Dokumen, ukuran, atau kewenangan pengunggah tidak valid.", 422); return true; }
    const mulaiRat = new Date(`${rat.tanggal}T${rat.waktu_mulai}:00+07:00`);
    if (jenis === "LHP" && (new Date() < mulaiRat || new Date() > new Date(rat.batas_upload_dokumen))) { gagal(res, "PERIODE_UNGGAH_BERAKHIR", "Periode unggah LHP belum dimulai atau telah berakhir.", 409); return true; }
    const versi = Math.max(0, ...rat.dokumen.filter((x) => x.jenis === jenis).map((x) => x.versi)) + 1;
    const dokumen = { id_dokumen: state.nextDokumen++, jenis, nama_file: file.nama_file, mime: "application/pdf", ukuran: file.ukuran, versi, diunggah_oleh: peran === "Pengawas" ? "Ratna Dewi" : "Budi Santoso", peran_pengunggah: peran, diunggah_pada: sekarang() };
    rat.dokumen.push(dokumen);
    rat.diperbarui_pada = dokumen.diunggah_pada;
    tambahRiwayat(rat, "Dokumen Diunggah", `${jenis} versi ${versi} tersedia.`, dokumen.diunggah_oleh);
    json(res, { success: true, data: salinRat(rat), message: `${jenis} berhasil diunggah.` }, 201);
    return true;
  }

  // R6 — baca/unduh dokumen. Mock mengembalikan PDF contoh (bukan berkas asli)
  // supaya pratinjau tetap teruji tanpa penyimpanan objek.
  if ((m = p.match(/^\/koperasi\/(\d+)\/rat\/(\d+)\/dokumen\/(\d+)$/)) && req.method === "GET") {
    const rat = cariRat(Number(m[1]), Number(m[2]));
    if (!rat) { gagal(res, "RAT_NOT_FOUND", "Jadwal RAT tidak ditemukan.", 404); return true; }
    const dokumen = rat.dokumen.find((x) => x.id_dokumen === Number(m[3]));
    if (!dokumen) { gagal(res, "RAT_NOT_FOUND", "Dokumen RAT tidak ditemukan.", 404); return true; }

    if (url.searchParams.get("format") === "json") {
      json(res, { success: true, data: {
        id_dokumen: dokumen.id_dokumen,
        nama_file: dokumen.nama_file,
        mime: dokumen.mime,
        ukuran: dokumen.ukuran,
        versi: dokumen.versi,
        url: `${url.origin}/mock/rat/${rat.id_rat}/dokumen/${dokumen.id_dokumen}`,
        berlaku_sampai: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      } });
      return true;
    }

    res.writeHead(200, {
      ...cors,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${dokumen.nama_file.replace(/["\r\n]/g, "")}"`,
    });
    res.end(PDF_CONTOH);
    return true;
  }

  // R7 — daftar versi dokumen.
  if ((m = p.match(/^\/koperasi\/(\d+)\/rat\/(\d+)\/dokumen$/)) && req.method === "GET") {
    const rat = cariRat(Number(m[1]), Number(m[2]));
    if (!rat) { gagal(res, "RAT_NOT_FOUND", "Jadwal RAT tidak ditemukan.", 404); return true; }
    const jenis = url.searchParams.get("jenis");
    if (jenis && !["LPJ", "Rencana Anggaran", "LHP"].includes(jenis)) {
      gagal(res, "VALIDATION_ERROR", "jenis dokumen tidak valid.", 422);
      return true;
    }
    const data = rat.dokumen
      .filter((x) => !jenis || x.jenis === jenis)
      .slice()
      .sort((a, b) => a.jenis.localeCompare(b.jenis) || b.versi - a.versi)
      .map((x) => ({ ...x }));
    json(res, { success: true, data });
    return true;
  }

  return false;
}
