import type { PenghasilanUnitShu } from "@/types/shu";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function PenghasilanUnitTable({
  rows,
}: {
  rows: PenghasilanUnitShu[];
}) {
  return (
    <section aria-labelledby="penghasilan-unit" className="space-y-3">
      <h2
        id="penghasilan-unit"
        className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]"
      >
        Penghasilan per Toko
      </h2>
      {rows.length === 0 ? (
        <p className="rounded-[20px] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada unit Toko atau transaksi pada periode ini.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[20px] border border-slate-200/70 bg-white shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)]">
          <table className="min-w-[760px] w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Toko</th>
                <th className="px-5 py-3.5 text-right">Transaksi</th>
                <th className="px-5 py-3.5 text-right">Pendapatan</th>
                <th className="px-5 py-3.5 text-right">HPP</th>
                <th className="px-5 py-3.5 text-right">Beban</th>
                <th className="px-5 py-3.5 text-right">Bersih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr
                  key={row.id_unit_usaha}
                  className="hover:bg-[#F8FAFF] transition-colors"
                >
                  <th className="px-5 py-3.5 font-semibold text-[#0B1120]">
                    {row.nama_unit}
                  </th>
                  <td className="px-5 py-3.5 text-right text-slate-600">
                    {row.jumlah_transaksi}
                  </td>
                  {[
                    row.total_pendapatan,
                    row.total_hpp,
                    row.total_beban,
                    row.penghasilan_bersih,
                  ].map((value, i) => (
                    <td
                      key={i}
                      className={`px-5 py-3.5 text-right font-mono ${
                        value < 0 ? "text-rose-700 font-semibold" : "text-[#0B1120]"
                      }`}
                    >
                      {rupiah.format(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
