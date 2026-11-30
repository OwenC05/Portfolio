# Ask in the Studio — written answers

30 November 2026. Branch `r2-answers` started at `8bab24ccd97bba16bdf03a81800e53dfc25232d3`. Source search is the shipping default. The enabled production build was exercised locally with Amazon Nova Micro’s request format and a loopback fixture. All provider replies and token counts in this report are synthetic. The owner controls activation and the US$5 monthly gateway cap.

## Verification matrix

Node 24.21.0 on Windows. Each column was measured in this worktree. Both production size measurements use the switch-off build. All listed commands exited 0.

| Check | Before | After |
| --- | ---: | ---: |
| `npm run typecheck` | 0 diagnostics | 0 diagnostics |
| `npm run lint` | 0 ESLint warnings or errors | 0 ESLint warnings or errors |
| Serial Studio CPU command below | 274 passed, 0 failed | 274 passed, 0 failed |
| `npm run test:assistant` | 171 passed, 0 failed | 206 passed, 0 failed |
| `npm run eval:assistant` | 17/17 fixtures | 17/17 fixtures |
| `npm run build -- --no-lint` | 16/16 pages | 16/16 pages |
| `node .github/scripts/measure-studio-js-budget.mjs` | 1,734,999 / 509,036 / 432,540 | 1,738,514 / 510,140 / 433,603 |

Size order is raw, gzip and Brotli bytes. The increase is 3,515 raw bytes, 1,104 gzip bytes and 1,063 Brotli bytes. The check sums every generated static JavaScript file across the application, giving an upper bound on the Studio chunks. The independently built switch-on variant also generated 16/16 pages. Next’s existing lint-command deprecation and Browserslist database notices were visible during the checks.

```sh
node --test --test-concurrency=1 components/studio/scene/verify-controller.mjs components/studio/scene/verify-pilot.mjs components/studio/scene/verify-full-kit.mjs components/studio/scene/verify-render.mjs components/studio/scene/verify-types.mjs components/studio/scene/robot/verify-robot.mjs components/studio/scene/robot/verify-cleanup.mjs components/studio/scene/robot/verify-motion.mjs components/studio/scene/robot/verify-envelope.mjs
```

## Studio and browser evidence

The production page passes the same exact `true` environment check as `/ask` to its single request owner and the panel. When enabled, the panel renders the validated answer as plain paragraphs. Both the button on a card and the corresponding chip select the same run and passage key. In compact layouts an open written citation uses the space above the chat. In short landscape windows it uses the space alongside it. This keeps the original chip reachable so another press closes the passage in place.

| Production browser case | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Switch off, existing words, one live region, real passages and no generation event | Pass | Pass |
| Plain and fenced answers, retrieved card numbers in citation order, matching ink and fill, 44 px targets | Pass | Pass |
| Exact marked text, full unchanged passage, mouse and Enter toggle the chips while focus stays put | Pass | Pass |
| Uncited opacity, including hover, keyboard focus and an open card | Pass | Pass |
| First line revealed within overflowing chat after a long question, scroll position above the bottom | Pass | Pass |
| A two-paragraph announcement in a separate polite region, distinct from the status | Pass | Pass |
| Normal 180 ms transitions and reduced-motion styles, wrapping chip row | Pass | Pass |
| Model abstention with hits, contact, unplated cards, and separately zero retrieval hits | Pass | Pass |
| Invalid JSON, invented quote, 429, 402, 403, 500, oversized reply and 12-second timeout | Pass | Pass |
| Cancel during the writing phase, restored draft and field focus | Pass | Pass |

The verifier drove Chrome 158.0.8127.38 over a private DevTools pipe using a fresh temporary profile. It reads the real NDJSON response independently of the DOM. Each viewport ran one off-state question and 13 on-state questions. Every case checked focus inside the open dialog, page and sheet overflow, console errors and uncaught exceptions. Browser interactions respected the normal 12-per-minute request throttle. The two switch positions use separate production renders of the static page.

In Chrome’s accessibility tree, the existing heading reads `ASK ABOUT OWEN’S WORK` because its CSS uppercases the text. With writing enabled there are two polite nodes. Each answer paragraph occurs once across those nodes. The chip names include the source number and card name. Speech timing, interruptions and actual announcements in a screen reader remain unverified.

