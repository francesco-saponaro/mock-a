import { z } from "zod";

export type Source = "assetDb" | "agent";

export type Software = { name: string; version: string; seenAt: string; source: Source };
export type Server = { host: string; software: Software[] };
export type OlderEntry = Software & { host: string };
export type Rejected = { source: Source; index: number; reason: string };

export type MergeInput = { assetDb: unknown[]; agent: unknown[] };
export type MergeResult = { servers: Server[]; older: OlderEntry[]; rejected: Rejected[] };

const cleanName = z.string().trim().toLowerCase().min(1, "must not be empty");

const itemSchema = z.object({
  host: cleanName,
  software: cleanName,
  version: z.string().trim().min(1, "must not be empty"),
  seenAt: z.union([z.iso.date(), z.iso.datetime({ offset: true })], {
    error: "must be a date (YYYY-MM-DD) or an ISO date-time",
  }),
});

function describe(error: z.ZodError): string {
  return error.issues
    .map((issue) => (issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("; ");
}

// Pure: reads the input, never changes it. Sources are read assetDb first, so on a tie
// (same seenAt) the assetDb entry is already in place and keeps its spot.
export function merge(input: MergeInput): MergeResult {
  const winners = new Map<string, Map<string, Software>>();
  const older: OlderEntry[] = [];
  const rejected: Rejected[] = [];
  const seen = new Set<string>();

  const sources: [Source, unknown[]][] = [
    ["assetDb", input.assetDb],
    ["agent", input.agent],
  ];

  for (const [source, items] of sources) {
    items.forEach((raw, index) => {
      const parsed = itemSchema.safeParse(raw);
      if (!parsed.success) {
        rejected.push({ source, index, reason: describe(parsed.error) });
        return;
      }

      const { host, software: name, version, seenAt } = parsed.data;
      const key = JSON.stringify([host, name, version, seenAt]);
      if (seen.has(key)) return;
      seen.add(key);

      const entry: Software = { name, version, seenAt, source };
      const byName = winners.get(host) ?? new Map<string, Software>();
      winners.set(host, byName);

      const current = byName.get(name);
      if (current === undefined) {
        byName.set(name, entry);
      } else if (Date.parse(seenAt) > Date.parse(current.seenAt)) {
        older.push({ host, ...current });
        byName.set(name, entry);
      } else {
        older.push({ host, ...entry });
      }
    });
  }

  const servers = [...winners].map(([host, byName]) => ({ host, software: [...byName.values()] }));
  return { servers, older, rejected };
}
