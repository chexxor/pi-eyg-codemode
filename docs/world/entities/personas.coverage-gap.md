---
id: personas.coverage-gap
type: entity
owner: delegate
status: current
verified_at: 2026-12-09
verify: "node bin/agent/persona-coverage.mjs --gap --before 2026-11-30 | grep -q 'never performed: AppendFile' && node bin/agent/persona-coverage.mjs --persona 2026-11-30-delegator | grep -q 'AppendFile' && grep -q 'eyg_subagent' personas/2026-11-30-delegator/persona.md && grep -q 'extern' personas/2026-11-30-delegator/persona.md && node --test test/persona-tally.test.mjs > /dev/null && grep -q 'subagent_calls' personas/pass-records.json && node bin/agent/persona-coverage.mjs --gap | grep -q 'effects performed: 16 of 23'"
confidence: high
sources: [bin/agent/persona-coverage.mjs, bin/agent/persona-run.mjs, personas/pass-records.json, personas/2026-11-30-delegator/persona.md, extensions/eyg-codemode.ts, lib/render-helpers.mjs, test/persona-tally.test.mjs, test/render-helpers.test.mjs, notes/pi-codemode-delegator-persona.md, notes/pi-codemode-persona-coverage-residual.md]
supersedes: null
superseded_by: null
---
# A persona pass only reaches the tools the harness names, and the coverage is now printed

`bin/agent/persona-coverage.mjs` measures a persona pass against the package's own source: the
effect rows of `guides/eyg-surface.tsv`, the tools `extensions/eyg-codemode.ts` registers, and
the `ACTIONS` list the tool accepts. Its input is `personas/pass-records.json`, which is tracked,
so it answers on a fresh clone with no transcript on disk; the transcripts under
`.ai-work/personas/` are gitignored and only ever needed to rebuild a record.

- **What a pass touched is in the record.** `bin/agent/persona-run.mjs` tallies each call into
  `surface`: the effects it performed, the effects the guard refused, the actions it used, the
  tools it had, its `extern` keeps, its subagent spawns and its library calls. An effect counts as
  performed when the program named `perform Name(` and the guard did not answer that effect with a
  refusal; a call the tool never ran (a parse refusal or a type mismatch) asks nothing. Effect and
  policy name are the same effect in two spellings, so the tally maps `WriteFile` to the
  `write_file` in the refusal line (`snake` in `bin/agent/persona-run.mjs`).
- **The gap the first measurement found** (`@measured 2026-11-30 by
  `node bin/agent/persona-coverage.mjs --gap --before 2026-11-30`): across the seven passes
  recorded before the delegator persona, 8 of 23 effects were performed, `describe_function` was
  never used as an action, and `eyg_subagent` was never used as a tool. The spawner codepath -
  `policies/spawner-effects.eyg`, the roots slice, the call budget - had no persona coverage at all,
  because `bin/agent/persona-run.mjs` gave every persona session exactly the tools `--tools` names
  and its default is `eyg`.
- **The delegator persona closed the specific gap, and the residual is now seven effects**
  (`@measured 2026-12-04 by `node bin/agent/persona-coverage.mjs --gap``): effects performed are
  16 of 23, never performed are `CreateKey`, `Env`, `Exit`, `EYGParse`, `Flip`, `Sign`,
  `StandardIn`; all 7 actions and both tools are now used, with 8 extern keeps and 6 subagent
  spawns across the passes. The four unchecked effects (`CreateKey`, `EYGParse`, `Flip`,
  `Sign`) may be performed under every shipped policy but no persona task has needed them; the
  three policy-field effects (`Env`, `Exit`, `StandardIn`) are refused or unexercised. The
  residual and its trigger are `notes/pi-codemode-persona-coverage-residual.md`.
- **`--tools` is the whole tool set of a persona session.** `sessionArgv` in
  `bin/agent/persona-run.mjs` joins the list for pi; `personas/2026-11-30-delegator` runs with
  `--tools eyg,eyg_subagent`, and its two passes recorded 3 subagent spawns each and 4 and 3
  `extern` keeps (`@measured 2026-11-30 by `node bin/agent/persona-run.mjs
  --transcript <the pass's run.jsonl>``). The friction those passes showed, what was fixed in the
  package, and the before/after table are `notes/pi-codemode-delegator-persona.md`..
- **A pass that never started is only visible in its own record.** `providerErrors` in
  `bin/agent/persona-run.mjs` counts the transcript's `stopReason: "error"` rows into the record's
  `provider_errors` (`@measured 2026-12-01 by `node --test test/persona-tally.test.mjs``, whose
  fixture is one such row and pi exit 0). It is not the whole story: the same probe on a model the
  provider does not serve wrote no assistant `message_end` at all, 0 calls and exit 0 in 45.9 s,
  so `provider_errors` was 0 and only `calls: 0` showed the pass never ran (`@measured 2026-12-01
  by `pi --print --mode json --no-session --no-context-files --model strata/does-not-exist "ok"`).

## Not this

- the effect surface itself and which effects carry no policy field:
  `docs/world/entities/codemode.effect-surface.md`;
- the spawner's boundary and the narrowing policy a child runs under:
  `docs/world/entities/pi.subagent-spawn.md` and `docs/world/entities/pi.spawner-policy.md`;
- the friction a pass reported, which is the persona's own words and lives in
  `.ai-work/personas/` and `notes/`, not in this record.
