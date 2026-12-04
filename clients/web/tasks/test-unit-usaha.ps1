$ErrorActionPreference = "Stop"
$port = 8791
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
  if ($null -ne $body) { $params.Body = ($body | ConvertTo-Json -Depth 8) }
  Invoke-RestMethod @params
}

try {
  for ($i = 0; $i -lt 30; $i++) {
    try { Invoke-RestMethod "$base/me" | Out-Null; break } catch { Start-Sleep -Milliseconds 100 }
  }

  $list = Invoke-Api GET "/koperasi/1/unit-usaha"
  Assert-Equal $list.success $true "unit list succeeds"
  Assert-Equal $list.data.Count 4 "seed has four units"
  $catalog = Invoke-Api GET "/koperasi/1/jenis-unit-usaha"
  Assert-Equal $catalog.data.Count 5 "catalog has five main business types"
  $toko = Invoke-Api GET "/koperasi/1/unit-usaha/4"
  Assert-Equal $toko.data.pengelola.Count 2 "one unit supports multiple managers"

  $created = Invoke-Api POST "/koperasi/1/unit-usaha" @{
    nama_unit = "Unit Produksi"
    jenis_utama = "PRODUKSI_PENGOLAHAN"
    modul_aktif = @("BUKU_KAS", "TIM_PENGELOLA", "BAHAN_BAKU")
    deskripsi = "Produksi anggota"
    alamat = "Bandung"
  }
  Assert-Equal $created.data.status "Aktif" "new unit is active"

  $duplicateFailed = $false
  try {
    Invoke-Api POST "/koperasi/1/unit-usaha" @{ nama_unit = "Unit Produksi"; jenis = "Produksi" }
  } catch {
    $duplicateFailed = $_.Exception.Response.StatusCode.value__ -eq 409
  }
  Assert-Equal $duplicateFailed $true "duplicate unit is rejected"

  $id = $created.data.id_unit_usaha
  $assigned = Invoke-Api PATCH "/koperasi/1/pengelola/7" @{ id_unit_usaha = $id; role_unit = "KEPALA_UNIT" }
  Assert-Equal $assigned.data.id_unit_usaha $id "pengelola is moved atomically"
  $tokoAfterMove = Invoke-Api GET "/koperasi/1/unit-usaha/4"
  Assert-Equal $tokoAfterMove.data.pengelola.Count 2 "moving another manager does not release the existing team"

  $payload = @{
    jenis = "Pemasukan"
    id_kategori = 1
    nominal = 125000
    tanggal_transaksi = "2026-11-08"
    metode = "Transfer"
    deskripsi = "Penjualan uji"
  }
  $headers = @{ "Idempotency-Key" = "unit-test-intent-1" }
  $first = Invoke-Api POST "/koperasi/1/unit-usaha/$id/transaksi" $payload $headers
  $replay = Invoke-Api POST "/koperasi/1/unit-usaha/$id/transaksi" $payload $headers
  Assert-Equal $first.data.id_transaksi $replay.data.id_transaksi "idempotent replay returns same transaction"

  $reusedFailed = $false
  try {
    $different = $payload.Clone(); $different.nominal = 200000
    Invoke-Api POST "/koperasi/1/unit-usaha/$id/transaksi" $different $headers
  } catch {
    $reusedFailed = $_.Exception.Response.StatusCode.value__ -eq 422
  }
  Assert-Equal $reusedFailed $true "same key with different payload is rejected"

  $reversal = Invoke-Api POST "/koperasi/1/unit-usaha/$id/transaksi/$($first.data.id_transaksi)/reversal" @{ alasan = "Uji pembalikan" } @{ "Idempotency-Key" = "unit-test-reversal-1" }
  Assert-Equal $reversal.data.status "Dibalik" "reversal preserves and marks transaction"
  $reversalReplay = Invoke-Api POST "/koperasi/1/unit-usaha/$id/transaksi/$($first.data.id_transaksi)/reversal" @{ alasan = "Uji pembalikan" } @{ "Idempotency-Key" = "unit-test-reversal-1" }
  Assert-Equal $reversalReplay.data.id_transaksi $reversal.data.id_transaksi "reversal retry replays the same result"

  $pengelolaForbidden = $false
  try {
    Invoke-Api GET "/koperasi/1/unit-usaha/5/transaksi" $null @{ Authorization = "Bearer pengelola-token" }
  } catch {
    $pengelolaForbidden = $_.Exception.Response.StatusCode.value__ -eq 403
  }
  Assert-Equal $pengelolaForbidden $true "pengelola cannot access another assigned unit"

  $fund = Invoke-Api GET "/koperasi/1/dana/ringkasan"
  $expected = $fund.data.total_simpanan_anggota.total + $fund.data.dana_operasional_unit_usaha.total - $fund.data.eliminasi_internal
  Assert-Equal $fund.data.total_dana_koperasi $expected "fund headline reconciles server-side"
  $fundBefore = Invoke-Api GET "/koperasi/1/dana/ringkasan?as_of=2026-11-02"
  $fundAfter = Invoke-Api GET "/koperasi/1/dana/ringkasan?as_of=2026-11-06"
  if ($fundBefore.data.dana_operasional_unit_usaha.total -eq $fundAfter.data.dana_operasional_unit_usaha.total) {
    throw "as_of must change the operational snapshot"
  }

  Write-Host "Unit Usaha contract assertions PASS"
} finally {
  if ($server -and !$server.HasExited) { Stop-Process -Id $server.Id -Force }
  Remove-Item Env:PORT -ErrorAction SilentlyContinue
}
