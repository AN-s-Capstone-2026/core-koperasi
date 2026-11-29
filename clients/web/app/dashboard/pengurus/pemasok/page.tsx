"use client";

import { FormEvent, useRef, useState } from "react";
import { Badge, Card } from "@/components/ui";
import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import {
  FullPageSpinner,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import type {
  BuatPemasokInput,
  FilterPemasok,
  Pemasok,
  UbahPemasokInput,
} from "@/types/retail";
import PemasokDialog from "./_components/PemasokDialog";
import { usePemasok } from "./_hooks/usePemasok";

export default function PemasokPage() {
  const session = usePengurusSession();
  const tenant = session.koperasiAktif?.id_koperasi ?? null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterPemasok>({ page: 1, limit: 20 });
  const [editing, setEditing] = useState<Pemasok | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const data = usePemasok(tenant, filter);

  const search = (event: FormEvent) => {
    event.preventDefault();
    setFilter((value) => ({ ...value, q: query.trim(), page: 1 }));
  };
  const close = () => {
    setEditing(null);
    trigger.current?.focus();
  };
  const create = async (value: BuatPemasokInput) => {
    const result = await data.create(value);
    if (result.ok) setNotice("Pemasok berhasil ditambahkan.");
    return result;
  };
  const update = async (id: number, value: UbahPemasokInput) => {
    const result = await data.update(id, value);
    if (result.ok)
      setNotice(
        "Pemasok berhasil diperbarui; histori pembelian tetap tersimpan.",
      );
    return result;
  };

  if (session.loading) return <FullPageSpinner />;
  const page = filter.page ?? 1;
  const pages = data.meta
    ? Math.max(1, Math.ceil(data.meta.total / data.meta.limit))
    : 1;

  return (
    <PengurusShell
      session={session}
      activeId="pemasok"
      title="Pemasok"
      subtitle={session.koperasiAktif?.koperasi.nama_koperasi}
    >
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Mitra Usaha Koperasi
          </p>
          <h2 className="mt-1 text-[20px] font-extrabold tracking-[-0.02em] text-[#0B1120]">
            Direktori pemasok
          </h2>
          <p className="mt-1 text-[13px] text-slate-500">
            Lihat identitas pemasok dan unit usaha yang pernah menggunakan
            jasanya.
          </p>
        </div>
        <button
          type="button"
          onClick={(event) => {
            trigger.current = event.currentTarget;
            setEditing("new");
          }}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-[#0B1120] px-5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)] hover:bg-[#172038] transition cursor-pointer"
        >
          Tambah pemasok
        </button>
      </Card>

      {notice && (
        <p
          role="status"
          className="rounded-[14px] border border-emerald-200/80 bg-emerald-50/90 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          {notice}
        </p>
      )}

      <form
        onSubmit={search}
        className="grid gap-3 rounded-[18px] border border-slate-200/70 bg-white p-4 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08)] sm:grid-cols-[1fr_11rem_auto]"
      >
        <label className="text-xs font-semibold text-[#0B1120]">
          Cari
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nama, alamat, telepon"
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          />
        </label>
        <label className="text-xs font-semibold text-[#0B1120]">
          Status
          <select
            value={filter.status ?? ""}
            onChange={(event) =>
              setFilter((value) => ({
                ...value,
                status: event.target.value as FilterPemasok["status"],
                page: 1,
              }))
            }
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          >
            <option value="">Semua</option>
            <option>Aktif</option>
            <option>Nonaktif</option>
          </select>
        </label>
        <button className="self-end h-10 rounded-[10px] border border-slate-200 bg-[#F8FAFC] px-5 text-xs font-semibold text-[#0B1120] hover:bg-slate-100 transition cursor-pointer">
          Cari
        </button>
      </form>

      {data.loading ? (
        <InlineSpinner label="Memuat pemasok..." />
      ) : data.error ? (
        <p
          role="alert"
          className="rounded-[16px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          {data.error}
        </p>
      ) : data.items.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada pemasok yang cocok.
        </div>
      ) : (
        <Card padded={false} className="max-w-full [contain:layout_paint] overflow-x-auto">
          <table className="w-[820px] min-w-full table-fixed text-left text-sm">
            <thead className="border-b border-slate-100 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-44 px-5 py-3.5">Nama</th>
                <th className="w-44 px-5 py-3.5">Kontak</th>
                <th className="w-64 px-5 py-3.5">Unit pengguna</th>
                <th className="w-28 px-5 py-3.5">Status</th>
                <th className="w-20 px-5 py-3.5">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((item) => (
                <tr
                  key={item.id_pemasok}
                  className="hover:bg-[#F8FAFF] transition-colors"
                >
                  <td className="px-5 py-4 font-bold text-[#0B1120]">
                    {item.nama}
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-slate-700">{item.alamat ?? "—"}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.nomor_telepon ?? "Tanpa telepon"}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    {item.unit_usaha.length > 0 ? (
                      <ul className="flex flex-wrap gap-1.5">
                        {item.unit_usaha.map((unit) => (
                          <li key={unit.id_unit_usaha}>
                            <Badge variant="success">{unit.nama_unit}</Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Belum dipakai unit usaha
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <Badge
                      variant={item.status === "Aktif" ? "success" : "neutral"}
                      dot
                    >
                      {item.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-4">
                    <button
                      type="button"
                      onClick={(event) => {
                        trigger.current = event.currentTarget;
                        setEditing(item);
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Halaman {page} dari {pages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() =>
                setFilter((value) => ({ ...value, page: page - 1 }))
              }
              className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            <button
              disabled={page >= pages}
              onClick={() =>
                setFilter((value) => ({ ...value, page: page + 1 }))
              }
              className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </nav>
      )}

      {editing !== null && (
        <PemasokDialog
          key={editing === "new" ? "new" : editing.id_pemasok}
          item={editing === "new" ? null : editing}
          acting={data.acting}
          onClose={close}
          onCreate={create}
          onUpdate={update}
        />
      )}
    </PengurusShell>
  );
}
