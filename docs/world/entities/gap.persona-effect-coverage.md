---
id: gap.persona-effect-coverage
type: entity
owner: delegate
status: current
verified_at: 2026-12-09
verify: "node bin/agent/persona-coverage.mjs --gap | grep -q 'never performed: CreateKey, StandardIn' && grep -q 'up to six concrete changes' personas/2026-11-30-delegator/persona.md"
confidence: medium
sources: [bin/agent/persona-coverage.mjs, personas/pass-records.json, guides/eyg-surface.tsv, notes/pi-codemode-delegator-persona.md, personas/2026-11-30-delegator/persona.md, personas/2026-12-04-crypto/persona.md]
supersedes: null
superseded_by: null
---
# Two effects have never been asked for by any persona pass

`bin/agent/persona-coverage.mjs` unions every effect performed across the recorded persona passes
and subtracts it from the 23 effect rows of `guides/eyg-surface.tsv`. The 2026-12-09 crypto pass -
the first run under a persona policy, 36 calls, exit 0 - performed `Env`, `Exit`, `EYGParse`,
`Flip` and `Sign`, so the never-performed list moved from seven effects to two:
`CreateKey` and `StandardIn` (`@measured 2026-12-09 by
`node bin/agent/persona-coverage.mjs --gap``, against the ten passes in
`personas/pass-records.json`). The delegator persona raised the number from 8 to 14 effects in its
own pass by naming effects no earlier task asked for, so the hole is the persona prompt, not the
tool: a persona that never asks for an effect gives no evidence about it.

The two that remain are named by what stopped them. `CreateKey` was asked for by the crypto task
and refused by its own persona policy - the boundary names the effects the role needs, and key
generation was not one of them - so no pass can perform it until a persona's policy allows it and
its task needs it. `StandardIn` has no persona task that reads a stream yet.

The pass that first surfaced the row is the delegator pass; its friction and the fixes it produced
are `notes/pi-codemode-delegator-persona.md`. The pass that moved it is the crypto pass, recorded
in `personas/pass-records.json` with `persona_policy` set.

**Trigger to close the row:** a persona whose task needs the network (`Fetch`), a key
(`CreateKey`) or a stream (`StandardIn`), or a run in which the model reaches an effect none of
the prompts names. Until then the row is a measurement, not a bug.

## Not this

- which effects exist and which carry no policy field:
  `docs/world/entities/codemode.effect-surface.md`;
- the spawner's own boundary, which no persona touched before this one:
  `docs/world/entities/pi.subagent-spawn.md`.