During verification, the baseline glass border accounted for a one-pixel difference between the chat’s client and painted widths. The verifier compares the page and scrolling body to their exact client widths and the outer glass to its border box. The desktop hover check uses the pointer. At phone dimensions Chrome forces the hover state on the rendered card, since a touch screen has no persistent hover. Both sizes use native button activation for the actual passage controls. The pointer and keyboard checks also distinguish Chrome’s native Enter keypress from a key-down carrying no character, and wait for the plate’s colour transition to finish before comparing its paint.

## Regression evidence and ownership

The original assertions all remain. The existing experience assertion still proves the initial owner has generation disabled. Its new two-mode companion sends a valid generated stream through the actual owner and checks both the owner and panel prop. The single-live-region assertion still runs against source search. Enabled tests pin the additional region, its initial presence, the status and the answer separately. The existing 403 gateway case remains adjacent to rate limiting and provider failures. A new 402 case and explicit provider refusals verify the passage fallback.

Before implementing the feature, a targeted run executed 22 new cases against the starting code. Five already passed and 17 failed, including the intentionally empty golden-markup reference used to capture the original signatures. Eight signatures now cover idle, requesting, retrieved, completed sources, open passage, no match, cancellation and error. They cover element order, public attributes and text. CSS paint and actual focus are checked separately. The checks also exercise out-of-order citations, exact Unicode-preserving passage splitting, both sides of the environment gate, retained schema bounds and the distinction between provider-token usage and a validated answer.

An offline mutation replay rejected **134 distinct source changes**. The exact-key check was also repeated, and the invented-quote mutation was rerun after the stub gained support for short passages. Coverage includes 47 panel changes, the run-state guard, both prop handoffs, 20 provider changes, two layout changes, stage opacity, 32 stylesheet changes, 16 evaluator changes and 13 stub changes. The expandable replay below contains the exact source replacements and test names.

| Shared file | Lines on this branch | Change |
| --- | --- | --- |
| `app/studio/page.tsx` | 16 | Read the server switch. |
| `components/studio/StudioExperience.tsx` | 95, 99, 111, 624 | Accept the prop and forward it to the single owner and panel. |
| `tests/assistant/studio-experience.test.cjs` | 437 and 1232–1251 | Supply the switch in the harness and exercise a valid stream in both modes. |
| `tests/assistant/studio-panel.test.cjs` | 122, 129, 183 and 1423–1612 | Pass the switch through the harness and add the two-mode panel, fingerprint and scroll regressions. |

The scene, `/ask`, `AssistantWorkbench`, the existing browser scripts and the Studio shell were outside this change. Written-answer paint uses the four specified colour and opacity tokens. Named variables carry the new dimensions and timing. Every existing hologram colour declaration retains its name and value.

## Offline evaluation

The new evaluator ran all 17 retrieval fixtures and eight policy probes through the published catalogue. It used the real generation function for the **20** questions with passages. Five returned the application’s no-source abstention before the provider boundary. The stub produced 20 validated written answers, including on policy probes where a real model should decline. That behaviour makes the need for human semantic review visible.

