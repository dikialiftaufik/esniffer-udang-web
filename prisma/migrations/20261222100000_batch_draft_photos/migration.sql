-- CreateTable
CREATE TABLE "batch_draft_photos" (
    "id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "url" VARCHAR(255) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_draft_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "batch_draft_photos_draft_id_idx" ON "batch_draft_photos"("draft_id");

-- AddForeignKey
ALTER TABLE "batch_draft_photos" ADD CONSTRAINT "batch_draft_photos_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "batch_drafts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
