import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { app } from "./app.js";

const item = (host: string, software: string, version: string, seenAt: string) => ({
  host,
  software,
  version,
  seenAt,
});

const good = item("web-01", "nginx", "1.24", "2026-12-01");

function post(body: string) {
  return app.request("/inventory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

const postJson = (value: unknown) => post(JSON.stringify(value));

describe("POST /inventory", () => {
  it("returns the merge of the brief fixture", async () => {
    const body = readFileSync(new URL("../fixtures/brief.json", import.meta.url), "utf8");

    const res = await post(body);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.servers.map((s: { host: string }) => s.host).sort()).toEqual(["db-01", "web-01"]);
    expect(json.older).toHaveLength(2);
    expect(json.rejected).toEqual([{ source: "agent", index: 3, reason: expect.stringMatching(/host/i) }]);
  });

  it("answers 200 and lists bad items in rejected when the envelope is fine", async () => {
    const res = await postJson({ assetDb: [good], agent: [{ host: "web-01" }] });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.servers).toHaveLength(1);
    expect(json.rejected).toEqual([{ source: "agent", index: 0, reason: expect.any(String) }]);
  });

  it("accepts exactly 1,000 items per list", async () => {
    const many = Array.from({ length: 1000 }, (_, i) => item(`web-${i}`, "nginx", "1.24", "2026-12-01"));

    const res = await postJson({ assetDb: many, agent: many });

    expect(res.status).toBe(200);
    expect((await res.json()).servers).toHaveLength(1000);
  });

  describe("bad envelope is a 400 with an error message", () => {
    it.each([
      ["missing assetDb", { agent: [good] }],
      ["missing agent", { assetDb: [good] }],
      ["assetDb not a list", { assetDb: good, agent: [good] }],
      ["agent not a list", { assetDb: [good], agent: "nope" }],
      ["an empty assetDb", { assetDb: [], agent: [good] }],
      ["an empty agent", { assetDb: [good], agent: [] }],
      ["a list over 1,000 items", { assetDb: Array.from({ length: 1001 }, () => good), agent: [good] }],
      ["a list instead of an object", [good]],
      ["null", null],
    ])("rejects %s", async (_label, body) => {
      const res = await postJson(body);

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toEqual(expect.any(String));
      expect(json.error.length).toBeGreaterThan(0);
    });

    it("rejects a body that is not JSON", async () => {
      const res = await post("{ not json");

      expect(res.status).toBe(400);
      expect((await res.json()).error).toEqual(expect.any(String));
    });
  });

  it("refuses a body over 1 MB with 413", async () => {
    const huge = item("web-01", "nginx", "x".repeat(1024 * 1024 + 1), "2026-12-01");

    const res = await postJson({ assetDb: [huge], agent: [good] });

    expect(res.status).toBe(413);
  });
});
