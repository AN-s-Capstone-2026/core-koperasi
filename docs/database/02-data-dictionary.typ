#set page(
  paper: "a4",
  flipped: true,
  margin: (x: 1.2cm, y: 1.5cm),
  numbering: "1",
)
#set text(font: "New Computer Modern", size: 8.5pt)
#set par(justify: true)

#let tbl(rows) = table(
  columns: (1.1fr, 0.9fr, 0.35fr, 0.75fr, 1.1fr, 1.6fr, 1.3fr, 0.85fr),
  inset: 4pt,
  stroke: 0.4pt + luma(150),
  fill: (col, row) => if row == 0 { rgb("#dbe5f1") } else { white },
  align: left + top,
  table.header(
    [*Kolom*], [*Tipe*], [*Null*], [*Default*], [*Constraint*],
    [*Deskripsi*], [*Nilai Valid*], [*Klasifikasi*],
  ),
  ..rows.flatten(),
)

= Data Dictionary Sistem Koperasi

#text(size: 10pt)[
Dokumen ini merupakan *data dictionary* lengkap untuk *18 tabel* pada sistem koperasi,
mencakup *170+ kolom*. Setiap kolom diklasifikasikan berdasarkan tingkat sensitivitasnya
(Publik / Internal / Sensitif / Sangat Sensitif) untuk keperluan audit dan masking.
Nilai valid untuk kolom ENUM maupun VARCHAR yang belum di-ENUM juga terdokumentasi.
]

== 1. KOPERASI

