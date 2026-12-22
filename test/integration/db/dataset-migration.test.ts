import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { closeDb, dbPool } from "../../../src/server/db/client.ts";

test("new migration preserves historical values and leaves species unknown", async () => {
  const client = await dbPool.connect();
  const schema = `migration_${randomUUID().replaceAll("-", "")}`;
  try {
    await client.query("BEGIN");
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}", public`);
    await client.query(`
      CREATE TABLE collection_batches (batch_id text PRIMARY KEY, market_source text);
      CREATE TABLE sample_groups (group_id text PRIMARY KEY, lab_temp_c numeric(5,2) NOT NULL, lab_weight_before_g numeric(8,2) NOT NULL, lab_weight_after_g numeric(8,2));
      CREATE TABLE measurement_sessions (chamber_id uuid, started_at_utc timestamptz);
      INSERT INTO collection_batches VALUES ('legacy', 'Pasar lama');
      INSERT INTO sample_groups VALUES ('legacy-SR', 7.25, 480.50, 475.25);
    `);
    const sql = await readFile(
      new URL(
        "../../../prisma/migrations/20261105090000_batch_shrimp_type/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await client.query(sql);
    assert.deepEqual(
      (
        await client.query(
          "SELECT market_source, shrimp_type FROM collection_batches",
        )
      ).rows,
      [{ market_source: "Pasar lama", shrimp_type: null }],
    );
    assert.deepEqual(
      (
        await client.query(
          "SELECT lab_temp_c, lab_weight_before_g, lab_weight_after_g FROM sample_groups",
        )
      ).rows,
      [
        {
          lab_temp_c: "7.25",
          lab_weight_before_g: "480.50",
          lab_weight_after_g: "475.25",
        },
      ],
    );
    await client.query(
      "INSERT INTO sample_groups (group_id) VALUES ('new-SD')",
    );
    assert.equal(
      (
        await client.query(
          "SELECT lab_temp_c FROM sample_groups WHERE group_id = 'new-SD'",
        )
      ).rows[0].lab_temp_c,
      null,
    );
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
});

test("batch origin/buyer migration only adds: old rows stay, new rows cascade", async () => {
  const client = await dbPool.connect();
  const schema = `migration_${randomUUID().replaceAll("-", "")}`;
  const rejects = async (sql: string) => {
    await client.query("SAVEPOINT s");
    await assert.rejects(client.query(sql), sql);
    await client.query("ROLLBACK TO SAVEPOINT s");
  };
  const count = async (table: string) =>
    (await client.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
  try {
    await client.query("BEGIN");
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}", public`);
    await client.query(`
      CREATE TABLE collection_batches (batch_id varchar(16) PRIMARY KEY, market_source text);
      CREATE TABLE measurement_sessions (session_id varchar(32) PRIMARY KEY);
      INSERT INTO collection_batches VALUES ('legacy', 'Pasar lama');
      INSERT INTO measurement_sessions VALUES ('legacy-s');
    `);
    await client.query(
      await readFile(
        new URL(
          "../../../prisma/migrations/20261222000000_batch_origin_buyer_shrimp_rows/migration.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.deepEqual((await client.query("SELECT * FROM collection_batches")).rows, [
      { batch_id: "legacy", market_source: "Pasar lama", departure_location: null, buyer_name: null, buyer_email: null },
    ]);
    const batchRow = `INSERT INTO batch_shrimp_measurements (id, batch_id, shrimp_no, visual_check) VALUES (gen_random_uuid(), 'legacy', `;
    const sessionRow = `INSERT INTO session_shrimp_measurements (id, session_id, shrimp_no, temp_c) VALUES (gen_random_uuid(), 'legacy-s', `;
    await client.query(`${batchRow}1, 'MELANOSIS')`);
    await client.query(`${sessionRow}1, 4.5)`);
    await rejects(`${batchRow}1, 'NORMAL')`);
    await rejects(`${batchRow}0, 'NORMAL')`);
    await rejects(`${sessionRow}1, 5)`);
    await rejects(`${sessionRow}0, 5)`);
    await rejects(
      `INSERT INTO batch_revisions (id, batch_id, entity, entity_id, before, after, operator, device) VALUES (gen_random_uuid(), 'legacy', 'x', 'legacy', '{}', '{}', 'a', 'b')`,
    );
    await client.query(
      `INSERT INTO batch_revisions (id, batch_id, entity, entity_id, before, after, operator, device) VALUES (gen_random_uuid(), 'legacy', 'batch', 'legacy', '{}', '{}', 'a', 'b')`,
    );
    await client.query("DELETE FROM measurement_sessions");
    assert.equal(await count("session_shrimp_measurements"), 0);
    await client.query("DELETE FROM collection_batches");
    assert.equal(await count("batch_shrimp_measurements"), 0);
    assert.equal(await count("batch_revisions"), 0);
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await closeDb();
  }
});
