/**
 * Pesan galat dari server dan hook ditulis dalam bahasa Indonesia. Saat tampilan
 * berbahasa Inggris, pesan yang dikenal diterjemahkan di sini; yang tidak
 * dikenal tampil apa adanya.
 */

const RULES: ReadonlyArray<[RegExp, string]> = [
  // Kelompok, grup, dan sesi
  [/^Data kelompok sudah diubah pengguna lain; muat ulang halaman$/, "Someone else changed this group; reload the page."],
  [/^Batch "(.+)" sudah terkunci dan tidak bisa diubah$/, "Group $1 is locked and cannot be changed."],
  [/^Batch "(.+)" sudah terkunci$/, "Group $1 is already locked."],
  [/^Sesi "(.+)" sudah terkunci$/, "Session $1 is locked."],
  [/^Field "shrimpMeasurements" wajib dikirim bila jumlah udang berubah$/, "Fill in the per-shrimp data when the shrimp count changes."],
  [/^Batch belum memiliki grup; buat grup sebelum mengubah pengelompokan$/, "This group has no test groups yet; create them first."],
  [/^Jumlah udang per sesi tidak boleh kurang dari (\d+):.*$/, "Shrimp per session cannot be lower than $1: a session already stores that many temperatures."],
  [/^Field "shrimpTemps" harus berisi (\d+) suhu$/, "Enter $1 shrimp temperatures."],
  [/^Field "buyerEmail" bukan alamat email yang sah$/, "The buyer email is not a valid address."],
  [/^Field "(.+)" wajib diisi$/, 'Field "$1" is required.'],
  [/^Field "(.+)" maksimal (\d+) karakter$/, 'Field "$1" allows at most $2 characters.'],
  [/^Field "(.+)" maksimal 2 angka desimal$/, 'Field "$1" allows at most 2 decimals.'],
  [/^Field "(.+)" harus angka > 0 dan ≤ (.+)$/, 'Field "$1" must be above 0 and at most $2.'],
  [/^Field "(.+)" harus angka$/, 'Field "$1" must be a number.'],
  [/^Field "(.+)" harus bilangan bulat ≥ (.+)$/, 'Field "$1" must be a whole number of at least $2.'],
  [/^Field "(.+)" harus (\S+) sampai (\S+)$/, 'Field "$1" must be between $2 and $3.'],
  [/^Chamber harus aktif$|^Chamber yang dipilih harus aktif$/, "The selected chamber must be active."],
  [/^Chamber tidak ditemukan$/, "Chamber not found."],
  [/^Rentang waktu chamber bertumpang tindih dengan sesi (.+)$/, "This chamber time range overlaps session $1."],
  [/^Waktu selesai harus setelah waktu mulai sesi$/, "The end time must be after the session start."],
  [/^Pilih chamber sebelum (sesi dimulai|membuat sesi)\.?$/, "Choose a chamber before creating the session."],
  [/^Timepoint .*setelah .*(tahap|timepoint) terakhir.*$/, "This stage must come after the group's last stage."],
  [/^Chamber harus memiliki alat yang ditugaskan untuk rentang sesi$|^Alat tidak ditugaskan ke chamber selama rentang sesi$/, "No device was assigned to the chamber during that time."],
  [/^Pengujian (.+) batch ini sudah diakhiri$/, "Testing for this group has already ended."],
  // Kalibrasi
  [/^Kalibrasi grup ini sudah dimulai.*$/, "Calibration for this group has already started. Finish or reset it first."],
  [/^Kalibrasi grup ini belum dimulai.*$/, "Calibration has not started yet. Start it first."],
  [/^Data kalibrasi tersimpan tidak terbaca.*$/, "The saved calibration cannot be read. Reset it and start again."],
  [/^Langkah ".+" belum bisa dimulai.*$/, "That calibration step cannot start yet."],
  [/^Langkah ".+" belum selesai.*$/, "The previous calibration step is still running. Wait for it to finish."],
  [/^Kalibrasi dua tahap belum dimulai.*$/, "Start both calibration steps before recording live."],
  [/^Kalibrasi dua tahap belum selesai.*$/, "Wait for both calibration steps to finish before recording live."],
  [/^Durasi .+ harus bilangan bulat (\d+)[–-](\d+) menit\.?$/, "Calibration duration must be a whole number from $1 to $2 minutes."],
  [/^Durasi kalibrasi tidak sah$/, "Invalid calibration duration."],
  [/^Gagal menyimpan kalibrasi.*$/, "Could not save the calibration."],
  [/^Gagal mereset kalibrasi.*$/, "Could not reset the calibration."],
  // Isian sesi
  [/^Durasi pengujian harus antara 1 sampai 120 menit\.$/, "Test duration must be between 1 and 120 minutes."],
  [/^Suhu udang harus berupa angka.*$/, "Shrimp temperature must be a number (use a dot for decimals)."],
  [/^Isi suhu tiap udang pada baris per ekor dengan angka\.$/, "Enter a numeric temperature for every shrimp."],
  [/^Waktu mulai pengujian wajib diisi\.$/, "Enter the test start time."],
  [/^Format tanggal dan jam mulai \(WIB\) tidak valid\.$/, "The start date and time (WIB) is not valid."],
  [/^Gagal (menyimpan data tahap|complete sesi).*$/, "Could not save the session."],
  // Foto, draf, dan simpan
  [/^Setiap foto wajib memiliki caption.*$/, "Every photo needs a caption of at most 140 characters."],
  [/^File "(.+)" harus jpg, jpeg, atau png$/, 'File "$1" must be JPG, JPEG or PNG.'],
  [/^File "(.+)" kosong$/, 'File "$1" is empty.'],
  [/^Unggah foto gagal.*$/, "Photo upload failed. Try again to continue."],
  [/^Gagal menyimpan batch\.$/, "Could not save the group."],
  [/^Gagal menyimpan\.?$/, "Could not save."],
  [/^Draf sudah diperbarui di perangkat lain.*$/, "This draft was updated on another device. Load the latest version or discard your changes here; nothing is overwritten automatically."],
  [/^Draf ini sudah tidak ada.*$/, "This draft no longer exists; it may have become a group or been discarded on another device."],
  [/^Draf ini sudah dipakai atau dibuang.*$/, "This draft was already used or discarded."],
  [/^Draf masih kosong.*$/, "The draft is still empty."],
  [/^Sudah ada (\d+) draf terbuka.*$/, "There are already $1 open drafts. Finish or discard one first."],
  [/^Draf terlalu besar.*$/, "The draft is too large. Reduce the entries before saving."],
  [/^Gagal memuat daftar draf$/, "Could not load the drafts."],
  [/^Gagal (menyimpan|memuat draf terbaru).*$/, "Could not save or load the draft."],
  [/^Gagal (membuang|menandai) draf.*$/, "Could not update the draft."],
  [/^Gagal menghubungi server.*$/, "Cannot reach the server. Check the connection and try again."],
  // Umur draf
  [/^baru saja$/, "just now"],
  [/^(\d+) menit lalu$/, "$1 min ago"],
  [/^(\d+) jam lalu$/, "$1 h ago"],
  [/^(\d+) hari lalu$/, "$1 d ago"],
];

export function errorText(locale: string, message: string): string {
  if (locale !== "en") return message;
  const auto = /^Sesi (\S+) belum bisa diselesaikan otomatis: (.*)$/.exec(message);
  if (auto) return `Session ${auto[1]} could not be completed automatically: ${errorText(locale, auto[2])}`;
  const rule = RULES.find(([pattern]) => pattern.test(message));
  return rule ? message.replace(rule[0], rule[1]) : message;
}
