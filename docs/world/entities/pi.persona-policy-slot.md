---
id: pi.persona-policy-slot
type: entity
owner: delegate
status: current
verified_at: 2026-12-09
verify: "grep -q 'export const PERSONA_ENV' lib/render-helpers.mjs && grep -q 'function personaPolicy' extensions/eyg-codemode.ts && grep -q 'persona: personaSlot.policy' extensions/eyg-codemode.ts && test -f personas/2026-12-04-crypto/policy.eyg && eyg check personas/2026-12-04-crypto/policy.eyg > /dev/null && grep -q 'EYG_PERSONA' bin/agent/persona-run.mjs && grep -q 'how-to-run-a-persona' README.md && node --input-type=module -e 'const m = await import(`./lib/render-helpers.mjs`); const d = m.personaDirs({ persona: `2026-12-04-crypto`, packageDir: `.`, cwd: `.` }); if (d.dirs[0] !== `personas/2026-12-04-crypto`) throw new Error(`package-first`); const r = m.resolvePolicy({ persona: `personas/2026-12-04-crypto/policy.eyg`, project: `p.eyg`, packageDefault: `d.eyg` }); if (r.source !== `persona`) throw new Error(`persona-wins`); const s = m.resolvePolicy({ spawner: `s.eyg`, persona: `p.eyg` }); if (s.source !== `spawner`) throw new Error(`spawner-outranks`); const names = m.policySlots({}).map(([n]) => n).join(`,`); if (names !== `session grant,spawner,persona,project settings,EYG_POLICY,package default`) throw new Error(`slot-order`); const row = m.configLines({ policy: `p.eyg`, policySource: `persona`, slots: m.policySlots({ persona: `p.eyg` }), shipped: [`agent-roots`], narrowest: `deny-all.eyg` }).find((l) => l.includes(`policy slots`)); if (!row || !row.includes(`persona (`)) throw new Error(`config-row`);' && node pi-simple-world-model/bin/world_lint.mjs"
confidence: high
sources: [lib/render-helpers.mjs, extensions/eyg-codemode.ts, personas/2026-12-04-crypto/policy.eyg, bin/agent/persona-run.mjs, guides/how-to-run-a-persona.md, guides/how-to-write-a-policy.md, test/render-helpers.test.mjs, notes/pi-codemode-persona-launcher-plan.md, docs/world/decisions/ADR-007-cascading-policy-composition.md]
supersedes: null
superseded_by: null
---

# A session started as a named persona runs under the persona's policy, and config names the slot

`EYG_PERSONA` in the pi process's environment names a persona: a name, resolved
against this package's `personas/` directory first and the session's project second,
or an absolute path to a persona directory. The persona slot reads `policy.eyg` from
the first directory that holds one, and the slot sits between the spawner and the
project key in the six-slot order: it replaces the slots below it, it does not merge
with them, per the identity axis of
`docs/world/decisions/ADR-007-cascading-policy-composition.md`. The value names the
persona, never the policy's content - a literal policy blob was proposed and rejected
in `notes/pi-codemode-persona-launcher-plan.md` ("Literal content in an env var"): a
blob has no name, every input the order takes is a path, and reviewability is the
policy's job to keep. A value that names no policy refuses the call rather than
falling through to a wider slot: the launcher asked for this boundary, and answering
with the project's policy instead would hide that the ask was never answered.

The wiring is one function, `personaPolicy` in `extensions/eyg-codemode.ts`, read at
the three places a policy is chosen: the main call, `action: "config"`, and the
subagent spawn (where the child's chain also carries the slot, and a spawner's
`EYG_SUBAGENT_POLICY` still wins for that child). The shapes are
`personaDirs`, `policySlots`, `resolvePolicy` and `configLines` in
`lib/render-helpers.mjs`; the slot table row is "Which policy a call gets" row 4 in
`guides/how-to-write-a-policy.md`, and the environment table in
`guides/tool-reference.md` names the variable.

The first persona policy is `personas/2026-12-04-crypto/policy.eyg`: the crypto
role's boundary narrows `Env` to the one variable the role's task names
(`EYG_TEST_KEY`) and refuses every file effect, `fetch`, `standard_in` and
`create_key`, following `policies/deny-all.eyg` row for row. It is self-contained
(`invariant.policy-self-contained`), `eyg check` passes on it, and the audit's
shipped-modules row (`bin/agent/audit.sh`, `eyg_modules`) covers
`personas/*/policy.eyg` with it.

`bin/agent/persona-run.mjs` binds the policy when a persona has one: the spawned
pass gets `EYG_PERSONA=<persona directory>` derived from `--persona`, and the
banner says so; the pass record names the module in `persona_policy`. A persona
whose directory holds no `policy.eyg` stays prompt-only - the script leaves the
variable unset, because naming such a directory would refuse every call in the
pass. The enforcement boundary for every launcher, in one line: a persona applied
outside a pi process that loads this package is prompt-only, because the guard
ships with this package (`guides/how-to-run-a-persona.md`).

## What one live call measured

One fresh one-shot session in this workspace, started with `EYG_PERSONA=2026-12-04-crypto`
and asked for one config call (`@measured 2026-12-08 by
EYG_PERSONA=2026-12-04-crypto pi --print --mode json --approve --no-context-files --tools eyg
--provider strata-server --model qwen4-35b-a3b-ud-iq4_xs '<one config call>'`; the
transcript is in `.ai-work/persona-config-proof/`, which the tree keeps untracked). The
workspace's `.pi/settings.json` carries `eyg.policy: "agent-roots"`, so the project
slot was filled, and the persona slot replaced it:

```text
policy in force: <pkg>/personas/2026-12-04-crypto/policy.eyg (the slot that chose it: persona)
policy slots, first that names one wins: session grant (unset) | spawner (unset) | persona (<pkg>/personas/2026-12-04-crypto/policy.eyg) | project settings (<pkg>/policies/agent-roots.eyg) | EYG_POLICY (unset) | package default (<pkg>/policies/agent-roots.eyg)
```

(`<pkg>` stands for the package's absolute path on this machine; the transcript the
rows were read from is the untracked one above.)

The name resolved against the package's `personas/` directory (the session ran in
this workspace, which loads the package), the slot read the persona's `policy.eyg`,
and `this call may narrow to` named the persona's policy as the in-force module. The
unit group `the persona slot: a name resolves against the package's personas first,
and the spawner outranks it` in `test/render-helpers.test.mjs` pins the same shapes:
package-first resolution, spawner and grant above the persona, the argument still
narrowing-only, and the config row naming the slot.

UNVERIFIED: n=1 live round, one model, one thinking level; the persona's effects were
not exercised in that session (the call was a config call, which performs nothing),
so what the crypto policy refuses has not been run end to end from a persona pass.
The refusal shapes are pinned by the shipped policies' own tests and by
`policies/deny-all.eyg`'s rows, not by a persona pass.

## Not this

- the spawner slot above it and what a child gets: `pi.subagent-spawn` and
  `guides/how-to-spawn-a-subagent.md`;
- the six-slot order itself and what is configurable per project: `pi.policy-config`;
- the decision the slot implements: `ADR-007-cascading-policy-composition.md`, and the
  plan the implementation followed: `notes/pi-codemode-persona-launcher-plan.md`;
- the persona prompt half and the launchers: `guides/how-to-run-a-persona.md`;
- dependent policies and a cascade beyond the single slot: `gap.dependent-policies-undecided`.