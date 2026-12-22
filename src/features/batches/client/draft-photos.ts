import type { ApiFetch } from "./batch-draft.ts";

const photosUrl = (draftId: string) => `/api/v1/batch-drafts/${encodeURIComponent(draftId)}/photos`;
const photoUrl = (draftId: string, photoId: string) => `${photosUrl(draftId)}/${encodeURIComponent(photoId)}`;

/** Menyimpan satu berkas ke draf; hasilnya id yang dicatat di payload draf. */
export async function uploadDraftPhoto(apiFetch: ApiFetch, draftId: string, file: File): Promise<string> {
  const form = new FormData();
  form.append("photo", file);
  const res = await apiFetch(photosUrl(draftId), { method: "POST", body: form });
  if (!res.ok) throw new Error("Foto gagal disimpan ke draf.");
  return ((await res.json()) as { data: { id: string } }).data.id;
}

/** Berkas foto draf; `null` bila tidak bisa diambil (captionnya tetap dipertahankan). */
export async function fetchDraftPhoto(apiFetch: ApiFetch, draftId: string, photoId: string): Promise<File | null> {
  try {
    const res = await apiFetch(photoUrl(draftId, photoId));
    if (!res.ok) return null;
    const encoded = /filename\*=UTF-8''([^;]+)/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
    const blob = await res.blob();
    return new File([blob], encoded ? decodeURIComponent(encoded) : "foto.jpg", { type: blob.type });
  } catch {
    return null;
  }
}

export async function deleteDraftPhoto(apiFetch: ApiFetch, draftId: string, photoId: string): Promise<void> {
  await apiFetch(photoUrl(draftId, photoId), { method: "DELETE" });
}

/**
 * Memasangkan caption dengan berkasnya lewat id (sejajar di payload draf).
 * Pemilih foto menganggap caption ke-i milik berkas ke-i, jadi caption yang
 * berkasnya tidak ada dipindah ke belakang sebagai caption yang menunggu.
 */
export function pairDraftPhotos(captions: string[], ids: string[], loaded: Map<string, File>) {
  const files: File[] = [];
  const paired: string[] = [];
  const waiting: string[] = [];
  for (let i = 0; i < Math.max(captions.length, ids.length); i += 1) {
    const file = loaded.get(ids[i] ?? "");
    if (file) {
      files.push(file);
      paired.push(captions[i] ?? "");
    } else if (i < captions.length) waiting.push(captions[i]);
  }
  return { files, captions: [...paired, ...waiting] };
}
