-- Aditif saja: kolom nullable dan tabel baru. Baris lama tidak diubah dan
-- tidak diisi nilai karangan.
ALTER TABLE "collection_batches"
  ADD COLUMN "departure_location" VARCHAR(100),
  ADD COLUMN "buyer_name" VARCHAR(100),
  ADD COLUMN "buyer_email" VARCHAR(254);

CREATE TABLE "batch_shrimp_measurements" (
  "id" UUID NOT NULL,
  "batch_id" VARCHAR(16) NOT NULL,
  "shrimp_no" INTEGER NOT NULL,
  "temp_c" DECIMAL(5,2),
  "length_cm" DECIMAL(5,2),
  "visual_check" "VisualCheck" NOT NULL,
  CONSTRAINT "batch_shrimp_measurements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_shrimp_measurements_no_positive" CHECK ("shrimp_no" >= 1),
  CONSTRAINT "batch_shrimp_measurements_batch_id_fkey" FOREIGN KEY ("batch_id")
    REFERENCES "collection_batches"("batch_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "batch_shrimp_measurements_batch_id_shrimp_no_key"
  ON "batch_shrimp_measurements"("batch_id", "shrimp_no");

CREATE TABLE "session_shrimp_measurements" (
  "id" UUID NOT NULL,
  "session_id" VARCHAR(32) NOT NULL,
  "shrimp_no" INTEGER NOT NULL,
  "temp_c" DECIMAL(5,2) NOT NULL,
  CONSTRAINT "session_shrimp_measurements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "session_shrimp_measurements_no_positive" CHECK ("shrimp_no" >= 1),
  CONSTRAINT "session_shrimp_measurements_session_id_fkey" FOREIGN KEY ("session_id")
    REFERENCES "measurement_sessions"("session_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "session_shrimp_measurements_session_id_shrimp_no_key"
  ON "session_shrimp_measurements"("session_id", "shrimp_no");

CREATE TABLE "batch_revisions" (
  "id" UUID NOT NULL,
  "batch_id" VARCHAR(16) NOT NULL,
  "entity" VARCHAR(16) NOT NULL,
  "entity_id" VARCHAR(32) NOT NULL,
  "before" JSONB NOT NULL,
  "after" JSONB NOT NULL,
  "reason" VARCHAR(300),
  "operator" VARCHAR(80) NOT NULL,
  "device" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "batch_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_revisions_entity" CHECK ("entity" IN ('batch', 'session')),
  CONSTRAINT "batch_revisions_batch_id_fkey" FOREIGN KEY ("batch_id")
    REFERENCES "collection_batches"("batch_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "batch_revisions_batch_id_created_at_idx"
  ON "batch_revisions"("batch_id", "created_at");
