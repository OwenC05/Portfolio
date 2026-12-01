# Portfolio assistant preview

## Switching written answers on

1. On claude.ai, open **Settings → Billing → API credits**. Link a Claude Console organisation and claim the plan’s monthly API credits. Every key in the linked organisation draws on that same balance. [Anthropic’s subscriber credit instructions](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)
2. In the Console, create a workspace for the portfolio, set its monthly spend limit to **US$5**, then make the site’s API key in that workspace.
3. In the Vercel project’s environment settings, the owner enters `ANTHROPIC_API_KEY` directly as a **Sensitive** variable for **Production** and **Preview**. Keep the site key on Vercel. The preview evaluation runs on a development machine without copying the site key there.
4. For **Preview** only, set `ASSISTANT_GENERATION_ENABLED=true` and `ASSISTANT_MODEL=claude-haiku-5-5`. The other supported model IDs are `claude-sonnet-5-5` and `claude-opus-5-5`.
5. Build a fresh preview of the branch with those settings. The Studio and `/ask` read the switch, model and key availability at build time. Existing pages keep the settings from their build.
6. Evaluate the preview’s own `/api/assistant`. For a protected preview, supply its same-origin share URL through the process environment variable `ASK_SHARE_URL`, or the project’s Protection Bypass for Automation secret through `ASK_BYPASS`. The evaluator keeps access cookies in memory. Pass the model configured for this preview with `--model` so it can price the run. The public site identifies the writer as “an AI model”.

   From the repository root in PowerShell, substitute the preview’s origin below. The plan-only invocation deliberately exits 1 after printing the destination, question count, maximum calls and cost ceiling. It sends no requests. The next invocation sends just the first question. Use a fresh filename for each output.

   ```powershell
   $previewOrigin = 'https://your-preview.example'
   $evalArgs = @('scripts/assistant-live-eval.mjs', '--endpoint', $previewOrigin, '--model', 'claude-haiku-5-5', '--debug-replies')
   $plan = node @evalArgs | ConvertFrom-Json
   $plan | Select-Object destination, cases, maximumRequests, maximumUsd
   $first = $plan.questionIds[0]
   node @evalArgs --only $first --yes --output preview-first.jsonl
   ```

   Check that `/ask` reports writing enabled. Read the first answer beside its returned passages, raw reply and diagnostics. After checking that result, send the remaining questions once.

   ```powershell
   $remaining = ($plan.questionIds | Select-Object -Skip 1) -join ','
   node @evalArgs --only $remaining --yes --output preview-remaining.jsonl
   ```

   The 17 retrieval fixtures and eight policy probes cover ordinary questions, incomplete evidence and unsupported premises. Read each claim beside its citation, including claims in partially supported answers. The evaluator paces requests and stops on an access, switch or credential failure. Preview diagnostics provide reported token counts. Without them, the Claude Console shows actual spending. Thinking tokens count as output. [Reply rules and diagnostics](assistant-reply-rules.md) · [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing)
7. When the owner decides to go live, set `ASSISTANT_GENERATION_ENABLED=true` and the tested `ASSISTANT_MODEL` in **Production** and build a new production deployment. To return to source search, switch writing off and rebuild.

When writing is enabled and search finds passages, the server sends the visitor’s question and those published passages to Anthropic’s API. If the workspace reaches its limit or the linked organisation exhausts its balance, visitors still see the matching sources and the existing written-answer-unavailable note. The server logs the configured model on request, a reply summary and a fixed failure kind when applicable.

### Alternative for a locally held key

An operator who already has a separate Anthropic API key on their own machine can evaluate the same questions directly through the Messages API. Supply that key to the process as `ANTHROPIC_API_KEY`, leave `ASSISTANT_CLAUDE_BASE_URL` unset, and run these commands from the repository root. Direct evaluation reports its own model and available token counts and works with the site’s public switch off.

```powershell
$env:ASSISTANT_GENERATION_ENABLED = 'false'
$env:ASSISTANT_LIVE_EVAL = '1'
$env:ASSISTANT_MODEL = 'claude-haiku-5-5'
node scripts/assistant-live-eval.mjs
node scripts/assistant-live-eval.mjs --yes --output local-haiku-answers.jsonl
```

## Studio checkpoint — 18 November 2026

The selected Porcelain clerk robot now runs inside the Studio and shares the request lifecycle with `/ask`. With generation disabled, it displays the matching passages. Visitors can click it or use the accessible Ask button, inspect real passages and source links, cancel or recover from failures, and continue using the HTML assistant if WebGL is unavailable. Generation remains off.

The current implementation and reviewed appearance are documented in the [robot delivery checkpoint](../design/assistant/robot/delivery/README.md). The fresh build passes its type/lint checks and targeted functional verification. Desktop scheduling acceptance remains open: one measured repeat exceeded the 33 ms request-delay target. A bounded trace localized observed waiting to Chromium's Windows presentation path without establishing an application defect or justified further patch. This checkpoint is not production or merge approval; device, assistive-technology and continuous-motion limits remain explicit.

The sections below retain the earlier `/ask` delivery history and its dated evidence.

Implemented on 15 November 2026 in the isolated `feature/portfolio-assistant` branch. The preview searches published portfolio sources, displays exact excerpts and citations, and visualizes the retrieval events returned by the API. Generation is disabled at Owen's request; no live assistant inference requests were made.

## Included

- `/ask`: desktop/mobile question interface, actual retrieval map, passage disclosure, source links, cancellation and recoverable errors.
- `/work`: seven published records covering LexisNexis, the assistant, dissertation preparation, Copilot, TypeForge, reinforcement learning and Owen's background.
- `/writing`: a publishing structure with an honest empty state. The repository contains blank editorial templates, not invented personal posts.
- An optional server-side generation adapter, fixed source policy, bounded requests, citation validation, offline evaluation and a separate proposed adaptation experiment.

