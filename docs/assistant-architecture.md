# Portfolio assistant architecture

Implementation snapshot: 15 November 2026. The available baseline is published-source search. Owen chose to keep generation off after account onboarding required card verification. No inference calls, card entry or credit purchase formed part of this delivery. Live answer quality remains unverified.

## Sources and retrieval

`lib/knowledge/catalog.ts` is the explicit, versioned publication allowlist. Pages and the assistant share its records. Retrieval checks `publication === 'published'` again at its own boundary. It does not scan the filesystem, ingest a CV, or index editorial drafts, employer files or learner notes. See [content authoring](content-authoring.md).

`lib/assistant/retrieval.ts` implements lexical matching, not embeddings or a vector database. Queries and sources share conservative plural/apostrophe normalization, a fixed stop-word list and eleven explicit term families for common visitor vocabulary. A bounded phrase rule recognizes boosted trees and gradient boosting. Each distinct normalized query term contributes 2 points for passage presence, 3 for heading presence and 2 for title/tag presence. The sum is divided by the square root of the query term count. Scores measure this matching rule, not factual confidence. Unlisted synonyms, paraphrases and non-English text can still be missed; broader matching can also return incidental context.

Standalone hits require a score of at least 1.5. Selection may include at most one directly overlapping limitation passage from an already matched source, retaining its real lexical score even below that threshold. Its anchor must have two direct term matches; the companion needs one and a heading containing limit/limits/limitations, validation or disclosure. It fills a free slot or replaces a removable duplicate-source hit, preserving the anchor and other sources' sole hits. This is a coverage heuristic, not proof of semantic relevance; it can displace useful context. Final passages sort by score, then chunk ID, with at most four hits. See the [retrieval repair evidence](assistant-retrieval-repair.md) for measured coverage and context costs.

Sections are sliced at fixed 1200 JavaScript string units. IDs are `record-id:section-id:slice-index`; links point to the published section anchor. Stable IDs identify locations, not immutable content: record the catalogue version when evaluating. Slices can split a sentence; that is a baseline limitation. Selected passage text totals at most 4800 string units.

Complete profile and education questions receive bounded query expansion. An exact normalized record slug or title adds two points per passage after the normalized token score, so a named employer's sections need not repeat its name. These are transparent lexical heuristics, not semantic embeddings.

## Request and event path

`POST /api/assistant` accepts only `{"question":"..."}` as JSON. It validates the canonical Origin against the request scheme and Host authority, falling back to the URL host only when Host is absent. This handles Next.js reconstructing a local URL with `localhost` while the browser uses `127.0.0.1`. Forwarded host/protocol headers are ignored; opaque, malformed and cross-site browser origins are rejected. This is not authentication. Bodies are limited to 4096 bytes, with a nonempty question of at most 600 JavaScript string units after trimming. Errors use a JSON `{error}` response with 400, 403, 413, 415 or 429 status.

Successful responses use newline-delimited JSON, with these actual events:

1. `retrieval-start` carries the question.
2. `retrieval` carries selected hits and measured retrieval duration.
3. `generation` appears only when a configured provider call is started.
4. `answer` carries `sources`, `generated` or `abstained` mode, text and citations.
5. `done` carries elapsed request-processing duration.

The contract is exported from `lib/assistant/types.ts`. No artificial delays or reasoning trace are produced. Request or response cancellation aborts an active provider request. Responses are marked `no-store`; application code does not log credentials or conversations. This does not describe the hosting provider's separate logging or retention configuration.

The client validates required fields, nested hits and citations, answer modes and timings before rendering. The shared reducer also checks event order, the server-rendered generation switch, chunk identity and exact quotes against the current retrieval. The Studio renders written text as paragraphs and links citation chips to those same passage cards. Schema and reference checks cannot determine whether a passage supports a claim.

## Optional generation

The server uses the official Anthropic TypeScript SDK and sends a Messages request to `https://api.anthropic.com/v1/messages`. Both static pages and the API use the same environment check. Writing requires `ASSISTANT_GENERATION_ENABLED=true`, an allowed `ASSISTANT_MODEL` and a nonempty server-side `ANTHROPIC_API_KEY`. Supported models are `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`. The owner chooses the model after evaluation. [Switching written answers on](assistant-delivery.md#switching-written-answers-on)

The SDK receives an explicit base URL and refuses redirects. Outside Vercel, `ASSISTANT_CLAUDE_BASE_URL` can select a plain HTTP fixture on `127.0.0.1` or `localhost`. One request has a 12-second deadline, zero retries and a 1,024-token output limit covering text and thinking. The route declares a 20-second maximum duration.

The system instruction treats the question and passages as untrusted data and requests at most three short sentences under 600 characters. The single user message carries only the question and the selected passage IDs and texts. Low effort and a strict JSON output format apply to every model. On `end_turn` the server locates the text block, parses bare JSON and checks exact keys, field types, the independent 2,000-character answer limit, at most four unique selected IDs, and quotes of 12–1,200 characters copied exactly from their passages. It rejects links and markup in written answers. A valid abstention has no citations and uses the application's fixed contact suggestion. [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

A refusal, truncated reply, invalid answer, expired deadline or API failure returns the existing sources-only answer. Logs give a category for authentication, permission, throttling, overload, billing or another failure. The HTTP response carries the existing bounded fallback reason. [API errors](https://platform.claude.com/docs/en/api/errors)

## Operational limits and runbook

Throttling allows 12 requests per minute per key in one process and stores at most 512 active keys. Vercel mode uses `x-vercel-forwarded-for`; other environments share a local key. It depends on the platform supplying a trustworthy proxy header. Process restarts, parallel instances and different client keys bypass any global limit. This is neither a distributed quota nor a spend cap; shared abuse controls and deployment account settings need separate verification before enabling public inference.

1. Keep generation disabled while installing dependencies and running the [evaluation checks](assistant-evaluation.md).
2. Start the application with `npm run dev`. Use its `/ask` page for same-origin requests. A direct HTTP test must set Origin to the exact scheme, host and port it requests.
3. Check the browser network stream: source mode should have no `generation` event and should link to published section anchors.
4. For 403, check Origin/proxy URL handling; for 400/413/415, check request shape and bounds; for 429, wait for the process window to expire. An unavailable generated answer is an expected fallback, not proof of a provider outage.
5. Only after account eligibility is established, configure an allowlisted model and perform a separately recorded live evaluation. Never put credential variables in browser code or use a paid fallback to make the check pass.
6. Disable generation again if live validation fails; source search remains available. Record catalogue version, model/configuration and validation evidence without secrets.
