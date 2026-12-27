import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { merge } from "./merge.js";

export const app = new Hono();

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_ITEMS = 1000;

// Only the envelope is checked here; merge checks each item on its own and reports the bad ones.
const itemList = z.array(z.unknown()).min(1).max(MAX_ITEMS);
const envelopeSchema = z.object({ assetDb: itemList, agent: itemList });

app.get("/health", (c) => c.json({ status: "ok" }));

app.post(
  "/inventory",
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) => c.json({ error: "Body is larger than 1 MB" }, 413),
  }),
  async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Body is not valid JSON" }, 400);
    }

    const envelope = envelopeSchema.safeParse(body);
    if (!envelope.success) {
      return c.json({ error: z.prettifyError(envelope.error) }, 400);
    }

    return c.json(merge(envelope.data));
  },
);
