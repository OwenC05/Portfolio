# Round 2 reply checks

## 1. Baseline

Measured the unmodified worktree at `15eb18c`, on `OwenC05/r2-replies`, with Node 24.21.0. Written answers were switched off for the build. The Next font loader read the join’s cached font files. The Node preload permitted only loopback connections, checked DNS and socket destinations and recorded outgoing Messages requests. This matrix used no server or browser.

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run typecheck` | 0 | Route types generated. TypeScript reported no errors. |
| `npm run lint` | 0 | No ESLint warnings or errors. |
| `npm run test:assistant` | 1 | 239 passed, 1 failed, 240 total. |
| `npm run eval:assistant` | 0 | 17 of 17 retrieval fixtures passed. |
| `npm run build` | 0 | 15 of 15 pages generated. |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 30 files, 1,738,451 bytes raw, 509,923 gzip, 433,323 Brotli. |

The failing test was “written-answer typography, plate, quote and motion use the specified tokens” at `tests/assistant/holo-layout.test.cjs:954`. Its first assertion expected the answer-size token to be `0.9375rem`. The joined stylesheet sets it to `1rem`. This predates the reply changes and belongs to the answer-view lane.

## 2. Named refusals

`validateReply` now distinguishes generated, abstained and refused replies. It checks the whole citation array’s shape before content and resolves competing faults in rule order across passages. A bare JSON value, 12,000 raw characters, 2,000 answer characters and four distinct passages are hard boundaries. An unsupported provider word is checked last. Each occurrence of “Claude” or “Anthropic” must occur as a whole word in a cited passage, case-insensitively. The full passage can support the name even when the selected quote covers another sentence. The public fallback for an invalid completion remains `invalid-output`.

`node --test tests/assistant/reply-rules.test.cjs tests/assistant/backend.test.cjs` exited 0 with 53 passed. The new file gives one named case per code. A fresh Node child for each case replaced one guard in the TypeScript source returned by `fs.readFileSync`, then ran only the named test. All 13 mutations printed their application marker, exited 1 and produced the expected named assertion failure. The replacements were:

| Code | Input or change from the valid typing-project reply | In-memory challenge |
| --- | --- | --- |
| too-large | 12,000 spaces before the valid JSON | Skip the raw length guard. |
| not-json | A lone opening brace | Parse the malformed fixture as a valid abstention. |
| wrong-shape | An extra top-level property | Omit the exact key count. |
| empty-answer | Whitespace only | Skip the trimmed-answer guard. |
| answer-too-long | 2,001 letters | Skip the answer length guard. |
| markup-or-link | An answer containing an HTTPS link | Skip the existing pattern. |
| no-citations | An empty array with a factual answer | Skip the minimum citation count. |
| unknown-passage | A missing ID with a real quote | Substitute the first hit when the ID is missing. |
| quote-too-short | An exact 11-character passage | Skip the quote minimum. |
| quote-too-long | An exact 1,201-character passage | Skip the quote maximum. |
| quote-not-in-passage | An invented sentence | Skip containment. |
| too-many-citations | Five distinct supplied passages | Skip the four-passage maximum. |
| names-model | “Claude helped Owen.” with no supporting passage | Skip the answer-word guard. |

The tests also cover Claude and Anthropic separately, both names in one answer, an uncited supporting passage, inflected words, no text block, empty text, provider refusal, output cap and another stop reason. In `backend.test.cjs`, former null/direct-answer assertions now inspect the refusal or acceptance and its answer. Existing invalid inputs and public fallback checks are retained. The token-count assertion now expects the additional private rejection code. This commit still uses the old handling of abstention content and repeated quotes until task 3.

## 3. Form repairs

The new reply suite exercises these model inputs directly and through the real handler with an injected SDK transport. The handler emits retrieval-start, retrieval, generation, answer and done once each. Its public answer uses “an AI model”. Every accepted test case checks that each quote is an exact substring of the cited passage, is at least 12 characters long and has a unique passage ID.

| Model reply | Accepted public result | Repair recorded |
| --- | --- | --- |
| Abstention with an empty answer and empty citations | The site’s contact message and zero citations | None |
| Abstention with a private explanation or citations | The same contact message and zero citations | `abstention-content-ignored` |
| Two different exact quotes from one passage | The factual answer and the first quote, in its original position | `repeated-passage-dropped` |
| Straight apostrophe in `Owen's typing project` | The passage’s own `Owen’s typing project` | `quote-typography-folded` |

The folding examples exercise both quotation styles, all seven named dashes and minus, ellipses in either direction, Unicode spaces, whitespace runs, trimming and one outer pair of quote marks. Boundary offsets map matches back to original characters. A match ending partway through an expanded ellipsis, a changed word, a case change, additional punctuation and two outer pairs all fail. The size checks also apply to the restored span. A good repeat followed by an invented quote from that passage still refuses the whole reply.

The two targeted files passed 60 of 60, exit 0. In `backend.test.cjs`, the old repeated-ID refusal now requires the generated answer to contain exactly the single-reply citation. The other rejection cases are retained.

