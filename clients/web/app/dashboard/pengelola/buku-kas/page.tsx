"use client";
import BukuKasWorkspace from "@/app/dashboard/pengurus/buku-kas/_components/BukuKasWorkspace";
import PengelolaRoute from "../_components/PengelolaRoute";
import { usePengelolaSession } from "../_hooks/usePengelolaSession";
export default function BukuKasPengelolaPage() { const session = usePengelolaSession(); const context = session.context; const unit = context?.unit_usaha; return <PengelolaRoute session={session} activeId="buku-kas" title="Buku Kas" permission="unit.cashbook.view" module="BUKU_KAS">{context && unit && <BukuKasWorkspace idKoperasi={context.id_koperasi} idUnit={unit.id_unit_usaha} lockUnit canCreate={false} canExport={session.can("unit.cashbook.export")} />}</PengelolaRoute>; }