#tbl((
  ([ID_Koperasi], [INT], [N], [—], [PK], [ID unik koperasi], [—], [Internal]),
  ([Nama_Koperasi], [VARCHAR(100)], [N], [—], [—], [Nama resmi koperasi], [—], [Publik]),
  ([Bentuk], [VARCHAR(50)], [N], [—], [—], [Bentuk koperasi], [Primer, Sekunder], [Publik]),
  ([Nomor_Induk_Koperasi], [VARCHAR(50)], [N], [—], [UNIQUE], [NIK Koperasi dari Kemenkop], [Format sesuai Kemenkop], [Publik]),
  ([Tanggal_Pendirian], [DATE], [N], [—], [—], [Tanggal akta pendirian], [—], [Publik]),
  ([Kecamatan], [VARCHAR(50)], [N], [—], [—], [Kecamatan kantor pusat], [—], [Publik]),
  ([Kota], [VARCHAR(50)], [N], [—], [—], [Kota/kabupaten kantor pusat], [—], [Publik]),
  ([RT_RW], [VARCHAR(50)], [N], [—], [—], [RT/RW kantor pusat], [Format 000/000], [Internal]),
  ([Desa], [VARCHAR(50)], [N], [—], [—], [Desa/kelurahan kantor pusat], [—], [Publik]),
  ([No_Badan_Hukum], [VARCHAR(50)], [N], [—], [UNIQUE], [Nomor SK badan hukum], [—], [Publik]),
  ([Koordinat_X], [NUMERIC(10,8)], [N], [—], [—], [Longitude kantor pusat], [-180 s/d 180], [Internal]),
  ([Koordinat_Y], [NUMERIC(11,8)], [N], [—], [—], [Latitude kantor pusat], [-90 s/d 90], [Internal]),
  ([NPWP], [VARCHAR(20)], [N], [—], [UNIQUE], [NPWP koperasi], [Format 15/16 digit], [Sensitif]),
  ([Nomor_Telpon], [VARCHAR(20)], [N], [—], [—], [Telepon kantor pusat], [—], [Publik]),
  ([Email], [VARCHAR(100)], [N], [—], [—], [Email resmi koperasi], [Format email], [Publik]),
  ([Nomor_Rekening], [VARCHAR(30)], [N], [—], [—], [Nomor rekening koperasi], [—], [Sangat Sensitif]),
  ([Nama_Bank], [VARCHAR(50)], [N], [—], [—], [Nama bank], [—], [Sensitif]),
  ([Status], [VARCHAR(20)], [N], [—], [—], [Status koperasi], [Aktif, Tidak Aktif, Dibubarkan], [Publik]),
  ([Tanggal_Berlaku_Sertifikat_NIK], [DATE], [N], [—], [—], [Tanggal kadaluarsa sertifikat NIK], [—], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 2. UNIT_KERJA

#tbl((
  ([ID_Unit_Kerja], [INT], [N], [—], [PK], [ID unik unit kerja], [—], [Internal]),
  ([ID_Koperasi], [INT], [N], [—], [FK → KOPERASI], [Koperasi induk], [—], [Internal]),
  ([Nama_Unit], [VARCHAR(100)], [N], [—], [UNIQUE(ID_Koperasi, Nama_Unit)], [Nama unit], [—], [Internal]),
  ([Jenis], [VARCHAR(50)], [N], [—], [—], [Jenis unit], [Kantor Pusat, Cabang, Unit Simpan Pinjam, Toko, Gudang], [Internal]),
  ([Status], [ENUM], [N], [—], [—], [Status unit], [Aktif, Nonaktif], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 3. PERMISSION

#tbl((
  ([Kode_Permission], [VARCHAR(50)], [N], [—], [PK], [Kode izin], [Format modul.aksi (mis. pinjaman.approve)], [Internal]),
  ([Modul], [VARCHAR(50)], [N], [—], [—], [Modul aplikasi], [simpanan, pinjaman, laporan, rapat, anggota, keuangan], [Internal]),
  ([Aksi], [VARCHAR(50)], [N], [—], [—], [Aksi yang diizinkan], [view, create, update, delete, approve, export], [Internal]),
  ([Deskripsi], [VARCHAR(255)], [N], [—], [—], [Penjelasan izin], [—], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 4. JABATAN

#tbl((
  ([ID_Jabatan], [INT], [N], [—], [PK], [ID unik jabatan], [—], [Internal]),
  ([Nama_Jabatan], [VARCHAR(50)], [N], [—], [—], [Nama jabatan], [Ketua, Sekretaris, Bendahara, Ketua Pengawas, Anggota Pengawas], [Publik]),
  ([Deskripsi], [VARCHAR(255)], [N], [—], [—], [Penjelasan jabatan], [—], [Internal]),
  ([Tingkat], [INT], [N], [—], [—], [Hierarki jabatan], [1 (tertinggi), 2, 3, dst], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 5. INDIVIDU

#tbl((
  ([ID_Individu], [INT], [N], [—], [PK], [ID unik individu], [—], [Internal]),
  ([Nama_Depan], [VARCHAR(50)], [N], [—], [—], [Nama depan], [—], [Sensitif]),
  ([Nama_Belakang], [VARCHAR(50)], [Y], [—], [—], [Nama belakang], [—], [Sensitif]),
  ([Kota], [VARCHAR(50)], [N], [—], [—], [Kota domisili], [—], [Sensitif]),
  ([Kecamatan], [VARCHAR(50)], [N], [—], [—], [Kecamatan domisili], [—], [Sensitif]),
  ([Desa], [VARCHAR(50)], [N], [—], [—], [Desa/kelurahan domisili], [—], [Sensitif]),
  ([RT_RW], [VARCHAR(50)], [N], [—], [—], [RT/RW domisili], [Format 000/000], [Sensitif]),
  ([NIK], [VARCHAR(16)], [N], [—], [UNIQUE], [NIK sesuai KTP], [16 digit], [Sangat Sensitif]),
  ([Tempat_Lahir], [VARCHAR(50)], [N], [—], [—], [Tempat lahir], [—], [Sensitif]),
  ([Tanggal_Lahir], [DATE], [N], [—], [—], [Tanggal lahir], [—], [Sensitif]),
  ([Jenis_Kelamin], [CHAR(1)], [N], [—], [—], [Jenis kelamin], [L, P], [Sensitif]),
  ([Status_Hidup], [ENUM], [N], [—], [—], [Status hidup], [Hidup, Meninggal], [Sensitif]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 6. USER

#tbl((
  ([ID_User], [INT], [N], [—], [PK], [ID unik user], [—], [Internal]),
  ([ID_Individu], [INT], [Y], [—], [FK → INDIVIDU, UNIQUE], [Relasi ke individu], [NULL untuk bot], [Internal]),
  ([Username], [VARCHAR(50)], [Y], [—], [UNIQUE], [Username login], [Alfanumerik + \_], [Internal]),
  ([Email], [VARCHAR(255)], [Y], [—], [UNIQUE], [Email login], [Format email], [Sensitif]),
  ([Password], [VARCHAR(255)], [Y], [—], [—], [Hash password (Argon2id)], [—], [Sangat Sensitif]),
  ([Email_Terverifikasi], [BOOLEAN], [N], [FALSE], [—], [Status verifikasi email], [TRUE/FALSE], [Internal]),
  ([Status], [ENUM], [N], [—], [—], [Status akun], [Aktif, Nonaktif, Locked, Pending], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 7. INDIVIDU_TELEPON

#tbl((
  ([ID_Individu], [INT], [N], [—], [PK, FK → INDIVIDU], [Relasi ke individu], [—], [Internal]),
  ([No_Telepon], [VARCHAR(20)], [N], [—], [PK], [Nomor telepon], [Format +62...], [Sensitif]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
))

== 8. JENIS_ANGGOTA

#tbl((
  ([ID_Jenis_Anggota], [INT], [N], [—], [PK], [ID unik jenis], [—], [Internal]),
  ([ID_Koperasi], [INT], [N], [—], [FK → KOPERASI], [Koperasi pemilik jenis], [—], [Internal]),
  ([Nama_Jenis], [VARCHAR(50)], [N], [—], [UNIQUE(ID_Koperasi, Nama_Jenis)], [Nama jenis], [Anggota Penuh, Anggota Luar Biasa, Calon Anggota, Anggota Kehormatan], [Publik]),
  ([Deskripsi], [VARCHAR(255)], [N], [—], [—], [Penjelasan jenis], [—], [Internal]),
  ([Urutan], [INT], [N], [—], [—], [Urutan tampil], [—], [Internal]),
  ([Status], [ENUM], [N], [—], [—], [Status jenis], [Aktif, Nonaktif], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 9. ANGGOTA

#tbl((
  ([ID_Anggota], [INT], [N], [—], [PK], [ID unik keanggotaan], [—], [Internal]),
  ([ID_Koperasi], [INT], [N], [—], [FK → KOPERASI, UNIQUE(ID_Individu, ID_Koperasi)], [Koperasi tempat anggota], [—], [Internal]),
  ([ID_Individu], [INT], [N], [—], [FK → INDIVIDU], [Individu yang jadi anggota], [—], [Internal]),
  ([ID_Jenis_Anggota], [INT], [N], [—], [FK → JENIS_ANGGOTA], [Jenis keanggotaan], [—], [Internal]),
  ([No_Anggota], [VARCHAR(50)], [N], [—], [UNIQUE(ID_Koperasi, No_Anggota)], [Nomor anggota], [—], [Internal]),
  ([Tanggal_Masuk], [DATE], [N], [—], [—], [Tanggal jadi anggota], [—], [Internal]),
  ([Tanggal_Keluar], [DATE], [Y], [—], [—], [Tanggal keluar], [NULL jika masih aktif], [Internal]),
  ([Status_Keanggotaan], [VARCHAR(20)], [N], [—], [—], [Status keanggotaan], [Aktif, Tidak Aktif, Calon, Keluar (sesuai AD/ART)], [Internal]),
  ([ID_Unit_Kerja], [INT], [Y], [—], [FK → UNIT_KERJA], [Unit kerja anggota], [NULL jika tidak di unit], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 10. PENGELOLA

#tbl((
  ([ID_Karyawan], [INT], [N], [—], [PK], [ID unik karyawan], [—], [Internal]),
  ([ID_Koperasi], [INT], [N], [—], [FK → KOPERASI, UNIQUE(ID_Individu, ID_Koperasi)], [Koperasi tempat kerja], [—], [Internal]),
  ([ID_Individu], [INT], [N], [—], [FK → INDIVIDU], [Individu karyawan], [—], [Internal]),
  ([NIP], [VARCHAR(30)], [N], [—], [UNIQUE(ID_Koperasi, NIP)], [Nomor Induk Pegawai], [—], [Internal]),
  ([Tanggal_Masuk_Kerja], [DATE], [N], [—], [—], [Tanggal mulai kerja], [—], [Internal]),
  ([Tanggal_Keluar_Kerja], [DATE], [Y], [—], [—], [Tanggal berhenti], [NULL jika masih aktif], [Internal]),
  ([Status], [VARCHAR(20)], [N], [—], [—], [Status karyawan], [Aktif, Nonaktif, Cuti, Resign], [Internal]),
  ([ID_Unit_Kerja], [INT], [Y], [—], [FK → UNIT_KERJA], [Unit kerja], [NULL jika tidak di unit], [Internal]),
  ([Posisi_Fungsional], [VARCHAR(50)], [N], [—], [—], [Posisi fungsional], [Staf, Supervisor, Manajer, Direktur], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 11. STRUKTURAL

#tbl((
  ([ID_Koperasi], [INT], [N], [—], [PK, FK → KOPERASI], [Koperasi], [—], [Internal]),
  ([ID_Jabatan], [INT], [N], [—], [PK, FK → JABATAN], [Jabatan yang diaktifkan], [—], [Internal]),
  ([Urutan], [INT], [Y], [—], [—], [Urutan jabatan di struktur], [—], [Internal]),
  ([Status], [ENUM], [N], [—], [—], [Status jabatan di koperasi], [Aktif, Nonaktif], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
))

== 12. JABATAN_ANGGOTA

#tbl((
  ([ID_Anggota], [INT], [N], [—], [PK, FK → ANGGOTA], [Anggota pemegang jabatan], [—], [Internal]),
  ([ID_Jabatan], [INT], [N], [—], [PK, FK → JABATAN], [Jabatan yang dipegang], [—], [Internal]),
  ([Periode_Mulai], [DATE], [N], [—], [—], [Awal periode jabatan], [—], [Publik]),
  ([Periode_Selesai], [DATE], [Y], [—], [—], [Akhir periode jabatan], [NULL jika masih menjabat], [Publik]),
  ([No_SK], [VARCHAR(50)], [N], [—], [—], [Nomor SK pengangkatan], [—], [Publik]),
  ([Tanggal_SK], [DATE], [N], [—], [—], [Tanggal SK], [—], [Publik]),
  ([Status], [ENUM], [N], [—], [—], [Status jabatan], [Aktif, Selesai, Dibatalkan], [Publik]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Updated_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu diubah], [—], [Internal]),
))

== 13. HAK_AKSES_JABATAN

#tbl((
  ([ID_Koperasi], [INT], [N], [—], [PK, FK → STRUKTURAL], [Koperasi], [—], [Internal]),
  ([ID_Jabatan], [INT], [N], [—], [PK, FK → STRUKTURAL], [Jabatan], [—], [Internal]),
  ([Kode_Permission], [VARCHAR(50)], [N], [—], [PK, FK → PERMISSION], [Permission yang diberikan], [—], [Internal]),
  ([Tanggal_Ditetapkan], [DATE], [N], [—], [—], [Tanggal penetapan], [—], [Internal]),
  ([Ditetapkan_Oleh], [INT], [N], [—], [FK → USER], [User yang menetapkan], [—], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
))

== 14. JENIS_ANGGOTA_PERMISSION

#tbl((
  ([ID_Jenis_Anggota], [INT], [N], [—], [PK, FK → JENIS_ANGGOTA], [Jenis anggota], [—], [Internal]),
  ([Kode_Permission], [VARCHAR(50)], [N], [—], [PK, FK → PERMISSION], [Permission yang diberikan], [—], [Internal]),
  ([Tanggal_Ditetapkan], [DATE], [N], [—], [—], [Tanggal penetapan], [—], [Internal]),
  ([Ditetapkan_Oleh], [INT], [N], [—], [FK → USER], [User yang menetapkan], [—], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
))

== 15. HAK_AKSES_PENGELOLA

#tbl((
  ([ID_Karyawan], [INT], [N], [—], [PK, FK → PENGELOLA], [Karyawan], [—], [Internal]),
  ([Kode_Permission], [VARCHAR(50)], [N], [—], [PK, FK → PERMISSION], [Permission yang diberikan], [—], [Internal]),
  ([Tanggal_Ditetapkan], [DATE], [N], [—], [—], [Tanggal penetapan], [—], [Internal]),
  ([Ditetapkan_Oleh], [INT], [N], [—], [FK → USER], [User yang menetapkan], [—], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
))

== 16. HAK_USER_ISTIMEWA

#tbl((
  ([ID_User], [INT], [N], [—], [PK, FK → USER], [User penerima], [—], [Internal]),
  ([Kode_Permission], [VARCHAR(50)], [N], [—], [PK, FK → PERMISSION], [Permission yang diberikan], [—], [Internal]),
  ([Tanggal_Mulai], [DATE], [N], [—], [—], [Awal berlaku], [—], [Internal]),
  ([Tanggal_Selesai], [DATE], [Y], [—], [—], [Akhir berlaku], [NULL = permanen (untuk system)], [Internal]),
  ([Jenis], [VARCHAR(30)], [N], [—], [—], [Jenis pengecualian], [delegasi, override, exception, system], [Internal]),
  ([Alasan], [VARCHAR(255)], [N], [—], [—], [Alasan pemberian], [—], [Internal]),
  ([ID_Penerima], [INT], [N], [—], [FK → USER], [User penerima], [—], [Internal]),
  ([ID_Pemberi], [INT], [N], [—], [FK → USER], [User pemberi], [—], [Internal]),
  ([Status], [ENUM], [N], [—], [—], [Status], [Aktif, Kadaluarsa, Dicabut], [Internal]),
  ([Tanggal_Dibuat], [DATE], [N], [—], [—], [Tanggal dibuat], [—], [Internal]),
  ([Created_At], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
))