## 4. The source policy

Installed the coordinator’s supplied text verbatim. Its UTF-8 SHA-256 is `548cfad9ff27c030590dd9dd217711d6101a7611bd44832cc085d183b67aa0a0`. In `backend.test.cjs`, the old final-sentence comparison now checks the supplied wording about length and third person and pins the full policy digest. The existing independent 2,000-character hard limit and the three complete SDK request fixtures remain in force. The four targeted policy and request tests passed, exit 0. These checks establish the request contents. How a model follows the new wording still requires the owner’s preview evaluation.

## 5. Preview and local reply diagnostics

The server sends an extra sibling of `answer` only for the literal header `x-assistant-debug: reply`, on a Vercel preview or off Vercel with the local setting exactly `true`. The object contains the stop, bounded usage, outcome, rejection, repairs and first text block. A block over 12,000 characters is cut and marked. SDK errors after a transport attempt have an empty diagnostic with a refused outcome. A local no-match or disabled switch has no diagnostic. Raw content echoing the configured key, the full system policy or a protected request credential is withheld. Thinking blocks, upstream headers and arbitrary stop strings never enter the diagnostic.

At a frozen clock, the handler’s response headers matched and removing the one serialized debug key reproduced the entire ordinary NDJSON byte for byte. A production fixture with the local switch on and the debug header set reproduced the ordinary bytes directly. Missing or different headers, other Vercel environments and nonliteral local settings also passed. These were injected transports on this machine.

A test passed against the existing page parser and run owner before the endpoint change. An answer event with extra diagnostics parsed successfully. Every component-facing snapshot omitted the field and private marker, and the page request omitted the debug header. `events.ts` required no edit. The reply, backend and written-evaluation test files passed 90 of 90, exit 0. The existing private metrics equality in `backend.test.cjs` now pins the additional outcome, repairs and raw text beside the original usage, stop and validation checks.

## 6. Server logging

One reply line follows each attempted model call. Its values come from the SDK stop allow-list, checked nonnegative integer counts, validation codes and the repair list. A missing count is printed as `none`. The request still logs the configured model and the existing failure warning still logs its fixed kind. The following lines were captured from the focused test run:

```text
[assistant] Written answer reply: stop=end_turn input=812 output=233 outcome=generated rejection=none repairs=quote-typography-folded
[assistant] Written answer reply: stop=end_turn input=812 output=233 outcome=abstained rejection=none repairs=abstention-content-ignored
[assistant] Written answer reply: stop=end_turn input=812 output=233 outcome=refused rejection=not-json repairs=none
```

The existing safe-log test now sends its failure fixtures through the handler and checks the complete line against allowed values. It also excludes the question, passage, model answer, credential and policy text. The public-identity tests now require both the original request log and the exact reply line. A first focused run exposed a cancellation log arriving during the following test (63 of 64 passed). The existing cancellation assertion now waits for the pending request’s refusal log before checking its abort. The two focused files then passed 64 of 64, exit 0.

Eight further in-memory substitutions each triggered their named assertion: bypassing either final quote-length check, permitting a missing span, permitting a fifth distinct passage, reinstating the blanket name ban, requiring content on an abstention, retaining repeated passages and accepting a quote after all folded searches failed. These exercised the final repair implementation with the same child-process procedure as section 2.

## 7. Reply-check checkpoint

The first run at `b07aa15` found six TypeScript diagnostics from newer library or iteration syntax under the repository’s ES5 target (typecheck exit 2, build exit 1). Lint exited 0, assistant tests exited 1 with only the baseline typography failure, and retrieval exited 0 at 17 of 17. The script measurement on that incomplete build exited 0 but does not describe a successful build. This checkpoint uses own-property calls, array iteration and a UTF-16 surrogate-pair expression compatible with the existing compiler settings. The complete matrix below ran with the generation module at Git blob `9b24b4ae6dae1849e6e690df5424e653be5fdba8`, as committed here.

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run typecheck` | 0 | No type errors. |
| `npm run lint` | 0 | No warnings or errors. |
| `npm run test:assistant` | 1 | 266 passed, 1 failed, 267 total. The sole failure is the inherited answer-size assertion in section 1. All 27 added reply tests passed. |
| `npm run eval:assistant` | 0 | 17 of 17 retrieval fixtures passed. |
| `npm run build` | 0 | 15 of 15 pages generated, with written answers switched off. |
| `node .github/scripts/measure-studio-js-budget.mjs` | 0 | 30 files, 1,738,451 bytes raw, 509,923 gzip, 433,323 Brotli. |

The loopback-only preload recorded zero external attempts and zero socket-backed Messages requests through this checkpoint. SDK transports were injected. No browser or server was started. The seven local commits cover the baseline (`bec2b02`), named refusals (`6badcf4`), repairs (`6727c1e`), prompt (`3d928f5`), diagnostics (`f0bd01d`), logging (`b07aa15`) and this matrix checkpoint. The typography assertion belongs to the answer-view lane. No file in that lane was edited.
