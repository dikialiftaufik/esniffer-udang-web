import { validationError } from "../../http/errors.ts";
import { jsonResponse } from "../../http/response.ts";
import { normalizeOperator, OPERATOR_FALLBACK } from "../attribution.ts";
import { prisma } from "../../db/client.ts";
import type { ServiceEnv } from "../../http/handler.ts";

export async function updateOperator({ request, auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
const { session } = auth;

  const body = await request.json().catch(() => undefined);
  const raw = (body as { operator?: unknown } | undefined)?.operator;
  if (typeof raw !== "string") {
    throw validationError('Field "operator" wajib berupa teks');
  }

  const operator = normalizeOperator(raw);
  await prisma.authSession.update({
    where: { id: session.id },
    data: { operatorName: operator, lastUsedAt: new Date() },
  });

  // "Tanpa nama" adalah nilai bawaan, bukan nama yang dipilih pengguna.
  return jsonResponse({
    operator: operator === OPERATOR_FALLBACK ? "" : operator,
  });
}
