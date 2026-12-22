/** Aturan zoom dan geser pratinjau foto. */

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
export const ZOOM_STEP = 0.5;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * Batas geser satu sumbu: tepi foto tidak boleh masuk melewati tepi bidang.
 * `size` = ukuran foto pada zoom 1, `frame` = ukuran bidang tampil.
 */
export function clampPan(offset: number, zoom: number, size: number, frame: number): number {
  const limit = Math.max(0, (size * zoom - frame) / 2);
  return Math.min(limit, Math.max(-limit, offset)) || 0;
}