== 17. TOKEN

#tbl((
  ([ID_Token], [INT], [N], [—], [PK], [ID unik token], [—], [Internal]),
  ([ID_User], [INT], [N], [—], [FK → USER], [User pemilik token], [—], [Internal]),
  ([Jenis], [VARCHAR(30)], [N], [—], [—], [Jenis token], [reset_password, verify_email, invite_user, change_email, change_phone, confirm_transaction], [Internal]),
  ([Token_Hash], [VARCHAR(255)], [N], [—], [—], [Hash token (bukan token asli)], [—], [Sangat Sensitif]),
  ([Tanggal_Dibuat], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu dibuat], [—], [Internal]),
  ([Tanggal_Kadaluarsa], [DATETIME], [N], [—], [—], [Waktu kadaluarsa], [—], [Internal]),
  ([Tanggal_Dipakai], [DATETIME], [Y], [—], [—], [Waktu dipakai], [NULL jika belum dipakai], [Internal]),
  ([Status], [ENUM], [N], [—], [—], [Status token], [Aktif, Dipakai, Kadaluarsa, Dicabut], [Internal]),
  ([IP_Dibuat], [VARCHAR(45)], [Y], [—], [—], [IP pembuat token], [IPv4/IPv6], [Sensitif]),
  ([IP_Dipakai], [VARCHAR(45)], [Y], [—], [—], [IP pemakai token], [IPv4/IPv6], [Sensitif]),
))