The stub reported 11,246 input tokens and 3,291 output tokens. Applying the supplied Nova base prices gives **US$0.00085435** for those simulated counts. The local run made no billable request. The preflight printed **US$0.120336** as the conservative maximum for the 20 eligible questions, using the full 128,000-token input window and 700 output tokens per eligible question at the highest recorded regional rates. Missing usage is counted explicitly. The model rates and context ceilings are dated 30 November 2026. [Vercel AI Gateway model catalogue](https://ai-gateway.vercel.sh/v1/models)

The script exits before inference for a missing opt-in, missing or unlisted model, missing credential or missing `--yes`. The last case prints the maximum and destination first. Each row reports mode, fallback reason, answer length, validated references and available usage. For invalid provider output the model’s citation check is false, even when the fallback excerpts correctly match the retrieved passages. The owner can review the question, answer and quotes from each row.

## Reproduce locally

From this worktree, start the stub in one PowerShell terminal.

```powershell
node scripts/assistant-stub-gateway.mjs
```

In another local PowerShell terminal, clear any inherited deployment flag or OIDC token and set the four rehearsal variables. `loopback-fixture` is an arbitrary test string accepted by the stub. The static Studio page needs the same switch at build time as the API gets when served.

```powershell
$env:VERCEL = $null
$env:VERCEL_OIDC_TOKEN = $null
$env:ASSISTANT_GENERATION_ENABLED = 'true'
$env:ASSISTANT_MODEL = 'amazon/nova-micro'
$env:ASSISTANT_GATEWAY_URL = 'http://127.0.0.1:4334/v1/chat/completions'
$env:AI_GATEWAY_API_KEY = 'loopback-fixture'
npm.cmd run build -- --no-lint
if ($LASTEXITCODE -eq 0) { npm.cmd run start -- --hostname 127.0.0.1 --port 4333 }
```

Open the Studio, open Ask and enter `What has Owen worked on at LexisNexis?`. Press a numbered chip twice. Add one marker to the same question to choose a fixture response. Supported markers are `[stub:good]`, `[stub:fenced]`, `[stub:abstain]`, `[stub:invalid-json]`, `[stub:bad-quote]`, `[stub:429]`, `[stub:402]`, `[stub:403]`, `[stub:500]`, `[stub:oversize]` and `[stub:timeout]`. The slow fixture also leaves time to press Cancel. A startup flag such as `--mode=fenced` sets the default for unmarked questions. [Local Studio](http://127.0.0.1:4333/studio)

To see the shipping experience, stop the local site with Ctrl+C, set `$env:ASSISTANT_GENERATION_ENABLED = 'false'`, rebuild and serve using the same commands. For the evaluator rehearsal, keep the stub running and the four local variables set.

```powershell
$env:ASSISTANT_LIVE_EVAL = '1'
node scripts/assistant-live-eval.mjs
node scripts/assistant-live-eval.mjs --yes
```

The first invocation exits 1 after the cost preview. To repeat the full browser suite, stop the two manually started services and run `node scripts/verify-studio-answers-browser.mjs`. It builds both variants, owns ports 4333 and 4334 and closes its own Chrome and servers. For a matching existing build, `--off` and `--on` each run just that variant.

## Commits and open decisions

| Commit | Change |
| --- | --- |
| `2ba07a1` | Nova Micro, gateway safeguards, fenced answers and the loopback fixture |
| `0164b2f` | Studio switch, written answers, citations and regressions |
| `1fed538` | Offline-tested evaluation with opt-in and cost preview |
| `bd6389d` | Valid stub citations for short excerpts |
| `7c34fdb` | Production Chrome verification at desktop and phone sizes |
| `docs(assistant): record written answer rollout and evidence` | Activation guide and this report |

The design for the answer block, the words around it and its appearance on a physical phone await Owen’s review. Real Nova output, claim support, policy compliance, deployed OIDC, observed latency, token accounting and enforcement of the monthly cap remain open. The owner’s next operational step is to set the US$5 monthly limit in the gateway dashboard and authorise a live evaluation with the public feature still off. [Switching written answers on](../../../docs/assistant-delivery.md#switching-written-answers-on)

<details>
<summary>Reproduce the in-memory mutation checks</summary>

The following Node script reads the embedded manifest from this report and runs each targeted unit test in isolation. Run it from the repository root, using a temporary `.cjs` file for the snippet. Each child intercepts source reads in memory and disables outbound fetch. The checkout remains available for the normal green run. A mutation counts only when its source was changed and a test failed.

```js
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const report = fs.readFileSync('design/assistant/direction-round2/r2-answers-report.md', 'utf8')
const manifest = JSON.parse(report.replaceAll('\r\n', '\n').split('\n<!-- answer-mutations:start -->\n```json\n').at(-1).split('\n```\n<!-- answer-mutations:end -->')[0])
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-answer-mutations-'))
const preload = path.join(dir, 'mutator.cjs')
fs.writeFileSync(preload, `const fs = require('node:fs'), { registerHooks } = require('node:module'), { fileURLToPath } = require('node:url');
const m = JSON.parse(process.env.R2_MUTATION);
const matches = f => typeof f === 'string' && f.replaceAll('\\\\', '/').endsWith('/' + m.file);
function change(s) {
  if (!s.includes(m.before)) throw Error('Mutation target missing');
  process.stderr.write('APPLIED ' + m.name + '\\n');
  return s.replace(m.before, () => m.after);
}
const orig = fs.readFileSync;
fs.readFileSync = function(f, ...args) {
  const data = orig.call(this, f, ...args);
  return matches(f) && typeof data === 'string' && !m.file.endsWith('.mjs') ? change(data) : data;
};
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  return url.startsWith('file:') && m.file.endsWith('.mjs') && matches(fileURLToPath(url))
    ? { ...result, source: change(Buffer.from(result.source).toString()) } : result;
} });
globalThis.fetch = async () => { throw Error('Offline mutation replay') };`)
try {
  for (const [group, name, before, after] of manifest.cases) {
    const [file, test, pattern] = manifest.groups[group]
    const result = spawnSync(process.execPath, ['--require', preload, '--test', '--test-isolation=none', '--test-name-pattern=' + pattern, test], {
      env: { ...process.env, R2_MUTATION: JSON.stringify({ file, name, before, after }) }, encoding: 'utf8', windowsHide: true,
    })
    const log = result.stdout + result.stderr
    if (result.status !== 1 || !log.includes('APPLIED ' + name) || !/AssertionError|TypeError|expected/.test(log)) throw Error(name + '\\n' + log)
    console.log('Rejected ' + name)
  }
} finally {
  fs.unlinkSync(preload)
  fs.rmdirSync(dir)
}
```

