import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { merge } from "./merge.js";

type Input = { assetDb: unknown[]; agent: unknown[] };

const item = (host: string, software: string, version: string, seenAt: string) => ({
  host,
  software,
  version,
  seenAt,
});

// Output order is not part of the contract, so compare sorted copies.
const byHost = (a: { host: string }, b: { host: string }) => a.host.localeCompare(b.host);
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

function sorted(result: ReturnType<typeof merge>) {
  return {
    servers: [...result.servers]
      .map((s) => ({ ...s, software: [...s.software].sort(byName) }))
      .sort(byHost),
    older: [...result.older].sort((a, b) => byHost(a, b) || byName(a, b) || a.seenAt.localeCompare(b.seenAt)),
    rejected: result.rejected,
  };
}

describe("merge", () => {
  describe("newest wins", () => {
    it("keeps the newer agent entry and puts the asset db entry in older", () => {
      const result = merge({
        assetDb: [item("web-01", "nginx", "1.24", "2026-12-01")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.servers).toEqual([
        {
          host: "web-01",
          software: [{ name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" }],
        },
      ]);
      expect(result.older).toEqual([
        { host: "web-01", name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
      ]);
      expect(result.rejected).toEqual([]);
    });

    it("keeps the asset db entry when it is the newer one", () => {
      const result = merge({
        assetDb: [item("web-01", "nginx", "1.26", "2026-12-22")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.26", seenAt: "2026-12-22", source: "assetDb" },
      ]);
      expect(result.older).toEqual([
        { host: "web-01", name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" },
      ]);
    });

    it("does not depend on the order of items within a list", () => {
      const result = merge({
        assetDb: [
          item("web-01", "nginx", "1.25", "2026-12-20"),
          item("web-01", "nginx", "1.24", "2026-12-01"),
        ],
        agent: [],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "assetDb" },
      ]);
      expect(result.older).toEqual([
        { host: "web-01", name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
      ]);
    });

    it("lets assetDb win a tie on seenAt and puts the agent entry in older", () => {
      const result = merge({
        assetDb: [item("web-01", "nginx", "1.24", "2026-12-20")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.24", seenAt: "2026-12-20", source: "assetDb" },
      ]);
      expect(result.older).toEqual([
        { host: "web-01", name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" },
      ]);
    });

    it("lets assetDb win a tie even after name cleaning", () => {
      const result = merge({
        assetDb: [item("WEB-01 ", " NGINX", "1.24", "2026-12-20")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.24", seenAt: "2026-12-20", source: "assetDb" },
      ]);
      expect(result.older).toEqual([
        { host: "web-01", name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" },
      ]);
    });

    it("still lets a newer agent entry beat an older assetDb entry", () => {
      const result = merge({
        assetDb: [item("web-01", "nginx", "1.24", "2026-12-19")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.servers[0]?.software[0]).toMatchObject({ version: "1.25", source: "agent" });
    });

    it("puts every loser in older when there are more than two versions", () => {
      const result = merge({
        assetDb: [
          item("web-01", "nginx", "1.22", "2026-10-01"),
          item("web-01", "nginx", "1.24", "2026-12-01"),
        ],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" },
      ]);
      expect(sorted(result).older).toEqual([
        { host: "web-01", name: "nginx", version: "1.22", seenAt: "2026-10-01", source: "assetDb" },
        { host: "web-01", name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
      ]);
    });

    it("keeps different software on the same server side by side", () => {
      const result = merge({
        assetDb: [item("web-01", "nginx", "1.24", "2026-12-01")],
        agent: [item("web-01", "node", "22.11", "2026-12-20")],
      });

      expect(sorted(result).servers).toEqual([
        {
          host: "web-01",
          software: [
            { name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
            { name: "node", version: "22.11", seenAt: "2026-12-20", source: "agent" },
          ],
        },
      ]);
      expect(result.older).toEqual([]);
    });

    it("keeps the same software on different servers apart", () => {
      const result = merge({
        assetDb: [item("web-01", "nginx", "1.24", "2026-12-01")],
        agent: [item("web-02", "nginx", "1.25", "2026-12-20")],
      });

      expect(sorted(result).servers.map((s) => s.host)).toEqual(["web-01", "web-02"]);
      expect(result.older).toEqual([]);
    });
  });

  describe("name cleaning", () => {
    it("treats hosts that differ only in case and spaces as the same server", () => {
      const result = merge({
        assetDb: [
          item("web-01", "nginx", "1.24", "2026-12-01"),
          item("WEB-01 ", "openssl", "3.0.13", "2026-12-01"),
        ],
        agent: [item("  Web-01", "node", "22.11", "2026-12-20")],
      });

      expect(result.servers).toHaveLength(1);
      expect(result.servers[0]?.host).toBe("web-01");
      expect(result.servers[0]?.software.map((s) => s.name).sort()).toEqual(["nginx", "node", "openssl"]);
    });

    it("treats software names that differ only in case and spaces as the same software", () => {
      const result = merge({
        assetDb: [item("web-01", " NGINX", "1.24", "2026-12-01")],
        agent: [item("web-01", "nginx ", "1.25", "2026-12-20")],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" },
      ]);
      expect(result.older).toEqual([
        { host: "web-01", name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
      ]);
    });

    it("returns cleaned names in older too", () => {
      const result = merge({
        assetDb: [item(" WEB-01 ", " NGINX ", "1.24", "2026-12-01")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      });

      expect(result.older[0]).toMatchObject({ host: "web-01", name: "nginx" });
    });
  });

  describe("exact duplicates", () => {
    it("counts an exact duplicate in the same list once, without an older entry", () => {
      const result = merge({
        assetDb: [
          item("db-01", "postgresql", "16.2", "2026-11-20"),
          item("db-01", "postgresql", "16.2", "2026-11-20"),
        ],
        agent: [],
      });

      expect(result.servers).toEqual([
        {
          host: "db-01",
          software: [{ name: "postgresql", version: "16.2", seenAt: "2026-11-20", source: "assetDb" }],
        },
      ]);
      expect(result.older).toEqual([]);
      expect(result.rejected).toEqual([]);
    });

    it("counts an item that is only a duplicate after cleaning once", () => {
      const result = merge({
        assetDb: [
          item("db-01", "postgresql", "16.2", "2026-11-20"),
          item("DB-01 ", " PostgreSQL", "16.2", "2026-11-20"),
        ],
        agent: [],
      });

      expect(result.servers[0]?.software).toHaveLength(1);
      expect(result.older).toEqual([]);
    });

    it("counts an exact duplicate across both lists once", () => {
      const result = merge({
        assetDb: [item("db-01", "postgresql", "16.2", "2026-11-20")],
        agent: [item("db-01", "postgresql", "16.2", "2026-11-20")],
      });

      expect(result.servers[0]?.software).toHaveLength(1);
      expect(result.servers[0]?.software[0]).toMatchObject({
        name: "postgresql",
        version: "16.2",
        seenAt: "2026-11-20",
      });
      expect(result.older).toEqual([]);
    });

    it("puts a duplicated loser in older only once", () => {
      const result = merge({
        assetDb: [
          item("db-01", "postgresql", "16.2", "2026-11-20"),
          item("db-01", "postgresql", "16.2", "2026-11-20"),
        ],
        agent: [item("db-01", "postgresql", "16.4", "2026-12-19")],
      });

      expect(result.older).toEqual([
        { host: "db-01", name: "postgresql", version: "16.2", seenAt: "2026-11-20", source: "assetDb" },
      ]);
    });
  });

  describe("bad data", () => {
    const good = item("web-01", "nginx", "1.24", "2026-12-01");

    it.each([
      ["host", { software: "nginx", version: "1.24", seenAt: "2026-12-01" }],
      ["software", { host: "web-01", version: "1.24", seenAt: "2026-12-01" }],
      ["version", { host: "web-01", software: "nginx", seenAt: "2026-12-01" }],
      ["seenAt", { host: "web-01", software: "nginx", version: "1.24" }],
    ])("rejects an item missing %s and names the field", (field, bad) => {
      const result = merge({ assetDb: [good], agent: [bad] });

      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0]).toMatchObject({ source: "agent", index: 0 });
      expect(result.rejected[0]?.reason).toMatch(new RegExp(field, "i"));
    });

    it.each([
      ["not a date", "yesterday"],
      ["impossible month", "2026-13-01"],
      ["impossible day", "2026-02-30"],
      ["empty", ""],
    ])("rejects a bad seenAt (%s)", (_label, seenAt) => {
      const result = merge({ assetDb: [item("web-01", "nginx", "1.24", seenAt)], agent: [] });

      expect(result.servers).toEqual([]);
      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0]).toMatchObject({ source: "assetDb", index: 0 });
      expect(result.rejected[0]?.reason).toMatch(/seenAt/i);
    });

    it.each([
      ["host", item("   ", "nginx", "1.24", "2026-12-01")],
      ["software", item("web-01", "  ", "1.24", "2026-12-01")],
      ["version", item("web-01", "nginx", "", "2026-12-01")],
    ])("rejects a %s that is empty after trimming", (field, bad) => {
      const result = merge({ assetDb: [bad], agent: [] });

      expect(result.servers).toEqual([]);
      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0]?.reason).toMatch(new RegExp(field, "i"));
    });

    it.each([
      ["a number version", { host: "web-01", software: "nginx", version: 16, seenAt: "2026-12-01" }],
      ["a number host", { host: 1, software: "nginx", version: "1.24", seenAt: "2026-12-01" }],
      ["null", null],
      ["a string", "web-01 nginx 1.24"],
      ["an array", ["web-01", "nginx", "1.24", "2026-12-01"]],
    ])("rejects %s", (_label, bad) => {
      const result = merge({ assetDb: [], agent: [bad] });

      expect(result.servers).toEqual([]);
      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0]).toMatchObject({ source: "agent", index: 0 });
      expect(result.rejected[0]?.reason).toEqual(expect.any(String));
      expect(result.rejected[0]?.reason.length).toBeGreaterThan(0);
    });

    it("keeps the good items when some are bad, and reports each bad one with its own index", () => {
      const result = merge({
        assetDb: [good, { host: "web-02" }, item("web-03", "redis", "7.2", "2026-12-01")],
        agent: [item("web-04", "node", "22.11", "not-a-date"), item("web-01", "node", "22.11", "2026-12-20")],
      });

      expect(sorted(result).servers.map((s) => s.host)).toEqual(["web-01", "web-03"]);
      expect(result.servers.find((s) => s.host === "web-01")?.software).toHaveLength(2);
      expect(result.rejected.map(({ source, index }) => ({ source, index }))).toEqual(
        expect.arrayContaining([
          { source: "assetDb", index: 1 },
          { source: "agent", index: 0 },
        ]),
      );
      expect(result.rejected).toHaveLength(2);
    });

    it("does not let a rejected item take part in newest wins", () => {
      const result = merge({
        assetDb: [good],
        agent: [{ host: "web-01", software: "nginx", version: "9.9", seenAt: "bad" }],
      });

      expect(result.servers[0]?.software).toEqual([
        { name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
      ]);
      expect(result.older).toEqual([]);
    });
  });

  describe("edges", () => {
    it("returns empty lists for empty input", () => {
      expect(merge({ assetDb: [], agent: [] })).toEqual({ servers: [], older: [], rejected: [] });
    });

    it("returns only rejected when every item is bad", () => {
      const result = merge({ assetDb: [{}], agent: [{}] });

      expect(result.servers).toEqual([]);
      expect(result.older).toEqual([]);
      expect(result.rejected).toHaveLength(2);
    });

    it("does not change its input", () => {
      const input: Input = {
        assetDb: [item("WEB-01 ", " NGINX", "1.24", "2026-12-01")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20"), { host: "x" }],
      };
      const copy = structuredClone(input);

      merge(input);

      expect(input).toEqual(copy);
    });

    it("gives the same answer when called twice with the same input", () => {
      const input: Input = {
        assetDb: [item("web-01", "nginx", "1.24", "2026-12-01")],
        agent: [item("web-01", "nginx", "1.25", "2026-12-20")],
      };

      expect(sorted(merge(input))).toEqual(sorted(merge(input)));
    });
  });

  describe("the brief fixture", () => {
    const brief: Input = JSON.parse(
      readFileSync(new URL("../fixtures/brief.json", import.meta.url), "utf8"),
    );

    it("produces the expected servers, older and rejected", () => {
      expect(sorted(merge(brief))).toEqual({
        servers: [
          {
            host: "db-01",
            software: [{ name: "postgresql", version: "16.4", seenAt: "2026-12-19", source: "agent" }],
          },
          {
            host: "web-01",
            software: [
              { name: "nginx", version: "1.25", seenAt: "2026-12-20", source: "agent" },
              { name: "node", version: "22.11", seenAt: "2026-12-20", source: "agent" },
              { name: "openssl", version: "3.0.13", seenAt: "2026-12-01", source: "assetDb" },
            ],
          },
        ],
        older: [
          { host: "db-01", name: "postgresql", version: "16.2", seenAt: "2026-11-20", source: "assetDb" },
          { host: "web-01", name: "nginx", version: "1.24", seenAt: "2026-12-01", source: "assetDb" },
        ],
        rejected: [{ source: "agent", index: 3, reason: expect.stringMatching(/host/i) }],
      });
    });
  });
});
