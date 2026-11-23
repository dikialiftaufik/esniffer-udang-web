import { applyCalibrationAction, loadGroupCalibration, type CalibrationAction } from "../../server/calibration.ts";
import { notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

const ACTIONS: CalibrationAction[] = ["start", "advance", "reset"];

async function assertGroupExists(groupId: string): Promise<void> {
  const group = await prisma.sampleGroup.findUnique({
    where: { groupId },
    select: { batchId: true },
  });
  if (!group) throw notFound(`Group "${groupId}" not found`);
}

export async function getGroupCalibration({ context }: ServiceEnv<{ groupId: string }>): Promise<Response> {
  const { groupId } = await context.params;
  await assertGroupExists(groupId);
  return jsonResponse(await loadGroupCalibration(groupId));
}

export async function saveGroupCalibration({ request, context, auth }: ServiceEnv<{ groupId: string }>): Promise<Response> {
  const { groupId } = await context.params;
  const attribution = resolveAttribution(request);

  const body = await request.json().catch(() => undefined);
  const action = (body as { action?: unknown } | undefined)?.action;
  if (
    typeof action !== "string" ||
    !ACTIONS.includes(action as CalibrationAction)
  ) {
    throw validationError(
      'Field "action" harus salah satu dari: start, advance, reset',
    );
  }

  const calibration = await applyCalibrationAction({
    groupId,
    action: action as CalibrationAction,
    durations: (body as { durations?: unknown }).durations,
    stepIndex: (body as { stepIndex?: unknown }).stepIndex,
    durationMins: (body as { durationMins?: unknown }).durationMins,
    restart: (body as { restart?: unknown }).restart === true,
    actor: {
      userId: auth.user.id,
      operator: attribution.operator,
      deviceLabel: attribution.deviceLabel,
    },
  });

  return jsonResponse(calibration);
}

export async function resetGroupCalibration({ request, context, auth }: ServiceEnv<{ groupId: string }>): Promise<Response> {
  const { groupId } = await context.params;
  const attribution = resolveAttribution(request);

  const calibration = await applyCalibrationAction({
    groupId,
    action: "reset",
    actor: {
      userId: auth.user.id,
      operator: attribution.operator,
      deviceLabel: attribution.deviceLabel,
    },
  });
  return jsonResponse(calibration);
}
