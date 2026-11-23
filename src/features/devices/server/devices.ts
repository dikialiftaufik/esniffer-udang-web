import { Prisma } from "@prisma/client";
import { conflict, validationError, notFound } from "../../../server/http/errors.ts";
import { jsonResponse } from "../../../server/http/response.ts";
import { parseLimit, parseRequiredString } from "../../../server/http/validation.ts";
import { prisma } from "../../../server/db/client.ts";
import { isMosquittoAdminConfigured, provisionMqttDevice } from "../../../server/mqtt/mosquitto-admin.ts";
import { isValidDeviceId } from "../../../shared/telemetry/topic.ts";
import type { ServiceEnv } from "../../../server/http/handler.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listDevices({ request }: ServiceEnv<Record<string, never>>): Promise<Response> {
  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"), 50, 100);
  const activeParam = url.searchParams.get("active");
  const chamberId = url.searchParams.get("chamberId");
  const cursor = url.searchParams.get("cursor");

  const where: Prisma.DeviceWhereInput = {};
  if (activeParam === "true") {
    where.isActive = true;
  } else if (activeParam === "false") {
    where.isActive = false;
  } else if (activeParam !== null) {
    throw validationError('Query param "active" must be "true" or "false"');
  }

  if (chamberId) {
    where.assignments = {
      some: {
        chamberId,
        activeUntil: null,
      },
    };
  }

  let cursorObj: { createdAt: string; id: string } | null = null;
  if (cursor) {
    try {
      const decoded = JSON.parse(
        Buffer.from(cursor, "base64url").toString("utf8"),
      );
      if (
        decoded &&
        typeof decoded.createdAt === "string" &&
        typeof decoded.id === "string"
      ) {
        cursorObj = decoded;
      } else {
        throw new Error("Invalid cursor shape");
      }
    } catch {
      throw validationError("Invalid cursor token");
    }
  }

  if (cursorObj) {
    where.OR = [
      { createdAt: { lt: new Date(cursorObj.createdAt) } },
      { createdAt: new Date(cursorObj.createdAt), id: { lt: cursorObj.id } },
    ];
  }

  const devices = await prisma.device.findMany({
    where,
    take: limit + 1,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      assignments: {
        where: { activeUntil: null },
        include: {
          chamber: {
            select: { id: true, code: true, name: true },
          },
        },
      },
      _count: {
        select: {
          readings: {
            where: { measurementTimeQuality: "UNKNOWN" },
          },
        },
      },
    },
  });

  const hasMore = devices.length > limit;
  const items = hasMore ? devices.slice(0, limit) : devices;

  let nextCursor: string | null = null;
  if (hasMore && items.length > 0) {
    const last = items[items.length - 1];
    nextCursor = Buffer.from(
      JSON.stringify({
        createdAt: last.createdAt.toISOString(),
        id: last.id,
      }),
      "utf8",
    ).toString("base64url");
  }

  const data = items.map((d) => {
    const activeAssignment = d.assignments[0] || null;
    return {
      id: d.id,
      mqttDeviceId: d.mqttDeviceId,
      name: d.name,
      isActive: d.isActive,
      connectionState: d.connectionState,
      connectionEvidence: d.connectionEvidence,
      lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
      lastStatusProcessedAt: d.lastStatusProcessedAt
        ? d.lastStatusProcessedAt.toISOString()
        : null,
      firmwareVersion: d.firmwareVersion,
      activeAssignment: activeAssignment
        ? {
            id: activeAssignment.id,
            activeFrom: activeAssignment.activeFrom.toISOString(),
            chamber: activeAssignment.chamber,
          }
        : null,
      unresolvedCount: d._count.readings,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  });

  return jsonResponse(data, { nextCursor, limit });
}