<!-- answer-mutations:start -->
```json
{
"groups": [
["components/studio/assistant/StudioAssistantPanel.tsx","tests/assistant/studio-panel.test.cjs","off preserves"],
["lib/assistant/run-state.ts","tests/assistant/studio-panel.test.cjs","off rejects"],
["components/studio/StudioExperience.tsx","tests/assistant/studio-experience.test.cjs","Studio passes"],
["components/studio/assistant/StudioAssistantPanel.tsx","tests/assistant/studio-panel.test.cjs","Studio copy and live regions"],
["components/studio/assistant/StudioAssistantPanel.tsx","tests/assistant/studio-panel.test.cjs","written answers preserve"],
["components/studio/assistant/StudioAssistantPanel.tsx","tests/assistant/studio-panel.test.cjs","source and no-match notes"],
["components/studio/assistant/StudioAssistantPanel.tsx","tests/assistant/studio-panel.test.cjs","a model abstention"],
["lib/assistant/generation.ts","tests/assistant/backend.test.cjs","Nova leads|three-sentence|whole JSON|configured request destination|evaluation receives|provider failures"],
["components/studio/assistant/holo/layout.ts","tests/assistant/holo-layout.test.cjs","opened written citations"],
["components/studio/assistant/assistant.module.css","tests/assistant/holo-layout.test.cjs","written-answer typography"],
["scripts/assistant-live-eval.mjs","tests/assistant/written-eval.test.cjs","live evaluation refusal|live evaluation sends"],
["scripts/assistant-stub-gateway.mjs","tests/assistant/written-eval.test.cjs","each stub marker"],
["components/studio/assistant/StudioAssistantPanel.tsx","tests/assistant/studio-panel.test.cjs","arrival scrolls|written answers preserve"],
["components/studio/assistant/holo/stage.ts","tests/assistant/holo-stage.test.cjs","written citations give CSS"],
["scripts/assistant-stub-gateway.mjs","tests/assistant/written-eval.test.cjs","stub flags select"],
["scripts/assistant-live-eval.mjs","tests/assistant/written-eval.test.cjs","evaluation distinguishes|live evaluation sends|live evaluation refusal"]
],
"cases": [
[0,"change-off-send-in-all-eight-states","send: 'Search sources'","send: 'Look up'"],
[1,"accept-unannounced-generated-answer","if (answer.mode === 'generated' && (!generationEnabled || !run.generated))","if (false)"],
[2,"disconnect-owner","useAssistantRun({ generationEnabled })","useAssistantRun()"],
[2,"disconnect-panel","generationEnabled={generationEnabled}","generationEnabled={false}"],
[3,"copy-0","Ask · sourced answers","Ask · sourced answers changed"],
[3,"copy-1","This searches Owen’s published portfolio sources. An AI model","This searches Owen’s published portfolio sources. An AI model changed"],
[3,"copy-2","Written by an AI model · from sources only","Written by an AI model · from sources only changed"],
[3,"copy-3","send: 'Ask'","send: 'Check'"],
[3,"copy-4","Ask about Owen’s work","Ask about Owen’s work changed"],
[3,"copy-5","Ask a question…","Ask a question… changed"],
[3,"remove-empty-announcer","{generationEnabled && (\n            <div","{false && (\n            <div"],
[4,"generating-copy","Writing an answer…","Waiting…"],
[4,"mode-label","mode: 'written answer'","mode: 'generated'"],
[4,"status-has-answer","{status.main && (","{written?.text}{status.main && ("],
[4,"paragraphs","written.text.split(/\\r?\\n(?:[^\\S\\r\\n]*\\r?\\n)+/)","[written.text]"],
[4,"hide-output","{written && (\n                <div","{false && (\n                <div"],
[4,"answer-attribution","from: 'From'","from: 'By'"],
[4,"answer-note","Written by an AI model from the numbered passages.","Generated."],
[4,"contact-with-answer","{!written && (result","{(result"],
[4,"extra-source-note","{result === 'sources' && !written && (","{result === 'sources' && ("],
[4,"reverse-citations","{citations?.map(({ view })","{citations?.slice().reverse().map(({ view })"],
[4,"no-zero-padding","<span>{pad(view.rank)}</span>","<span>{view.rank}</span>"],
[4,"all-cards-cited","data-cited={written ? !!quote : undefined}","data-cited={written ? true : undefined}"],
[4,"unclear-card-name",", quoted in the answer",", mentioned"],
[4,"wrong-chip-name","aria-label={`Source ${view.rank}: ${cardName(view.hit)}`}","aria-label={`Passage ${view.rank}`}"],
[4,"wrong-controlled-id","aria-controls={passageId(view.rank)}\n                        aria-label","aria-controls={cardId(view.rank)}\n                        aria-label"],
[4,"closed-chip-expanded","aria-expanded={selected === view.key}","aria-expanded={true}"],
[4,"never-update-chip-expanded","aria-expanded={selected === view.key}","aria-expanded={false}"],
[4,"stale-card-expanded","aria-expanded={open}","aria-expanded={false}"],
[4,"wrong-open-region-id","id={passageId(view.rank)}\n            className","id={cardId(view.rank)}\n            className"],
[4,"focus-redirect","onClick={() => toggle(view.key)}\n                      >","onClick={() => { toggle(view.key); focusField() }}\n                      >"],
[4,"cannot-close-chip","actions.select(run.runId, selected === key ? null : key)","actions.select(run.runId, key)"],
[4,"wrong-mark","<mark>{quote}</mark>","<mark>{hit.text}</mark>"],
[4,"missing-suffix","hit.text.slice(start + quote.length)","null"],
[5,"no-fallback-prefix","A written answer is not available right now.","Unavailable."],
[5,"change-source-note","These are matching published passages.","Sources."],
[5,"change-empty-note","Owen’s portfolio sources don’t support an answer","No answer"],
[5,"colour-source-only-cards","data-cited={written ? !!quote : undefined}","data-cited={!!quote}"],
[6,"declined-headline","No answer in these sources","No matching sources"],
[6,"declined-note","These passages do not establish an answer, so the assistant will not guess.","No answer."],
[6,"remove-contact-on-refusal","&& contactLink && (","&& !declined && contactLink && ("],
[6,"hide-refusal-cards","{run.hits.length > 0 && (","{run.hits.length > 0 && !declined && ("],
[7,"omit-nova","  'amazon/nova-micro',\n",""],
[7,"substitute-on-typo","? { model: env.ASSISTANT_MODEL!, token, gatewayUrl: gatewayUrl(env) }","? { model: 'openai/gpt-4o-mini', token, gatewayUrl: gatewayUrl(env) }"],
[7,"old-policy","at most three short sentences","several paragraphs"],
[7,"hard-limit-600","reply.answer.length > 2000","reply.answer.length > 600"],
[7,"remove-fence","JSON.parse(json)","JSON.parse(raw)"],
[7,"allow-prose","JSON.parse(json)","JSON.parse(json.slice(json.indexOf(\"{\"), json.lastIndexOf(\"}\") + 1))"],
[7,"permit-extra-key","!exactKeys(reply, ['answer', 'abstain', 'citations'])","false"],
[7,"invented-quote","!hit || !hit.text.includes(citation.quote)","!hit"],
[7,"ignore-local-override","return url.href","return GATEWAY_URL"],
[7,"override-vercel","if (env.VERCEL === '1' || !override)","if (!override)"],
[7,"allow-remote","  if (/^http:","  if (override === 'http://example.org/chat') return override\n  if (/^http:"],
[7,"allow-https","  if (/^http:","  if (override.startsWith('https:')) return override\n  if (/^http:"],
[7,"follow-redirect","redirect: 'error'","redirect: 'follow'"],
[7,"remove-json-format","{ type: 'json_object' }","{ type: 'text' }"],
[7,"402-as-auth","response.status === 401 || response.status === 403","response.status === 402 || response.status === 401 || response.status === 403"],
[7,"403-as-generic","response.status === 401 || response.status === 403","response.status === 401"],
[7,"ignore-explicit-refusal","choice?.message?.refusal || choice?.finish_reason === 'content_filter'","choice?.finish_reason === 'content_filter'"],
[7,"trust-filtered-reply","choice?.message?.refusal || choice?.finish_reason === 'content_filter'","choice?.message?.refusal"],
[7,"drop-metering","onUsage({ input: usage.prompt_tokens, output: usage.completion_tokens })","void 0"],
[7,"accept-negative-usage","usage.prompt_tokens >= 0","true"],
[8,"cover-phone-sheet","const bottom = keepChatVisible ? region.y + region.h : view.h","const bottom = false ? region.y + region.h : view.h"],
[8,"cover-short-chat","if (input.keepChatVisible && chat)","if (false && chat)"],
[9,"token-answer-size","--holo-answer-size: ","--unused-answer-size: "],
[9,"token-answer-leading","--holo-answer-leading: ","--unused-answer-leading: "],
[9,"token-answer-time","--holo-answer-time: ","--unused-answer-time: "],
[9,"token-uncited","--holo-uncited: ","--unused-uncited: "],
[9,"token-cite-target","--holo-cite-target: ","--unused-cite-target: "],
[9,"token-cite-height","--holo-cite-height: ","--unused-cite-height: "],
[9,"token-cite-width","--holo-cite-width: ","--unused-cite-width: "],
[9,"token-cite-padding","--holo-cite-padding: ","--unused-cite-padding: "],
[9,"token-cite-radius","--holo-cite-radius: ","--unused-cite-radius: "],
[9,"token-cite-size","--holo-cite-size: ","--unused-cite-size: "],
[9,"token-cite-weight","--holo-cite-weight: ","--unused-cite-weight: "],
[9,"token-cite-tracking","--holo-cite-tracking: ","--unused-cite-tracking: "],
[9,"token-plate-padding","--holo-plate-padding: ","--unused-plate-padding: "],
[9,"token-quote-radius","--holo-quote-radius: ","--unused-quote-radius: "],
[9,"allow-dimmed-hover",":not([data-dimmed='true']):is(:hover",":is(:hover"],
[9,"flat-mark","background: var(--holo-quote);","background: transparent;"],
[9,"remove-answer-animation","animation: holo-answer-in","animation: other"],
[9,"animate-position","from { opacity: 0; }","from { opacity: 0; transform: translateX(1px); }"],
[9,"ignore-reduced-motion",".answerBlock {\n    animation: none;",".answerBlock {\n    animation: always;"],
[10,"ignore-live-opt-in","env.ASSISTANT_LIVE_EVAL !== '1'","false"],
[10,"accept-unknown-model","if (!ALLOWED_MODELS.includes(env.ASSISTANT_MODEL))","if (false)"],
[10,"ignore-credential","if (!config) throw new Error('A local gateway credential is required.')","if (!config) throw new Error('unexpected')"],
[10,"skip-cost-preview","write(JSON.stringify({ model: config.model","void (JSON.stringify({ model: config.model"],
[10,"ignore-yes","if (!args.includes('--yes'))","if (false)"],
[10,"drop-policy-probe","...probes.map","...probes.slice(1).map"],
[10,"get-retrieval-wrong","hits: retrieve(item.question","hits: retrieve(\"LexisNexis\" + item.question"],
[10,"wrong-answer-length","answerLength: answer.text.length","answerLength: 0"],
[10,"count-missing-usage-as-known","requestsWithoutUsage: requests - metered","requestsWithoutUsage: 0"],
[10,"swap-token-rates","rate.input, rate.output)","rate.output, rate.input)"],
[10,"understate-cost","usd(rate.context, MAX_OUTPUT_TOKENS","usd(10, MAX_OUTPUT_TOKENS"],
[11,"wrong-citation-order","passages.slice(0, 2).reverse()","passages.slice(0, 2)"],
[11,"no-abstention","mode === 'abstain'","false"],
[11,"never-invalid-json","if (mode === 'invalid-json')","if (false)"],
[11,"quote-actually-present","if (mode === 'bad-quote' && citations.length)","if (false)"],
[11,"lose-provider-status","status: Number(mode)","status: 500"],
[11,"oversize-under-limit","'x'.repeat(33_000)","'x'.repeat(50)"],
[11,"stub-delay-too-short","15_000","10"],
[12,"scroll-to-bottom","body.scrollTop += Math.ceil(top + lineHeight - bounds.bottom)","body.scrollTop = body.scrollHeight"],
[12,"skip-above-start","if (top < bounds.top) body.scrollTop += top - bounds.top","if (top < bounds.top) return"],
[12,"scroll-already-visible","else if (top + lineHeight > bounds.bottom)","else if (true)"],
[12,"scroll-nonoverflow"," || body.scrollHeight <= body.clientHeight",""],
[12,"scroll-every-selection","}, [written])","}, [written, selected])"],
[12,"focus-on-arrival","const top = region.getBoundingClientRect().top","field.current?.focus()\n    const top = region.getBoundingClientRect().top"],
[12,"append-spurious-body-child","{generationEnabled && (\n            <div","{written && <p>Extra</p>}\n          {generationEnabled && (\n            <div"],
[12,"lose-answer-order","<div className={styles.citeRow}>","<div className={styles.answerText}>"],
[13,"stage-overrides-citation-opacity","state.writtenAnswer || card.opacity >= 1","card.opacity >= 1"],
[14,"return-plain-for-fenced","if (mode === 'fenced')","if (false)"],
[14,"ignore-flag","?.[1] ?? defaultMode","?.[1] ?? 'good'"],
[14,"ignore-question-marker","question.match(/\\[stub:([\\w-]+)\\]/)?.[1] ?? defaultMode","defaultMode"],
[15,"allow-missing-credential","ASSISTANT_GENERATION_ENABLED: 'true' })","ASSISTANT_GENERATION_ENABLED: 'true', AI_GATEWAY_API_KEY: env.AI_GATEWAY_API_KEY || 'assumed' })"],
[15,"mark-invalid-citation-valid","answer.fallbackReason === 'invalid-output' ? false","answer.fallbackReason === 'invalid-output' ? true"],
[15,"drop-fallback-reason","fallbackReason: answer.fallbackReason ?? null","fallbackReason: null"],
[15,"invalidate-source-excerpts","hit.text.includes(citation.quote)","false"],
[15,"drop-usage-record","      usage }))","      usage: null }))"],
[9,"bad-answer-face-colour","  color: var(--holo-text);\n  font-size: var(--holo-answer-size);","  color: inherit;\n  font-size: var(--holo-answer-size);"],
[9,"wrong-font-binding","font-size: var(--holo-answer-size);","font-size: 1rem;"],
[9,"wrong-line-binding","line-height: var(--holo-answer-leading);","line-height: 1;"],
[9,"no-chip-wrap",".citeRow {\n  display: flex;\n  flex-wrap: wrap;",".citeRow {\n  display: flex;\n  flex-wrap: nowrap;"],
[9,"narrow-click-target","min-width: var(--holo-cite-target);","min-width: 0;"],
[9,"short-click-target","min-height: var(--holo-cite-target);","min-height: 0;"],
[9,"unfilled-chip","background: var(--holo-cite-fill);","background: transparent;"],
[9,"wrong-chip-ink","  color: var(--holo-cite-ink);\n  font:","  color: inherit;\n  font:"],
[9,"unplated-card","padding: var(--holo-plate-padding);","padding: 0;"],
[9,"unreadable-mark","  color: inherit;\n  border-radius: var(--holo-quote-radius);","  color: initial;\n  border-radius: var(--holo-quote-radius);"],
[9,"wrong-mark-radius","border-radius: var(--holo-quote-radius);","border-radius: 0;"],
[9,"unsubdued-card","opacity: var(--holo-uncited);","opacity: 1;"],
[9,"animate-reduced-cards",".card[data-cited] .numeral {\n    transition: none;",".card[data-cited] .numeral {\n    transition: opacity;"],
[14,"take-short-first-sentence","first && first.trim().length >= 12 ? first : text","first || text"],
[14,"cite-undersized-passage","supplied.filter(({ text }) => text.trim().length >= 12)","supplied"],
[14,"write-without-citable-evidence","mode === 'abstain' || !citations.length","mode === 'abstain'"]
]
}
```
<!-- answer-mutations:end -->

</details>
