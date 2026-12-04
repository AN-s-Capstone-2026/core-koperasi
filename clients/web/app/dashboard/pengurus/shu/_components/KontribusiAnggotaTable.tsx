import type { KontribusiAnggotaShu } from "@/types/shu";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function KontribusiAnggotaTable({
  rows,
  onSelect,
}: {
  rows: KontribusiAnggotaShu[];
  onSelect: (row: KontribusiAnggotaShu, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-[20px] border border-slate-200/70 bg-white shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)]">
      <table className="min-w-[980px] w-full text-left text-sm">
        <thead className="border-b border-slate-100 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-5 py-3.5">Anggota</th>
            <th className="px-5 py-3.5 text-right">Transaksi Toko</th>
            <th className="px-5 py-3.5 text-right">Nominal transaksi</th>
            <th className="px-5 py-3.5">Terakhir</th>
            <th className="px-5 py-3.5 text-right">Setoran sukarela</th>
            <th className="px-5 py-3.5 text-right">Total sukarela</th>
            <th className="px-5 py-3.5">Setoran terakhir</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr
              key={row.id_anggota}
              className="hover:bg-[#F8FAFF] transition-colors"
            >
              <th className="px-5 py-3.5">
                <button
                  type="button"
                  onClick={(e) => onSelect(row, e.currentTarget)}
                  className="text-left font-bold text-blue-700 hover:text-[#0B1120] hover:underline cursor-pointer"
                >
                  <span className="block">{row.nama}</span>
                  <span className="font-mono text-[11px] font-normal text-slate-400">
                    {row.no_anggota}
                  </span>
                </button>
              </th>
              <td className="px-5 py-3.5 text-right text-slate-600">
                {row.transaksi_toko.jumlah_transaksi}
              </td>
              <td className="px-5 py-3.5 text-right font-mono font-medium text-[#0B1120]">
                {rupiah.format(row.transaksi_toko.total_nominal)}
              </td>
              <td className="px-5 py-3.5 text-slate-500">
                {row.transaksi_toko.transaksi_terakhir ?? "—"}
              </td>
              <td className="px-5 py-3.5 text-right text-slate-600">
                {row.simpanan_sukarela.jumlah_setoran}
              </td>
              <td className="px-5 py-3.5 text-right font-mono font-medium text-[#0B1120]">
                {rupiah.format(row.simpanan_sukarela.total_setoran)}
              </td>
              <td className="px-5 py-3.5 text-slate-500">
                {row.simpanan_sukarela.setoran_terakhir ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