export async function createDevice({ request }: ServiceEnv<Record<string, never>>): Promise<Response> {
  const body = await request.json();
  const mqttDeviceId = parseRequiredString(
    body?.mqttDeviceId,
    "mqttDeviceId",
    3,
    64,
  );
  const name = parseRequiredString(body?.name, "name", 2, 100);
  const password =
    typeof body?.password === "string" && body.password.trim().length > 0
      ? body.password.trim()
      : null;

  if (!isValidDeviceId(mqttDeviceId)) {
    throw validationError(
      "mqttDeviceId may only contain characters [A-Za-z0-9_-] and must be at most 64 characters long",
    );
  }

  const existing = await prisma.device.findUnique({
    where: { mqttDeviceId },
  });
  if (existing) {
    throw conflict(
      `Device with mqttDeviceId "${mqttDeviceId}" already exists`,
    );
  }

  let mqttProvisioned = false;
  let mqttMessage: string | null = null;

  if (password) {
    if (isMosquittoAdminConfigured()) {
      const provRes = await provisionMqttDevice(mqttDeviceId, password);
      mqttProvisioned = provRes.provisioned;
      mqttMessage = provRes.message || provRes.error || null;
    } else {
      mqttMessage = `Mosquitto Dynsec belum aktif. Jalankan manual di server: mosquitto_passwd /mosquitto/config/passwords.txt ${mqttDeviceId}`;
    }
  }

  const device = await prisma.device.create({
    data: {
      mqttDeviceId,
      name,
      isActive: body?.isActive !== undefined ? Boolean(body.isActive) : true,
    },
  });

  return jsonResponse(
    {
      id: device.id,
      mqttDeviceId: device.mqttDeviceId,
      name: device.name,
      isActive: device.isActive,
      connectionState: device.connectionState,
      mqttProvisioned,
      mqttMessage,
      createdAt: device.createdAt.toISOString(),
      updatedAt: device.updatedAt.toISOString(),
    },
    undefined,
    201,
  );
}

export async function getDevice({ context }: ServiceEnv<{ deviceId: string }>): Promise<Response> {
  const { deviceId } = await context.params;

  const device = await prisma.device.findFirst({
    where: UUID_REGEX.test(deviceId)
      ? { id: deviceId }
      : { mqttDeviceId: deviceId },
    include: {
      assignments: {
        where: { activeUntil: null },
        include: {
          chamber: {
            select: { id: true, code: true, name: true },
          },
        },
      },
      _count: {
        select: {
          readings: {
            where: { measurementTimeQuality: "UNKNOWN" },
          },
        },
      },
    },
  });

  if (!device) {
    throw notFound(`Device "${deviceId}" not found`);
  }

  const activeAssignment = device.assignments[0] || null;

  return jsonResponse({
    id: device.id,
    mqttDeviceId: device.mqttDeviceId,
    name: device.name,
    isActive: device.isActive,
    connectionState: device.connectionState,
    connectionEvidence: device.connectionEvidence,
    currentBootId: device.currentBootId,
    currentSessionId: device.currentSessionId,
    lastSeenAt: device.lastSeenAt ? device.lastSeenAt.toISOString() : null,
    lastStatusProcessedAt: device.lastStatusProcessedAt
      ? device.lastStatusProcessedAt.toISOString()
      : null,
    firmwareVersion: device.firmwareVersion,
    activeAssignment: activeAssignment
      ? {
          id: activeAssignment.id,
          activeFrom: activeAssignment.activeFrom.toISOString(),
          chamber: activeAssignment.chamber,
        }
      : null,
    unresolvedCount: device._count.readings,
    createdAt: device.createdAt.toISOString(),
    updatedAt: device.updatedAt.toISOString(),
  });
}

export async function updateDevice({ request, context }: ServiceEnv<{ deviceId: string }>): Promise<Response> {
  const { deviceId } = await context.params;

  const device = await prisma.device.findFirst({
    where: UUID_REGEX.test(deviceId)
      ? { id: deviceId }
      : { mqttDeviceId: deviceId },
  });

  if (!device) {
    throw notFound(`Device "${deviceId}" not found`);
  }

  const body = await request.json();
  const data: { name?: string; isActive?: boolean } = {};

  if (body?.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length === 0) {
      throw validationError("Device name must be a non-empty string");
    }
    data.name = body.name.trim();
  }

  if (body?.isActive !== undefined) {
    data.isActive = Boolean(body.isActive);
  }

  const updated = await prisma.device.update({
    where: { id: device.id },
    data,
  });

  return jsonResponse({
    id: updated.id,
    mqttDeviceId: updated.mqttDeviceId,
    name: updated.name,
    isActive: updated.isActive,
    connectionState: updated.connectionState,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  });
}