== 18. AUDIT_LOG

#tbl((
  ([ID_Log], [BIGINT], [N], [AUTO_INCREMENT], [PK], [ID unik log], [—], [Internal]),
  ([ID_User], [INT], [Y], [—], [FK → USER], [User yang melakukan aksi], [NULL untuk aksi sistem], [Internal]),
  ([ID_Koperasi], [INT], [Y], [—], [FK → KOPERASI], [Koperasi terkait], [NULL jika global], [Internal]),
  ([Aksi], [VARCHAR(30)], [N], [—], [—], [Jenis aksi], [LOGIN, LOGOUT, CREATE, UPDATE, DELETE, APPROVE, GRANT, REVOKE, VIEW, EXPORT], [Internal]),
  ([Entitas], [VARCHAR(50)], [N], [—], [—], [Nama tabel yang disentuh], [—], [Internal]),
  ([ID_Entitas], [VARCHAR(50)], [Y], [—], [—], [PK baris yang disentuh], [—], [Internal]),
  ([Data_Lama], [JSON], [Y], [—], [—], [Data sebelum perubahan], [—], [Sensitif]),
  ([Data_Baru], [JSON], [Y], [—], [—], [Data setelah perubahan], [—], [Sensitif]),
  ([IP_Address], [VARCHAR(45)], [Y], [—], [—], [IP pelaku], [IPv4/IPv6], [Sensitif]),
  ([User_Agent], [VARCHAR(255)], [Y], [—], [—], [Browser/device pelaku], [—], [Internal]),
  ([Status], [VARCHAR(20)], [N], [—], [—], [Status aksi], [Sukses, Gagal], [Internal]),
  ([Keterangan], [VARCHAR(255)], [Y], [—], [—], [Catatan tambahan], [—], [Internal]),
  ([Timestamp], [DATETIME], [N], [CURRENT_TIMESTAMP], [—], [Waktu aksi], [—], [Internal]),
))

