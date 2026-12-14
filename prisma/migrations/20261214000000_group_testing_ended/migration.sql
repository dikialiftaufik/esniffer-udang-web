-- Pengujian per grup bisa diakhiri sebelum mencapai target tahap. Hanya menambah kolom.
ALTER TABLE "sample_groups" ADD COLUMN "testing_ended_at_utc" TIMESTAMPTZ(3),
ADD COLUMN "testing_ended_by_operator" VARCHAR(80),
ADD COLUMN "testing_ended_by_device" VARCHAR(80);
