import { Prisma } from "@prisma/client";
import { serializeNotification } from "./serialize.ts";
import { notFound, validationError } from "../../../server/http/errors.ts";
import { jsonResponse } from "../../../server/http/response.ts";
import { parseIsoDate, parseLimit } from "../../../server/http/validation.ts";
import { prisma } from "../../../server/db/client.ts";
import type { ServiceEnv } from "../../../server/http/handler.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listNotifications({ request, auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"), 20, 100);

  const where: Prisma.NotificationWhereInput = { userId: auth.user.id };
  const rawCursor = url.searchParams.get("cursor");
  if (rawCursor) {
    const sep = rawCursor.indexOf("|");
    const at =
      sep === -1
        ? null
        : parseIsoDate(rawCursor.slice(0, sep), "cursor", true);
    const id = sep === -1 ? "" : rawCursor.slice(sep + 1);
    if (!at || !id) {
      throw validationError(
        'Parameter "cursor" harus format "<createdAt ISO>|<id>"',
      );
    }
    where.OR = [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: id } }];
  }

  const rows = await prisma.notification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const data = rows.slice(0, limit);
  let nextCursor: string | null = null;
  if (hasMore && data.length > 0) {
    const last = data[data.length - 1];
    nextCursor = `${last.createdAt.toISOString()}|${last.id}`;
  }

  return jsonResponse(data.map(serializeNotification), { nextCursor });
}

export async function markAllNotificationsRead({ auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
  const result = await prisma.notification.updateMany({
    where: { userId: auth.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return jsonResponse({ updated: result.count });
}

/** Jumlah notifikasi belum dibaca milik user login (dipakai lonceng header). */
export async function unreadNotificationCount({
  auth,
}: ServiceEnv): Promise<Response> {
  const count = await prisma.notification.count({
    where: { userId: auth.user.id, readAt: null },
  });
  return jsonResponse({ count });
}

/**
 * Tandai satu notifikasi sudah dibaca. Idempoten: notifikasi yang sudah dibaca
 * kembali apa adanya dengan status 200. Notifikasi milik user lain → 404.
 */
export async function markNotificationRead({
  context,
  auth,
}: ServiceEnv<{ notificationId: string }>): Promise<Response> {
  const { notificationId } = await context.params;
  if (!UUID_REGEX.test(notificationId)) {
    throw validationError('Parameter "notificationId" harus UUID valid');
  }

  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing || existing.userId !== auth.user.id) {
    throw notFound(`Notification "${notificationId}" not found`);
  }

  const updated = existing.readAt
    ? existing
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      });
  return jsonResponse(serializeNotification(updated));
}

