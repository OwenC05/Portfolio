# Written reply rules

The server checks a completed model reply before it sends a written answer. An accepted factual answer uses the public label “an AI model”. An accepted abstention displays the site’s own message suggesting contact with Owen. A refused completion leaves the visitor with the retrieved passages and `fallbackReason: "invalid-output"`.

## Refusal codes, in check order

| Code | First failing check |
| --- | --- |
| `too-large` | The raw text exceeds 12,000 characters. |
| `not-json` | The text does not parse as one JSON value. |
| `wrong-shape` | The object must have exactly a string `answer`, a boolean `abstain` and an array `citations`. The array can contain up to 12 objects, each with exactly two string fields, `chunkId` and `quote`. |
| `empty-answer` | A factual answer is empty after trimming whitespace. |
| `answer-too-long` | A factual answer exceeds 2,000 characters. The prompt asks the writer for under 600. |
| `markup-or-link` | The answer matches the existing HTML-tag, HTTP(S) link or Markdown link pattern. |
| `no-citations` | A factual answer has no citations. |
| `unknown-passage` | A citation names an ID outside the passages sent for this question. |
| `quote-too-short` | A supplied quote or its restored source span has fewer than 12 characters after trimming. |
| `quote-too-long` | A supplied quote or its restored span exceeds 1,200 characters. |
| `quote-not-in-passage` | The quote does not occur in its cited passage, including after the permitted typography repair. |
| `too-many-citations` | The reply cites more than four distinct passages. |
| `names-model` | The answer contains the whole word Claude or Anthropic and no cited passage contains that same whole word, ignoring case. Each name is checked independently. |

A completed `end_turn` with no text block gives `no-text`. A provider refusal or output cap gives `refusal` or `max_tokens`. Other stops give `unexpected-stop`. These also use the public `invalid-output` fallback. Transport and HTTP errors retain their existing public fallback and fixed server log kind.

## Repairs

| Repair | What the visitor gets |
| --- | --- |
| `abstention-content-ignored` | Once the shape passes, an abstention displays the site message with zero citations. Any nonempty model text or citations are discarded. The canonical empty abstention needs no repair. |
| `repeated-passage-dropped` | Every supplied citation must pass. The first quote for each distinct passage is kept, in order. A changed quote on a repeated passage still refuses the whole reply. |
| `quote-typography-folded` | Exact quotes take precedence. The fallback comparison equates straight and curly apostrophes and double quotes, the hyphen and U+2010–U+2015 or U+2212, and the ellipsis with three dots. It collapses whitespace, including no-break and thin spaces, trims the ends and removes one surrounding quotation pair from the supplied quote. A match returns the passage’s original characters. |

Every displayed factual citation is an exact substring of its passage. Case, words and other punctuation are preserved. Reviewers still need to check that the quoted words support the claim.

## Preview test view

Send `x-assistant-debug: reply` on the same-origin POST to `/api/assistant`. On Vercel (`VERCEL=1`), only `VERCEL_ENV=preview` enables the header. Off Vercel, set `ASSISTANT_DEBUG_REPLIES=true`. A Vercel production deployment ignores the header, including when the local setting is present.

After a model request, the NDJSON `answer` event can carry a sibling `debug` object. It contains `stopReason`, `usage` (input and output token counts, or null), `outcome` (generated, abstained or refused), `rejection`, `repairs` and `reply`. The first text block is retained as received up to 12,000 characters. Longer text sets `replyTruncated: true`. Missing text or a withheld credential or complete policy echo yields null. An HTTP or transport failure with no model reply has null stop, usage, text and rejection. Source search without a call has no debug field.

Both pages send ordinary requests and expose only the public answer in component state. Server reply logs include stop, token counts, outcome, rejection and repairs. The raw reply is available through the test view. [Preview evaluation instructions](assistant-delivery.md#switching-written-answers-on)
