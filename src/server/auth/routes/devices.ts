import { jsonResponse } from "../../http/response.ts";
import { maxActiveSessions, buildClearSessionCookie } from "../session.ts";
import { prisma } from "../../db/client.ts";
import type { ServiceEnv } from "../../http/handler.ts";
import { notFound } from "../../http/errors.ts";

export async function listDeviceSessions({ auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
const { session } = auth;

  const rows = await prisma.authSession.findMany({
    where: {
      userId: session.userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { lastUsedAt: "desc" },
    take: 50,
    select: {
      id: true,
      deviceId: true,
      deviceLabel: true,
      operatorName: true,
      lastUsedAt: true,
      lastIp: true,
      createdAt: true,
      expiresAt: true,
    },
  });

  return jsonResponse(
    rows.map((row) => ({
      id: row.id,
      deviceId: row.deviceId,
      deviceLabel: row.deviceLabel ?? "Perangkat tanpa label",
      operatorName: row.operatorName,
      lastUsedAt: row.lastUsedAt.toISOString(),
      lastIp: row.lastIp,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      current: row.id === session.id,
    })),
    { count: rows.length, limit: maxActiveSessions() },
  );
}

export async function revokeDeviceSession({ context, auth }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
const { session } = auth;
  const { sessionId } = await context.params;

  const target = await prisma.authSession.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, revokedAt: true },
  });
  // Sesi milik akun lain diperlakukan sebagai tidak ada: jangan bocorkan
  // keberadaan sesi pengguna lain lewat perbedaan status.
  if (!target || target.userId !== session.userId) {
    throw notFound(`Session "${sessionId}" not found`);
  }

  const isSelf = target.id === session.id;
  if (!target.revokedAt) {
    await prisma.authSession.update({
      where: { id: target.id },
      data: { revokedAt: new Date() },
    });
  }

  const headers = new Headers();
  if (isSelf) headers.append("Set-Cookie", buildClearSessionCookie());
  return jsonResponse(
    { revoked: true, self: isSelf, sessionId: target.id },
    undefined,
    200,
    headers,
  );
}
