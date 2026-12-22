import { validationError } from "../../../server/http/errors.ts";

export interface BuyerFields {
  departureLocation: string | null;
  buyerName: string | null;
  buyerEmail: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw validationError(`Field "${field}" harus teks`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw validationError(`Field "${field}" maksimal ${max} karakter`);
  return trimmed || null;
}

/**
 * Tanpa `stored` (buat baru): lokasi awal dan pembeli wajib. Dengan `stored`
 * (koreksi): hanya kunci yang dikirim yang dikembalikan, dan baris lama yang
 * masih kosong boleh tetap kosong.
 */
export function parseBuyerFields(
  body: Record<string, unknown>,
  stored?: BuyerFields,
): Partial<BuyerFields> {
  const result: Partial<BuyerFields> = {};
  for (const field of ["departureLocation", "buyerName"] as const) {
    if (stored && !(field in body)) continue;
    const value = text(body[field], field, 100);
    if (value === null && (!stored || stored[field] !== null))
      throw validationError(`Field "${field}" wajib diisi`);
    result[field] = value;
  }
  if (!stored || "buyerEmail" in body) {
    const email = text(body.buyerEmail, "buyerEmail", 254);
    if (email !== null && !EMAIL.test(email))
      throw validationError('Field "buyerEmail" bukan alamat email yang sah');
    result.buyerEmail = email;
  }
  return result;
}
