# Endpoint yang Dibutuhkan — Template Hak Akses Pengelola

> Konsumen: `clients/web`. Dokumen ini adalah kontrak backend yang dibutuhkan; implementasi saat ini hanya frontend dan mock.

## Aturan

- Format respons: `{ "success": true, "data": ... }` atau `{ "success": false, "error": { "code", "message", "details" } }`.
- Template `SYSTEM` berlaku global, immutable, dan dapat diduplikasi. Template `CUSTOM` hanya terlihat dalam satu koperasi.
- Pengelola hanya memiliki satu unit aktif dan satu template aktif. Scope unit selalu divalidasi backend.
- Mutasi membutuhkan `Idempotency-Key`. Key sama + payload berbeda menghasilkan `422 IDEMPOTENCY_KEY_REUSED`; request in-flight menghasilkan `409 REQUEST_IN_PROGRESS`.

## Endpoint

| ID | Method & path | Auth | Kegunaan |
|---|---|---|---|
| A1 | `GET /permissions/pengelola` | Pengurus | Katalog permission assignable |
| A2 | `GET /koperasi/:idKoperasi/access-templates` | `access_template.view` | Template sistem + custom koperasi |
| A3 | `POST /koperasi/:idKoperasi/access-templates` | `access_template.create` | Buat/duplikasi template custom |
| A4 | `GET /koperasi/:idKoperasi/access-templates/:idTemplate` | `access_template.view` | Detail template |
| A5 | `PATCH /koperasi/:idKoperasi/access-templates/:idTemplate` | `access_template.update` | Ubah template custom |
| A6 | `DELETE /koperasi/:idKoperasi/access-templates/:idTemplate` | `access_template.delete` | Hapus template custom tak terpakai |
| A7 | `PATCH /koperasi/:idKoperasi/pengelola/:idPengelola/access-template` | `unit.manager.assign` | Ganti template tanpa mengubah unit |
| A8 | `GET /me/pengelola` | Pengelola login | Context unit, template, permission efektif |

## Bentuk Template

```json
{
  "id_template": "system:petugas-operasional",
  "id_koperasi": null,
  "code": "PETUGAS_OPERASIONAL",
  "name": "Petugas Operasional",
  "description": "Pencatatan transaksi harian unit.",
  "source": "SYSTEM",
  "is_editable": false,
  "is_deletable": false,
  "permissions": ["unit.view", "unit.transaction.view", "unit.transaction.create"],
  "assigned_manager_count": 2,
  "created_at": "2026-11-22T00:00:00Z",
  "updated_at": "2026-11-22T00:00:00Z"
}
```

## Mutasi

### A3

```json
{ "name": "Admin Toko", "description": "Administrasi khusus toko", "permissions": ["unit.view", "supplier.view"], "duplicate_from": "system:administrasi-unit" }
```

`duplicate_from` opsional dan hanya menyalin permission; assignment tidak disalin.

### A5

Partial update. Template system menghasilkan `403 SYSTEM_TEMPLATE_IMMUTABLE`.

### A6

Template yang masih dipakai menghasilkan `409 TEMPLATE_IN_USE` dengan `details.assigned_manager_count`. Tidak ada force-delete.

### A7

```json
{ "id_template": "custom:3:admin-toko" }
```

Template tenant lain diperlakukan sebagai `404 ACCESS_TEMPLATE_NOT_FOUND`. Response assignment mempertahankan `id_unit_usaha` lama.

## A8 Context

```json
{
  "success": true,
  "data": {
    "id_pengelola": 8,
    "id_koperasi": 3,
    "nama_koperasi": "Koperasi Sejahtera",
    "status": "Aktif",
    "unit_usaha": {
      "id_unit_usaha": 4,
      "nama_unit": "Unit Toko",
      "jenis_label": "Toko / Barang",
      "alamat": "Jl. Merdeka 10",
      "status": "Aktif",
      "modul_aktif": ["BUKU_KAS", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS"]
    },
    "access_template": { "id_template": "system:petugas-operasional", "code": "PETUGAS_OPERASIONAL", "name": "Petugas Operasional", "source": "SYSTEM" },
    "permissions": ["unit.view", "unit.transaction.view", "unit.transaction.create"]
  }
}
```

A8 tidak menerima ID unit dari klien. `unit_usaha: null` digunakan bila belum ditugaskan.

## Error Codes

`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `ACCESS_TEMPLATE_NOT_FOUND`, `SYSTEM_TEMPLATE_IMMUTABLE`, `TEMPLATE_IN_USE`, `PENGELOLA_NOT_FOUND`, `PENGELOLA_NONAKTIF`, `IDEMPOTENCY_KEY_REUSED`, `REQUEST_IN_PROGRESS`.
