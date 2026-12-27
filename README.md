# mock-a

A minimal TypeScript API (Hono, zod, Vitest) with a /health endpoint.

## Assumptions

<!--
The questions to ask (pick 4 or 5). Ask out loud. No answer, or "your choice"?
Write the assumption here and move on.

| Ask | If they don't say, assume |
| --- | --- |
| What data is there already? A database, or do I design it? | Nothing exists; I design the tables. If there is one, ask to see the tables. |
| Can you show me one example of the input? | JSON; one example in the README. |
| What should come back? | JSON: the result plus a list of anything refused. |
| How big can it get? | A written limit: 1 to 1,000 items, 1 MB body, 50 per page. |
| Bad data: reject all, or keep the good part? | Keep the good, report the bad with a reason: 999 processed, 1 in rejected. |
| Can the same thing arrive twice? | Yes (retry, two clicks); count it once. |
| Can two requests arrive at once? | Yes (bookings, stock, payments); the database decides who wins. |
| Is there a time rule? Which timezone? | The number written down (30 days), UTC, listed as a limit. |
| Who uses it, does it need login? | Internal tool, no login today, out of scope. |
| What does done look like today? | One working endpoint or screen, with tests. |
-->

- Input: one POST with { assetDb: [...], agent: [...] }, like fixtures/brief.json. Each item: host, software, version, seenAt.
- Limits: 1 to 1,000 items per list, 1 MB body.
- Same server: host trimmed and lowercased ("WEB-01 " = "web-01"). Same for software names.
- Conflict: same server + same software, newest seenAt wins; the loser goes in "older". On a tie, assetDb wins. An exact duplicate counts once.
- Bad item (missing field, bad date): goes in "rejected" with source, index and reason; the rest still works.
- Nothing is stored, no login: internal tool.

## Plan

1. Data: nothing stored; one request in, one answer out.
2. In: POST /inventory; zod checks the envelope, then each item on its own.
3. Rejected: bad items in "rejected" with source, index, reason. A bad envelope is a 400.
4. Rules: merge(items) is a pure function: clean names, group by host with a Map, newest seenAt wins, losers into "older".
5. Out: { servers: [{ host, software: [{ name, version, seenAt, source }] }], older, rejected }.
6. Not today: storage, login, paging, comparing version numbers.

## Decisions

- A body over 1 MB gets 413 (Payload Too Large), not 400.
- Both lists need at least 1 item: an empty list is a bad envelope (400).

## Limits

## Next steps
