/**
 * Pesan keberhasilan yang dibawa dari halaman detail ke halaman Hasil: halaman
 * asal dilepas saat berpindah, sehingga notifikasinya tidak sempat terlihat.
 */
let message: string | null = null;

export function setResultFlash(text: string | null): void {
  message = text;
}

export function peekResultFlash(): string | null {
  return message;
}
