package models

type SyaratDokumenPengunduranDiri struct {
	Kode           string   `json:"kode"`
	Label          string   `json:"label"`
	Deskripsi      string   `json:"deskripsi"`
	Wajib          bool     `json:"wajib"`
	FormatDiterima []string `json:"format_diterima"`
	MaksUkuranByte int64    `json:"maks_ukuran_byte"`
}

type KetentuanPengunduranDiri struct {
	IsMock                       bool                          `json:"is_mock"`
	SumberKetentuan              string                        `json:"sumber_ketentuan"`
	CatatanMasaPemberitahuan     string                        `json:"catatan_masa_pemberitahuan"`
	CatatanPenyelesaianKewajiban string                        `json:"catatan_penyelesaian_kewajiban"`
	CatatanPencairanSimpanan     string                        `json:"catatan_pencairan_simpanan"`
	DokumenWajib                 []SyaratDokumenPengunduranDiri `json:"dokumen_wajib"`
}

type RincianKewajibanAnggota struct {
	IDKewajiban string  `json:"id_kewajiban"`
	Kategori    string  `json:"kategori"`
	Deskripsi   string  `json:"deskripsi"`
	Periode     *string `json:"periode"`
	NominalSisa int64   `json:"nominal_sisa"`
	Status      string  `json:"status"`
}

type RingkasanKeuanganPengunduranDiri struct {
	IsMock                 bool                      `json:"is_mock"`
	SimpananPokokTerbayar  int64                     `json:"simpanan_pokok_terbayar"`
	SimpananWajibTerbayar  int64                     `json:"simpanan_wajib_terbayar"`
	SaldoSimpananSukarela  int64                     `json:"saldo_simpanan_sukarela"`
	SHUBelumDiambil        *int64                    `json:"shu_belum_diambil"`
	TotalSimpananTercatat  int64                     `json:"total_simpanan_tercatat"`
	TotalTunggakanSimpanan int64                     `json:"total_tunggakan_simpanan"`
	TotalKewajibanLain     int64                     `json:"total_kewajiban_lain"`
	TotalSeluruhKewajiban  int64                     `json:"total_seluruh_kewajiban"`
	EstimasiHakBersih      int64                     `json:"estimasi_hak_bersih"`
	RincianKewajiban       []RincianKewajibanAnggota `json:"rincian_kewajiban"`
	JabatanAktif           []string                  `json:"jabatan_aktif"`
}

type BerkasPengunduranDiri struct {
	KodeDokumen  string  `json:"kode_dokumen"`
	NamaSyarat   string  `json:"nama_syarat"`
	IDDokumen    *int    `json:"id_dokumen,omitempty"`
	NamaFile     string  `json:"nama_file"`
	UkuranByte   int64   `json:"ukuran_byte"`
	MIMEType     string  `json:"mime_type"`
	DiunggahPada string  `json:"diunggah_pada"`
	URLPreview   *string `json:"url_preview,omitempty"`
}

type InfoPenyelesaianPengunduranDiri struct {
	NoBeritaAcara          *string `json:"no_berita_acara"`
	TanggalPenyelesaian    *string `json:"tanggal_penyelesaian"`
	SimpananPokok          int64   `json:"simpanan_pokok"`
	SimpananWajib          int64   `json:"simpanan_wajib"`
	SimpananSukarela       int64   `json:"simpanan_sukarela"`
	SHUBelumDiambil        int64   `json:"shu_belum_diambil"`
	TotalHakSimpanan       int64   `json:"total_hak_simpanan"`
	TotalPotonganKewajiban int64   `json:"total_potongan_kewajiban"`
	NominalPencairanBersih int64   `json:"nominal_pencairan_bersih"`
	MetodePencairan        *string `json:"metode_pencairan"`
	NoBuktiPencairan       *string `json:"no_bukti_pencairan"`
	NamaFileBuktiPencairan *string `json:"nama_file_bukti_pencairan"`
	TanggalKeluarResmi     *string `json:"tanggal_keluar_resmi"`
	CatatanBukuKoperasi    *string `json:"catatan_buku_koperasi"`
}

type PengajuanPengunduranDiri struct {
	IDPengajuan            string                           `json:"id_pengajuan"`
	IDAnggota              int                              `json:"id_anggota"`
	NoAnggota              string                           `json:"no_anggota"`
	NamaAnggota            string                           `json:"nama_anggota"`
	TanggalPengajuan       string                           `json:"tanggal_pengajuan"`
	Alasan                 string                           `json:"alasan"`
	Status                 string                           `json:"status"`
	PernyataanDisetujui    bool                             `json:"pernyataan_disetujui"`
	Dokumen                []BerkasPengunduranDiri          `json:"dokumen"`
	RingkasanKeuangan      *RingkasanKeuanganPengunduranDiri `json:"ringkasan_keuangan"`
	CatatanPengurus        *string                          `json:"catatan_pengurus"`
	AlasanPenolakan        *string                          `json:"alasan_penolakan"`
	PemberitahuanKewajiban *string                          `json:"pemberitahuan_kewajiban"`
	BeritaAcaraDibuat      bool                             `json:"berita_acara_dibuat"`
	Penyelesaian           *InfoPenyelesaianPengunduranDiri `json:"penyelesaian"`
	DiperbaruiPada         string                           `json:"diperbarui_pada"`
	IsMock                 bool                             `json:"is_mock"`
}

type KonteksPengunduranDiri struct {
	Ketentuan         KetentuanPengunduranDiri         `json:"ketentuan"`
	RingkasanKeuangan RingkasanKeuanganPengunduranDiri `json:"ringkasan_keuangan"`
	PengajuanTerkini  *PengajuanPengunduranDiri        `json:"pengajuan_terkini"`
}

type SubmitPengunduranDiriRequest struct {
	IDAnggota           *int                    `json:"id_anggota"`
	NoAnggota           string                  `json:"no_anggota"`
	TanggalPengajuan    string                  `json:"tanggal_pengajuan"`
	Alasan              string                  `json:"alasan"`
	PernyataanDisetujui bool                    `json:"pernyataan_disetujui"`
	Dokumen             []BerkasPengunduranDiri `json:"dokumen"`
}

type KewajibanPengunduranDiriRequest struct {
	PesanPemberitahuan string `json:"pesan_pemberitahuan"`
}

type BeritaAcaraPengunduranDiriRequest struct {
	NoBeritaAcara          string `json:"no_berita_acara"`
	TanggalPenyelesaian    string `json:"tanggal_penyelesaian"`
	SimpananPokok          int64  `json:"simpanan_pokok"`
	SimpananWajib          int64  `json:"simpanan_wajib"`
	SimpananSukarela       int64  `json:"simpanan_sukarela"`
	SHUBelumDiambil        int64  `json:"shu_belum_diambil"`
	TotalHakSimpanan       int64  `json:"total_hak_simpanan"`
	TotalPotonganKewajiban int64  `json:"total_potongan_kewajiban"`
	NominalPencairanBersih int64  `json:"nominal_pencairan_bersih"`
}

type SetujuiPengunduranDiriRequest struct {
	MetodePencairan        string  `json:"metode_pencairan"`
	NamaFileBuktiPencairan string  `json:"nama_file_bukti_pencairan"`
	NoBuktiPencairan       *string `json:"no_bukti_pencairan"`
	TanggalKeluarResmi     *string `json:"tanggal_keluar_resmi"`
	CatatanPengurus        *string `json:"catatan_pengurus"`
}

type TolakPengunduranDiriRequest struct {
	AlasanPenolakan string `json:"alasan_penolakan"`
}
