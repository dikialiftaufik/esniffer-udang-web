/** Model paginasi tabel (murni tanpa React), dipakai tabel dashboard dan daftar Kelompok. */

/** Nomor halaman dengan elipsis: awal, akhir, dan tetangga halaman aktif. */
export function pageItems(page: number, pageCount: number): Array<number | "gap"> {
  const wanted = new Set(
    [1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount),
  );
  const sorted = [...wanted].sort((a, b) => a - b);
  const items: Array<number | "gap"> = [];
  sorted.forEach((n, i) => {
    const previous = sorted[i - 1];
    if (previous !== undefined && n - previous > 1) {
      // Selisih satu angka: tampilkan angkanya, bukan elipsis.
      items.push(n - previous === 2 ? n - 1 : "gap");
    }
    items.push(n);
  });
  return items;
}

export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Baris yang tampil (`a–b dari n`); `shown` = jumlah baris halaman ini. */
export function rowRange(page: number, pageSize: number, total: number, shown: number) {
  if (total === 0 || shown === 0) return { from: 0, to: 0 };
  const from = (page - 1) * pageSize + 1;
  return { from, to: from + shown - 1 };
}
