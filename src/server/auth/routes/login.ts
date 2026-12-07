import { randomUUID } from "node:crypto";
import { unauthorized, validationError } from "../../http/errors.ts";
import { jsonResponse } from "../../http/response.ts";
import { buildDeviceCookie, clientIpOf, resolveAttribution, userAgentOf } from "../attribution.ts";
import { verifyOrigin } from "../guard.ts";
import { verifyPassword } from "../password.ts";
import { buildSessionCookie, createSession, generateCsrfToken } from "../session.ts";
import { prisma } from "../../db/client.ts";
import type { PublicServiceEnv } from "../../http/handler.ts";

export async function login({ request }: PublicServiceEnv<Record<string, never>>): Promise<Response> {
  verifyOrigin(request);
  // Perangkat dikenali sejak login: satu akun dipakai beberapa perangkat,
  // jadi tiap sesi menyimpan device_id + label yang bisa dibaca operator.
  const attribution = resolveAttribution(request);
  const deviceId = attribution.deviceId ?? randomUUID();
  const body = await request.json();
  const { email, password, remember } = body || {};

  if (
    !email ||
    typeof email !== "string" ||
    !password ||
    typeof password !== "string"
  ) {
    throw validationError("Email and password must be non-empty strings");
  }
  if (remember !== undefined && typeof remember !== "boolean") {
    throw validationError("Remember must be a boolean");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user || !user.isActive) {
    throw unauthorized("Invalid email or password");
  }

  // Check account lockout if lockedUntil is active
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw unauthorized(
      "Account is temporarily locked. Please try again later.",
    );
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    // Increment failed count
    const failedCount = user.failedLoginCount + 1;
    const lockedUntil =
      failedCount >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: failedCount, lockedUntil },
    });
    throw unauthorized("Invalid email or password");
  }

  // Reset failed counter and update lastLoginAt
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });

  const { rawToken, expiresAt } = await createSession(user.id, undefined, {
    deviceId,
    deviceLabel: attribution.deviceLabel,
    userAgent: userAgentOf(request),
    ip: clientIpOf(request),
    operatorName: attribution.operator,
  });
  const csrfToken = generateCsrfToken(rawToken);

  // Dua cookie: sesi (HttpOnly, 24 jam; tanpa "Ingat saya" hilang saat browser
  // ditutup) dan identitas perangkat (HttpOnly, 400 hari). Keduanya HttpOnly — tidak ada token yang bisa dibaca JS.
  const cookies = new Headers();
  // Hanya `false` eksplisit yang mengubah perilaku; klien lain tetap sama.
  cookies.append(
    "Set-Cookie",
    buildSessionCookie(rawToken, expiresAt, remember !== false),
  );
  cookies.append("Set-Cookie", buildDeviceCookie(deviceId));

  return jsonResponse(
    {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      csrfToken,
      expiresAt: expiresAt.toISOString(),
      device: {
        id: deviceId,
        label: attribution.deviceLabel,
      },
      operator: attribution.operator,
    },
    undefined,
    200,
    cookies,
  );
}
