import type { Pembelian, Penjualan } from "../types/retail";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatRp(value: number): string {
  return escapeHtml(rupiah.format(Number.isFinite(value) ? value : 0));
}

function sanitasiNamaFile(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "nota";
}

function baseHtml(title: string, body: string): string {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", Georgia, serif; color: #000; background: #fff; margin: 0; padding: 24px; line-height: 1.4; }
  .sheet { max-width: 720px; margin: 0 auto; border: 1px solid #000; padding: 24px; }
  .header { border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
  .title { margin: 0; font-size: 20px; font-weight: bold; }
  .subtitle { margin: 2px 0 0; font-size: 13px; }
  .ref { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; font-weight: bold; text-align: right; }
  .status { font-size: 12px; border: 1px solid #000; padding: 2px 8px; display: inline-block; margin-top: 4px; }
  .meta { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
  .meta td { padding: 3px 6px 3px 0; vertical-align: top; }
  .meta td.label { width: 150px; font-weight: bold; }
  table.items { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  table.items th, table.items td { border: 1px solid #000; padding: 6px 8px; }
  table.items th { text-align: left; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .total-row th, .total-row td { font-weight: bold; border-top: 2px solid #000; }
  .reversal { border: 1px solid #000; padding: 10px 12px; margin-top: 16px; font-size: 12px; }
  .footer { margin-top: 24px; padding-top: 10px; border-top: 1px dashed #000; font-size: 11px; display: flex; justify-content: space-between; gap: 12px; }
  .actions { max-width: 720px; margin: 12px auto 0; display: flex; justify-content: flex-end; gap: 8px; }
  .actions button { border: 1px solid #000; background: #fff; color: #000; padding: 6px 14px; font-family: inherit; font-size: 13px; cursor: pointer; }
  @media print {
    body { padding: 0; }
    .sheet { border: none; max-width: none; padding: 12px; }
    .actions { display: none; }
  }
</style>
</head>
<body>
${body}
<div class="actions">
  <button type="button" onclick="window.print()">Cetak / Simpan PDF</button>
</div>
</body>
</html>`;
}

export function namaFileNota(prefix: "nota-pembelian" | "nota-penjualan", noReferensi: string): string {
  return `${prefix}-${sanitasiNamaFile(noReferensi)}.html`;
}

export function bangunHtmlNotaPembelian(
  item: Pembelian,
  options: { namaKoperasi?: string } = {},
): string {
  const rows = (item.items ?? [])
    .map(
      (detail, idx) => `<tr>
        <td class="num">${idx + 1}</td>
        <td><strong>${escapeHtml(detail.barang.nama_barang)}</strong><br/><span style="font-size:11px">${escapeHtml(detail.barang.kode_barang)}</span></td>
        <td class="num">${escapeHtml(detail.jumlah)}</td>
        <td class="num">${formatRp(detail.harga_beli_per_unit)}</td>
        <td class="num">${formatRp(detail.subtotal)}</td>
      </tr>`,
    )
    .join("");

  const pembalikan = item.pembalikan
    ? `<div class="reversal">
        <strong>Catatan Pembalikan:</strong> ${escapeHtml(item.pembalikan.no_referensi ?? "")}<br/>
        Alasan: ${escapeHtml(item.pembalikan.alasan ?? "—")}<br/>
        Oleh: ${escapeHtml(item.pembalikan.dibalik_oleh?.nama ?? "—")}${item.pembalikan.dibalik_pada ? ` (${escapeHtml(item.pembalikan.dibalik_pada)})` : ""}
      </div>`
    : "";

  const koperasi = options.namaKoperasi ? `<p class="subtitle">${escapeHtml(options.namaKoperasi)}</p>` : "";
  const body = `<article class="sheet">
    <header class="header">
      <div>
        <h1 class="title">NOTA PEMBELIAN STOK</h1>
        ${koperasi}
        <p class="subtitle">Unit: ${escapeHtml(item.unit?.nama_unit ?? "—")}</p>
      </div>
      <div>
        <div class="ref">${escapeHtml(item.no_referensi)}</div>
        <div style="text-align:right"><span class="status">${escapeHtml(item.status)}</span></div>
      </div>
    </header>
    <table class="meta">
      <tr><td class="label">Tanggal</td><td>: ${escapeHtml(item.tanggal_pembelian)}</td></tr>
      <tr><td class="label">Pemasok</td><td>: ${escapeHtml(item.pemasok?.nama ?? "—")}</td></tr>
      <tr><td class="label">Nomor Faktur</td><td>: ${escapeHtml(item.nomor_faktur ?? "—")}</td></tr>
      <tr><td class="label">Dicatat Oleh</td><td>: ${escapeHtml(item.dicatat_oleh?.nama ?? "—")}${item.dicatat_oleh?.peran ? ` (${escapeHtml(item.dicatat_oleh.peran)})` : ""}</td></tr>
    </table>
    <table class="items">
      <thead>
        <tr>
          <th class="num" style="width:40px">No.</th>
          <th>Barang</th>
          <th class="num" style="width:70px">Qty</th>
          <th class="num" style="width:130px">Harga Beli</th>
          <th class="num" style="width:140px">Subtotal</th>
        </tr>
      </thead>
      <tbody>${rows || `<tr><td colspan="5" style="text-align:center">Tidak ada rincian barang.</td></tr>`}</tbody>
      <tfoot>
        <tr class="total-row">
          <th colspan="4" class="num">TOTAL PEMBELIAN</th>
          <td class="num">${formatRp(item.total_pembelian)}</td>
        </tr>
      </tfoot>
    </table>
    ${pembalikan}
    <footer class="footer">
      <span>Dokumen dibuat dari sistem Core Koperasi.</span>
      <span>Waktu catat: ${escapeHtml(item.created_at ?? "—")}</span>
    </footer>
  </article>`;

  return baseHtml(`Nota Pembelian ${item.no_referensi}`, body);
}

export function bangunHtmlNotaPenjualan(
  item: Penjualan,
  options: { namaKoperasi?: string } = {},
): string {
  const rows = (item.items ?? [])
    .map(
      (detail, idx) => `<tr>
        <td class="num">${idx + 1}</td>
        <td><strong>${escapeHtml(detail.barang.nama_barang)}</strong><br/><span style="font-size:11px">${escapeHtml(detail.barang.kode_barang)}</span></td>
        <td class="num">${escapeHtml(detail.jumlah)}</td>
        <td class="num">${formatRp(detail.harga_jual_per_unit)}</td>
        <td class="num">${formatRp(detail.subtotal)}</td>
      </tr>`,
    )
    .join("");

  const pelanggan =
    item.pelanggan.jenis === "Anggota"
      ? `${item.pelanggan.nama ?? "Anggota"}${item.pelanggan.no_anggota ? ` (${item.pelanggan.no_anggota})` : ""}`
      : "Pelanggan Umum";

  const pembalikan = item.pembalikan
    ? `<div class="reversal">
        <strong>Catatan Pembalikan:</strong> ${escapeHtml(item.pembalikan.no_referensi ?? "")}<br/>
        Alasan: ${escapeHtml(item.pembalikan.alasan ?? "—")}<br/>
        Oleh: ${escapeHtml(item.pembalikan.dibalik_oleh?.nama ?? "—")}${item.pembalikan.dibalik_pada ? ` (${escapeHtml(item.pembalikan.dibalik_pada)})` : ""}
      </div>`
    : "";

  const koperasi = options.namaKoperasi ? `<p class="subtitle">${escapeHtml(options.namaKoperasi)}</p>` : "";
  const body = `<article class="sheet">
    <header class="header">
      <div>
        <h1 class="title">NOTA PENJUALAN</h1>
        ${koperasi}
        <p class="subtitle">Unit: ${escapeHtml(item.unit?.nama_unit ?? "—")}</p>
      </div>
      <div>
        <div class="ref">${escapeHtml(item.no_referensi)}</div>
        <div style="text-align:right"><span class="status">${escapeHtml(item.status)}</span></div>
      </div>
    </header>
    <table class="meta">
      <tr><td class="label">Tanggal</td><td>: ${escapeHtml(item.tanggal_penjualan)}</td></tr>
      <tr><td class="label">Pelanggan</td><td>: ${escapeHtml(pelanggan)}</td></tr>
      <tr><td class="label">Metode Bayar</td><td>: ${escapeHtml(item.metode)}</td></tr>
      ${item.referensi_eksternal ? `<tr><td class="label">Referensi Eksternal</td><td>: ${escapeHtml(item.referensi_eksternal)}</td></tr>` : ""}
      <tr><td class="label">Kasir / Pencatat</td><td>: ${escapeHtml(item.dicatat_oleh?.nama ?? "—")}${item.dicatat_oleh?.peran ? ` (${escapeHtml(item.dicatat_oleh.peran)})` : ""}</td></tr>
    </table>
    <table class="items">
      <thead>
        <tr>
          <th class="num" style="width:40px">No.</th>
          <th>Barang</th>
          <th class="num" style="width:70px">Qty</th>
          <th class="num" style="width:130px">Harga Satuan</th>
          <th class="num" style="width:140px">Subtotal</th>
        </tr>
      </thead>
      <tbody>${rows || `<tr><td colspan="5" style="text-align:center">Tidak ada rincian barang.</td></tr>`}</tbody>
      <tfoot>
        <tr class="total-row">
          <th colspan="4" class="num">TOTAL PENJUALAN</th>
          <td class="num">${formatRp(item.total_penjualan)}</td>
        </tr>
      </tfoot>
    </table>
    ${pembalikan}
    <footer class="footer">
      <span>Terima kasih telah berbelanja di koperasi.</span>
      <span>Waktu catat: ${escapeHtml(item.created_at ?? "—")}</span>
    </footer>
  </article>`;

  return baseHtml(`Nota Penjualan ${item.no_referensi}`, body);
}

/**
 * Mengunduh nota sebagai file HTML mandiri siap buka dan simpan ke PDF.
 */
export function unduhNotaHtml(html: string, filename: string): void {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Mencetak nota melalui iframe tersembunyi agar tidak merusak tampilan halaman utama
 * dan tetap bekerja walau pop-up diblokir browser.
 */
export function cetakNotaHtml(html: string): boolean {
  if (typeof document === "undefined") return false;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => iframe.remove(), 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };
  iframe.srcdoc = html;
  return true;
}
