$ErrorActionPreference = "Stop"
$port = 8792
$env:PORT = "$port"
$base = "http://localhost:$port"
$server = Start-Process -FilePath "node" -ArgumentList "mock/mock-api.mjs" -WorkingDirectory (Split-Path $PSScriptRoot) -PassThru -WindowStyle Hidden

function Assert-Equal($actual, $expected, $message) {
  if ($actual -ne $expected) {
    throw "$message (expected=$expected, actual=$actual)"
  }
}

function Invoke-Api($method, $path, $body = $null, $headers = @{}) {
  $params = @{
    Method = $method
    Uri = "$base$path"
    Headers = $headers
    ContentType = "application/json"
  }
  if ($null -ne $body) { $params.Body = ($body | ConvertTo-Json -Depth 12) }
  Invoke-RestMethod @params
}

try {
  for ($i = 0; $i -lt 30; $i++) {
    try { Invoke-RestMethod "$base/me" | Out-Null; break } catch { Start-Sleep -Milliseconds 100 }
  }

  $initial = Invoke-Api GET "/koperasi/1/unit-usaha/4/barang?page=1&limit=1"
  Assert-Equal $initial.success $true "product list succeeds"
  Assert-Equal $initial.data.Count 1 "product list honors pagination"
  if ($initial.meta.total -lt 2) { throw "product seed should contain at least two rows" }

  $created = Invoke-Api POST "/koperasi/1/unit-usaha/4/barang" @{
    kode_barang = "BRG-TEST-001"
    nama_barang = "Produk Kontrak Retail"
    merek = "Merek Uji"
    jenis = "Makanan"
    varian = "Original"
    ukuran = "100 gram"
    satuan = "bungkus"
    harga_jual_aktif = 5000
  }
  Assert-Equal $created.data.status "Aktif" "new product is active"
  Assert-Equal $created.data.stok_saat_ini 0 "new product starts at zero stock"

  $duplicateFailed = $false
  try {
    Invoke-Api POST "/koperasi/1/unit-usaha/4/barang" @{
      kode_barang = " brg-test-001 "
      nama_barang = "Duplikat"
      satuan = "pcs"
    }
  } catch {
    $duplicateFailed = $_.Exception.Response.StatusCode.value__ -eq 409
  }
  Assert-Equal $duplicateFailed $true "product code is unique per unit"

  $stockMutationFailed = $false
  try {
    Invoke-Api PATCH "/koperasi/1/unit-usaha/4/barang/$($created.data.id_barang)" @{
      stok_saat_ini = 999
    }
  } catch {
    $stockMutationFailed = $_.Exception.Response.StatusCode.value__ -eq 400
  }
  Assert-Equal $stockMutationFailed $true "catalog update cannot mutate stock"

  $updated = Invoke-Api PATCH "/koperasi/1/unit-usaha/4/barang/$($created.data.id_barang)" @{
    harga_jual_aktif = 5500
    status = "Nonaktif"
  }
  Assert-Equal $updated.data.harga_jual_aktif 5500 "selling price is updated"
  Assert-Equal $updated.data.status "Nonaktif" "product can be deactivated"

  $forbidden = $false
  try {
    Invoke-Api GET "/koperasi/1/unit-usaha/5/barang" $null @{ Authorization = "Bearer pengelola-token" }
  } catch {
    $forbidden = $_.Exception.Response.StatusCode.value__ -eq 403
  }
  Assert-Equal $forbidden $true "pengelola cannot read another unit catalog"

  $supplier = Invoke-Api POST "/koperasi/1/pemasok" @{
    nama = "Grosir Kontrak"
    alamat = "Bandung"
    nomor_telepon = "08123456789"
  }
  Assert-Equal $supplier.data.status "Aktif" "new supplier is active"

  $supplierPurchase = Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" @{
    tanggal_pembelian = "2026-11-11"
    id_pemasok = $supplier.data.id_pemasok
    nama_pemasok = $supplier.data.nama
    nomor_faktur = "INV-SUPPLIER-USAGE"
    items = @(@{ id_barang = 1; jumlah = 1; harga_beli_per_unit = 3000; harga_jual_baru = $null })
  } @{ "Idempotency-Key" = "retail-supplier-usage" }
  Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian/$($supplierPurchase.data.id_pembelian)/reversal" @{ alasan = "Kembalikan stok uji pemasok" } @{ "Idempotency-Key" = "retail-supplier-usage-reversal" } | Out-Null

  $suppliers = Invoke-Api GET "/koperasi/1/pemasok?q=kontrak&status=Aktif&page=1&limit=20"
  Assert-Equal $suppliers.data.Count 1 "supplier filters are server-side"
  Assert-Equal $suppliers.data[0].id_pemasok $supplier.data.id_pemasok "created supplier appears in list"
  Assert-Equal $suppliers.data[0].unit_usaha.Count 1 "supplier shows units from purchase history"
  Assert-Equal $suppliers.data[0].unit_usaha[0].nama_unit "Unit Toko" "supplier usage exposes unit name"

  $supplierUpdated = Invoke-Api PATCH "/koperasi/1/pemasok/$($supplier.data.id_pemasok)" @{
    status = "Nonaktif"
  }
  Assert-Equal $supplierUpdated.data.status "Nonaktif" "supplier can be deactivated"

  $beforeProduct = Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1"
  $beforeCash = Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4"
  $purchasePayload = @{
    tanggal_pembelian = "2026-11-12"
    nama_pemasok = "Pemasok Bebas"
    nomor_faktur = "INV-ATOMIC-001"
    items = @(
      @{ id_barang = 1; jumlah = 2; harga_beli_per_unit = 3000; harga_jual_baru = 3750 },
      @{ id_barang = 2; jumlah = 3; harga_beli_per_unit = 5000; harga_jual_baru = $null }
    )
  }
  $purchaseHeaders = @{ "Idempotency-Key" = "retail-purchase-1" }
  $purchase = Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" $purchasePayload $purchaseHeaders
  Assert-Equal $purchase.data.total_pembelian 21000 "purchase total is server-calculated"
  Assert-Equal $purchase.data.items.Count 2 "purchase preserves item details"
  Assert-Equal $purchase.data.baris_buku_kas.kredit 21000 "purchase creates cashbook credit"

  $purchaseReplay = Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" $purchasePayload $purchaseHeaders
  Assert-Equal $purchaseReplay.data.id_pembelian $purchase.data.id_pembelian "purchase retry replays one result"

  $afterProduct = Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1"
  Assert-Equal $afterProduct.data.stok_saat_ini ($beforeProduct.data.stok_saat_ini + 2) "purchase increases product stock once"
  Assert-Equal $afterProduct.data.harga_jual_aktif 3750 "optional selling price updates catalog"
  $afterCash = Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4"
  Assert-Equal $afterCash.data.saldo_sekarang ($beforeCash.data.saldo_sekarang - 21000) "purchase decreases cash balance"

  $reusedFailed = $false
  try {
    $changedPayload = $purchasePayload.Clone()
    $changedPayload.nomor_faktur = "INV-ATOMIC-CHANGED"
    Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" $changedPayload $purchaseHeaders
  } catch {
    $reusedFailed = $_.Exception.Response.StatusCode.value__ -eq 422
  }
  Assert-Equal $reusedFailed $true "purchase key rejects a changed payload"

  $duplicateFailed = $false
  try {
    Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" $purchasePayload @{ "Idempotency-Key" = "retail-purchase-duplicate" }
  } catch {
    $duplicateFailed = $_.Exception.Response.StatusCode.value__ -eq 409
  }
  Assert-Equal $duplicateFailed $true "duplicate non-empty supplier invoice is rejected"

  $stockBeforeRejected = (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini
  $cashBeforeRejected = (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang
  $insufficientFailed = $false
  try {
    Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" @{
      tanggal_pembelian = "2026-11-12"
      nama_pemasok = "Pemasok Besar"
      nomor_faktur = "INV-TOO-LARGE"
      items = @(@{ id_barang = 1; jumlah = 1; harga_beli_per_unit = 999999999; harga_jual_baru = $null })
    } @{ "Idempotency-Key" = "retail-purchase-insufficient" }
  } catch {
    $insufficientFailed = $_.Exception.Response.StatusCode.value__ -eq 409
  }
  Assert-Equal $insufficientFailed $true "insufficient cash rejects purchase"
  Assert-Equal (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini $stockBeforeRejected "rejected purchase leaves stock unchanged"
  Assert-Equal (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang $cashBeforeRejected "rejected purchase leaves cash unchanged"

  $movements = Invoke-Api GET "/koperasi/1/unit-usaha/4/stok/mutasi?id_barang=1&jenis=Pembelian"
  if ($movements.data.Count -lt 1) { throw "purchase should create a stock movement" }
  Assert-Equal $movements.data[0].jumlah_masuk 2 "stock movement records incoming quantity"

  $reversal = Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian/$($purchase.data.id_pembelian)/reversal" @{ alasan = "Uji reversal atomik" } @{ "Idempotency-Key" = "retail-purchase-reversal-1" }
  Assert-Equal $reversal.data.status "Dibalik" "purchase reversal preserves and marks original"
  Assert-Equal (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini $beforeProduct.data.stok_saat_ini "reversal restores product stock"
  Assert-Equal (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang $beforeCash.data.saldo_sekarang "reversal restores cash balance"

  $reversalReplay = Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian/$($purchase.data.id_pembelian)/reversal" @{ alasan = "Uji reversal atomik" } @{ "Idempotency-Key" = "retail-purchase-reversal-1" }
  Assert-Equal $reversalReplay.data.id_pembelian $reversal.data.id_pembelian "reversal retry replays one result"

  $saleStockBefore = (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini
  $saleCashBefore = (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang
  $salePayload = @{
    tanggal_penjualan = "2026-11-13"
    metode = "Tunai"
    referensi_eksternal = "POS-001"
    items = @(@{ id_barang = 1; jumlah = 2; harga_jual_per_unit = 4000 })
  }
  $saleHeaders = @{ "Idempotency-Key" = "retail-sale-1" }
  $sale = Invoke-Api POST "/koperasi/1/unit-usaha/4/penjualan" $salePayload $saleHeaders
  Assert-Equal $sale.data.total_penjualan 8000 "sale total is server-calculated"
  Assert-Equal $sale.data.total_hpp 6000 "sale captures moving-average HPP"
  Assert-Equal $sale.data.laba 2000 "sale returns historical profit"
  Assert-Equal $sale.data.baris_buku_kas.debit 8000 "sale creates cashbook debit"
  Assert-Equal (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini ($saleStockBefore - 2) "sale decreases stock"
  Assert-Equal (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang ($saleCashBefore + 8000) "sale increases cash balance"

  $saleReplay = Invoke-Api POST "/koperasi/1/unit-usaha/4/penjualan" $salePayload $saleHeaders
  Assert-Equal $saleReplay.data.id_penjualan $sale.data.id_penjualan "sale retry replays one result"

  $saleStockRejected = (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini
  $saleCashRejected = (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang
  $saleRejected = $false
  try {
    Invoke-Api POST "/koperasi/1/unit-usaha/4/penjualan" @{
      tanggal_penjualan = "2026-11-13"; metode = "Tunai"
      items = @(@{ id_barang = 1; jumlah = 99999; harga_jual_per_unit = 4000 })
    } @{ "Idempotency-Key" = "retail-sale-insufficient" }
  } catch { $saleRejected = $_.Exception.Response.StatusCode.value__ -eq 409 }
  Assert-Equal $saleRejected $true "insufficient stock rejects sale"
  Assert-Equal (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini $saleStockRejected "rejected sale leaves stock unchanged"
  Assert-Equal (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang $saleCashRejected "rejected sale leaves cash unchanged"

  $laterPurchase = Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian" @{
    tanggal_pembelian = "2026-11-13"; nama_pemasok = "Harga Baru"; nomor_faktur = "INV-HPP-LATER"
    items = @(@{ id_barang = 1; jumlah = 2; harga_beli_per_unit = 5000; harga_jual_baru = $null })
  } @{ "Idempotency-Key" = "retail-hpp-later" }
  $saleDetail = Invoke-Api GET "/koperasi/1/unit-usaha/4/penjualan/$($sale.data.id_penjualan)"
  Assert-Equal $saleDetail.data.total_hpp 6000 "later purchase does not rewrite historical HPP"
  Assert-Equal $saleDetail.data.laba 2000 "later purchase does not rewrite historical profit"
  Invoke-Api POST "/koperasi/1/unit-usaha/4/pembelian/$($laterPurchase.data.id_pembelian)/reversal" @{ alasan = "Kembalikan skenario HPP" } @{ "Idempotency-Key" = "retail-hpp-later-reversal" } | Out-Null

  $saleReversal = Invoke-Api POST "/koperasi/1/unit-usaha/4/penjualan/$($sale.data.id_penjualan)/reversal" @{ alasan = "Uji reversal penjualan" } @{ "Idempotency-Key" = "retail-sale-reversal-1" }
  Assert-Equal $saleReversal.data.status "Dibalik" "sale reversal preserves and marks original"
  Assert-Equal (Invoke-Api GET "/koperasi/1/unit-usaha/4/barang/1").data.stok_saat_ini $saleStockBefore "sale reversal restores stock"
  Assert-Equal (Invoke-Api GET "/koperasi/1/buku-kas/ringkasan?id_unit_usaha=4").data.saldo_sekarang $saleCashBefore "sale reversal restores cash"

  $categories = Invoke-Api GET "/koperasi/1/unit-usaha/kategori-transaksi"
  if (($categories.data | Where-Object { $_.nama -match "Simpanan" }).Count -ne 0) { throw "cashbook manual categories must exclude savings" }
  $actors = Invoke-Api GET "/koperasi/1/buku-kas/pelaku?id_unit_usaha=4"
  Assert-Equal $actors.data[0].nama "Budi Santoso" "cashbook actor options expose names"
  $manualCash = Invoke-Api POST "/koperasi/1/unit-usaha/4/transaksi" @{
    jenis = "Pengeluaran"; id_kategori = 4; nominal = 125000
    tanggal_transaksi = "2026-11-13"; metode = "Transfer"
    referensi_eksternal = "MANUAL-CASH-001"; deskripsi = "Biaya operasional manual"
  } @{ "Idempotency-Key" = "manual-cash-1" }
  $manualRows = Invoke-Api GET "/koperasi/1/buku-kas?id_unit_usaha=4&q=$($manualCash.data.no_referensi)"
  Assert-Equal $manualRows.data.Count 1 "manual unit transaction appears in cashbook"
  Assert-Equal $manualRows.data[0].kredit 125000 "manual expense creates cashbook credit"
  Assert-Equal $manualRows.data[0].sumber.jenis "Transaksi Unit" "manual cash row keeps an explicit source type"

  Write-Host "Retail purchase, sale, stock, HPP, and cashbook contract assertions PASS"
} finally {
  if ($server -and !$server.HasExited) { Stop-Process -Id $server.Id -Force }
  Remove-Item Env:PORT -ErrorAction SilentlyContinue
}