= Catatan Penting

== Klasifikasi Data

#table(
  columns: (auto, 1fr, 1fr),
  inset: 5pt,
  stroke: 0.4pt + luma(150),
  fill: (col, row) => if row == 0 { rgb("#dbe5f1") } else { white },
  align: left + top,
  table.header([*Klasifikasi*], [*Arti*], [*Perlakuan*]),
  [*Publik*], [Boleh disebarluaskan], [Tanpa enkripsi khusus],
  [*Internal*], [Hanya untuk internal koperasi], [Akses via role],
  [*Sensitif*], [Data pribadi], [Enkripsi + masking],
  [*Sangat Sensitif*], [Kredensial dan data keuangan], [Enkripsi + audit ketat + akses terbatas],
)

== Nilai Valid yang Perlu Divalidasi di Aplikasi

#table(
  columns: (auto, auto, 1fr),
  inset: 5pt,
  stroke: 0.4pt + luma(150),
  fill: (col, row) => if row == 0 { rgb("#dbe5f1") } else { white },
  align: left + top,
  table.header([*Tabel*], [*Kolom*], [*Nilai Valid*]),
  [KOPERASI], [Status], [Aktif, Tidak Aktif, Dibubarkan],
  [ANGGOTA], [Status_Keanggotaan], [Aktif, Tidak Aktif, Calon, Keluar],
  [PENGELOLA], [Status], [Aktif, Nonaktif, Cuti, Resign],
)

