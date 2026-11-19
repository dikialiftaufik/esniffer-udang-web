type DbNotification = {
  id: string;
  batchId: string | null;
  sessionId: string | null;
  kind: string;
  message: string;
  readAt: Date | null;
  createdAt: Date;
};

/**
 * Notifikasi milik user login (revisi putaran 2 butir 9). userId tidak ikut
 * — pemilik implisit dari sesi auth — dan isi dibuat oleh worker, bukan API.
 */
export function serializeNotification(n: DbNotification) {
  return {
    id: n.id,
    batchId: n.batchId,
    sessionId: n.sessionId,
    kind: n.kind,
    message: n.message,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}
