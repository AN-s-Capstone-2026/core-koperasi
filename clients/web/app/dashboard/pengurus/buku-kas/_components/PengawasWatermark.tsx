export default function PengawasWatermark({ text }: { text: string }) {
  return <div aria-label="Mode baca saja Pengawas" className="border border-amber-300 bg-amber-50 px-4 py-3 text-center text-xs font-bold tracking-[0.25em] text-amber-900">{text}</div>;
}