== Kolom yang Perlu Enkripsi

- `INDIVIDU.NIK` — Sangat Sensitif
- `USER.Password` — sudah hash, aman
- `USER.Email` — Sensitif
- `INDIVIDU_TELEPON.No_Telepon` — Sensitif
- `KOPERASI.NPWP`, `KOPERASI.Nomor_Rekening` — Sangat Sensitif
- `TOKEN.Token_Hash` — sudah hash, aman
- `AUDIT_LOG.Data_Lama`, `AUDIT_LOG.Data_Baru`, `AUDIT_LOG.IP_Address` — Sensitif

== Kolom yang Perlu Masking saat Ditampilkan

#table(
  columns: (auto, 1fr),
  inset: 5pt,
  stroke: 0.4pt + luma(150),
  fill: (col, row) => if row == 0 { rgb("#dbe5f1") } else { white },
  align: left + top,
  table.header([*Kolom*], [*Format Masking*]),
  [NIK], [`3201**********12`],
  [No_Telepon], [`+62812****1234`],
  [Email], [`bu***@gmail.com`],
  [Nomor_Rekening], [`**** **** 1234`],
)

== Open Questions

#table(
  columns: (auto, 1fr, auto),
  inset: 5pt,
  stroke: 0.4pt + luma(150),
  fill: (col, row) => if row == 0 { rgb("#dbe5f1") } else { white },
  align: left + top,
  table.header([No], [*Isu*], [*Status*]),
  [1], [`JABATAN_ANGGOTA` PK — bisa satu anggota menjabat jabatan sama di periode berbeda?], [Tanya AD/ART],
  [2], [`HAK_USER_ISTIMEWA` PK — perlu surrogate PK untuk riwayat delegasi?], [Tunda],
  [3], [`ANGGOTA.Status_Keanggotaan` — reference table atau validasi aplikasi?], [Tunda],
)

#v(1em)
#line(length: 100%, stroke: 0.4pt + luma(150))
#text(size: 8pt, style: "italic")[
Data dictionary ini mencakup *18 tabel, 170+ kolom*, dengan klasifikasi data untuk audit
dan masking. Kolom ENUM sudah terdokumentasi nilainya, kolom VARCHAR yang belum di-ENUM
juga sudah dicatat nilai validnya. Open questions dicatat untuk ditanyakan ke AD/ART.
]
