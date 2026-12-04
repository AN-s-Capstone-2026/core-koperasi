export function milikKoperasi(item, idKoperasi) {
  return Number(item?.id_koperasi) === Number(idKoperasi);
}

export function filterMilikKoperasi(items, idKoperasi) {
  return items.filter((item) => milikKoperasi(item, idKoperasi));
}
