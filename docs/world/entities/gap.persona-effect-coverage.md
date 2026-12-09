---
id: gap.persona-effect-coverage
type: entity
owner: delegate
status: current
verified_at: 2026-12-09
verify: "node bin/agent/persona-coverage.mjs --gap | grep -q 'never performed: CreateKey' && grep -q 'up to six concrete changes' personas/2026-11-30-delegator/persona.md"
confidence: medium
sources: [bin/agent/persona-coverage.mjs, personas/pass-records.json, guides/eyg-surface.tsv, notes/pi-codemode-delegator-persona.md, personas/2026-11-30-delegator/persona.md]
supersedes: null
superseded_by: null
---
# Seven effects have never been asked for by any persona pass

`bin/agent/persona-coverage.mjs` unions every effect performed across the recorded persona passes
and subtracts it from the 23 effect rows of `guides/eyg-surface.tsv`. Across the nine passes
recorded in `personas/pass-records.json`, `CreateKey`, `Env`, `Exit`, `EYGParse`, `Flip`, `Sign`
and `StandardIn` are never performed (`@measured 2026-11-30 by
`node bin/agent/persona-coverage.mjs --gap``). The delegator persona raised the number from 8 to
14 effects in its own pass by naming effects no earlier task asked for, so the hole is the persona prompt, not the
tool: a persona that never asks for an effect gives no evidence about it.

The pass that surfaced this is the delegator pass; its friction and the fixes it produced are
`notes/pi-codemode-delegator-persona.md`.

**Trigger to close the row:** a persona whose task needs the network (`Fetch`), the environment
(`Env`), a key (`CreateKey`/`Sign`) or a deliberate exit, or a run in which the model reaches an
effect none of the prompts names. Until then the row is a measurement, not a bug.

## Not this

- which effects exist and which carry no policy field:
  `docs/world/entities/codemode.effect-surface.md`;
- the spawner's own boundary, which no persona touched before this one:
  `docs/world/entities/pi.subagent-spawn.md`.
