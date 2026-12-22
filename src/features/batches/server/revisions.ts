import type { Prisma } from "@prisma/client";
import type { Attribution } from "../../../server/auth/attribution.ts";

export async function latestRevisionId(
  db: Pick<Prisma.TransactionClient, "batchRevision">,
  batchId: string,
): Promise<string | null> {
  const latest = await db.batchRevision.findFirst({
    where: { batchId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  return latest?.id ?? null;
}

export async function recordRevision(
  tx: Prisma.TransactionClient,
  input: {
    batchId: string;
    entity: "batch" | "session";
    entityId: string;
    before: Prisma.InputJsonObject;
    after: Prisma.InputJsonObject;
    reason: string | null;
    attribution: Attribution;
  },
): Promise<string> {
  const { attribution, ...data } = input;
  const revision = await tx.batchRevision.create({
    data: {
      ...data,
      operator: attribution.operator ?? "-",
      device: attribution.deviceLabel ?? "-",
    },
  });
  return revision.id;
}