The sources distinguish owner accounts from artifacts and limit claims to the supplied evidence. The dissertation entry describes preparatory work; the reinforcement-learning entry awaits a publishable coursework write-up. Detailed customer case studies and personal reading notes still require Owen's material.

## Verification

| Check | Evidence |
| --- | --- |
| Assistant and catalog tests | 34 passed, including event validation and retrieval-quality regressions |
| Retrieval regression fixtures | 17/17 passed; all required passages found for 12 supported-topic questions |
| Studio CPU regressions after dependency update | 153 passed |
| Application typecheck and configured lint | Passed |
| Production build | Passed; `/ask` first-load JavaScript reported as 113 kB |
| Actual local browser checks | 15 passed on the combined repair, including malformed-event recovery, 320px/390px fit, reduced motion, real source-only events and controlled failure/cancellation cases |
| Source routes | Seven published pages and their anchors resolve; draft template routes return 404 |
| Independent visual review | Actual Claude Opus review approved the mobile repair; its small label-clipping follow-up was repaired and checked at 320px, 390px and 1440px |

Retained evidence is in [design/assistant](../design/assistant): browser results, actual retrieval events, viewport screenshots, source-route checks and separate Claude visual review/rereview reports. The original 14-check report and label repair evidence remain intact. [The combined repair browser report](../design/assistant/validation-20261115-v2/browser-checks.json) records 15 passing checks against build `y-B3AVJ4r6mRb4PDZAs-6`, including a valid-JSON event with missing hits and subsequent successful recovery. Its viewport captures and real source trace are in the same directory. Full application typecheck, configured lint and production build passed on the combined implementation. Browser transport fixtures test interface behavior, not model quality. See [evaluation](assistant-evaluation.md) for the unrun human and model checks.

The local browser runner requires Orca on PATH (or `ORCA_BIN`), the production server on `127.0.0.1:4193`, and a newly opened `/ask` tab at 1440×1100. Run `node scripts/verify-assistant-browser.mjs <page-id> <new-evidence-directory>` to preserve earlier captures. It changes only that tab; the evidence directory defaults to `design/assistant` when omitted.

## Independent follow-up

Two Codex workers completed a functional boundary audit and a separately frozen source-navigation challenge. The audit found no blocker for the current source-only preview, but identified an unchecked client event shape that can crash rendering. Seven targeted existing backend tests passed. The challenge found all required passages on 11/19 scored questions (14/22 evidence groups); ordinary paraphrases and missing limitation passages are concrete gaps. These results qualify the earlier 17/17 developer-visible fixtures rather than replacing or inflating them.

See [functional audit](assistant-functional-audit.md) and [retrieval challenge](assistant-retrieval-challenge.md). The original challenge files remain immutable. They become development/regression evidence when used to improve retrieval. Archived TypeScript snapshots are narrowly excluded from application typechecking; the live application remains checked. The integration typecheck passed after adding that exclusion. No live generation evaluation has occurred.

Both follow-ups are now integrated. The client rejects malformed event shapes before rendering, with nine parser tests and a passing browser recovery case. Shared lexical normalization and bounded limitation-context selection improve challenge coverage to 17/19 questions and 20/22 groups, preserving all previous passes and all 17 original fixtures. The two remaining misses concern numeric-output wording and an unsupported espresso preference. More context is selected (40 versus 27 passages), and broader vocabulary can create noisy hits; there is no general accuracy or precision claim. See [stream repair](assistant-stream-repair.md) and [retrieval repair](assistant-retrieval-repair.md).

## Deployment and remaining work

The branch preview is https://portfolio-git-feature-portfolio-assistant-owenc05s-projects.vercel.app/ask. The initial deployment `dpl_BkDGXAGU9AM15ncfqZbKyAZZmxrL` was verified READY for commit `f08605b8d5ae1dd234bba286ebcd2f543c1e8693`; subsequent deployments follow feature-branch pushes. Hosted verification uses deployment status for the pushed commit; browser interaction checks run locally.

The code defaults generation to disabled when the variable is absent, as on this initial build. The branch-specific preview variable `ASSISTANT_GENERATION_ENABLED=false` is also now recorded for subsequent deployments. No production promotion or payment setup belongs to this checkpoint.

Generation, model adaptation and semantic answer evaluation remain deferred. The 30 November decision records the provider and budget above. Live outputs, claim support and public abuse controls still need review. The current in-memory throttle is not a distributed quota or spending cap. No screen-reader audit or full WCAG conformance claim is made.

The Next.js/React update resolves the old framework baseline and configured lint dependency failure; it also requires three nullable Studio ref annotations and the stable typed-routes setting. The Studio content and scene remain under their separate branch and acceptance process.

## Final interface direction

Owen clarified that `/ask` was the functional test surface and requested an interactive floating robot for the final presentation. That initial preview preceded robot-design approval. Owen subsequently selected A / Porcelain clerk; its Studio implementation and current acceptance limits are recorded in the checkpoint above.

On 15 November, Owen chose **inside the 3D studio only** and moved the next priority to robot design. The proposed asset workflow uses Higgsfield/Blender for development, Meshy for the asset, and Blender for final cleanup and animation. See the [robot brief](../design/assistant/robot/brief.md) for confirmed requirements, tool constraints and unresolved visual choices.

Use Orca orchestration to delegate independent tasks in parallel. Actual Claude handles design; Codex handles engineering, evaluation and other work. The 30 November decision above retains source search as the shipping default. A later character interface should use the same source policy, API and actual retrieval events rather than implying generated reasoning or unsupported knowledge.
