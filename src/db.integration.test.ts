import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

// Runs only when DATABASE_URL is set (vitest.config.ts): `pnpm test:integration`.
const databaseUrl = z.string().min(1).parse(process.env.DATABASE_URL);

describe("Postgres through DATABASE_URL", () => {
  const client = new pg.Client({ connectionString: databaseUrl });

  beforeAll(async () => {
    await client.connect();
    // A temporary table lives only for this connection, so tests leave nothing behind.
    await client.query(
      "CREATE TEMP TABLE assets (name text NOT NULL, version text NOT NULL, seen_at timestamptz NOT NULL DEFAULT now())",
    );
  });

  afterAll(async () => {
    await client.end();
  });

  it("writes a row and reads it back", async () => {
    await client.query("INSERT INTO assets (name, version) VALUES ($1, $2)", ["nginx", "1.25"]);

    const result = await client.query("SELECT name, version, seen_at FROM assets");

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ name: "nginx", version: "1.25" });
    expect(result.rows[0].seen_at).toBeInstanceOf(Date);
  });
});
