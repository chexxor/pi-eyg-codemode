---
name: pi-codemode-persona-launcher-plan
description: The plan for applying a persona to a subagent or to any session a launcher starts - what works today prompt-only, the naming seam ADR-007 left open, and the six tasks that bind a persona's policy to every launcher
date: 2026-12-08
---

## The question this answers

Operator, 2026-12-08: is `bin/agent/persona-run.mjs` necessary to use the personas
feature, and can a persona be applied to a subagent - a bash-spawned headless pi
subprocess, a pi extension's subagent, or a subagent native to another harness
(tau at `~/Git/tau/`, hermes, ohmypi)?

## The fact that decides it

`persona-run.mjs` is not the mechanism; it is one launcher. A persona is a markdown
file (`personas/<name>/persona.md`), and "running a persona" is handing that file to
a fresh session. The script adds three things and no more (`sessionArgv` and
`runPass` in `bin/agent/persona-run.mjs`, read 2026-12-08): a wall cap that kills
the pass, the transcript parked on disk, and the tally/record upsert that makes the
pass evidence. Drop the script and the persona still runs; drop the persona file and
there is nothing to run.

The second fact bounds every case below: the **policy** half of a persona is decided
but not implemented. ADR-007 (`docs/world/decisions/ADR-007-cascading-policy-composition.md`,
commits `302aafc`/`d3daeaa`) names `personas/<name>/policy.eyg` as a slot between the
spawner and the project key, but `policySlots` in `lib/render-helpers.mjs:690` takes
exactly five arguments (`grant, spawner, project, env, packageDefault`) and no persona
slot exists, and no `personas/<name>/` directory holds a `policy.eyg` today
(`ls personas/2026-11-30-delegator personas/2026-12-04-crypto`, 2026-12-08: each
holds `persona.md` only). So today a persona binds a prompt; the boundary that comes
with it arrives with the implementation tasks below.

## What works today, prompt-only, with no code change

1. **Bash-spawned headless pi.** pi itself takes the persona as a system prompt:
   `--append-system-prompt <text|path>` (verified 2026-12-08 by `pi --help`). In a scratch project that declares
   this package: `pi --print --no-context-files --tools eyg --append-system-prompt
   <repo>/personas/2026-12-04-crypto/persona.md "<task>"`. That is the same argv
   `persona-run.mjs` spawns with, minus the cap and the tally.
2. **A pi extension's subagent.** The package's own `eyg_subagent` carries only a
   `task` string, but the child sees the project's files, so the task can name the
   persona file ("read and follow `<abs>/personas/<name>/persona.md`, then ..."). A
   custom extension that spawns pi itself passes `--append-system-prompt <persona>`
   in argv. Either way the child's *policy* is still the spawner's: `childEnvOverrides`
   (`lib/render-helpers.mjs:1270`) sets `EYG_POLICY`, `EYG_SUBAGENT_POLICY`, roots,
   depth, effects and max calls, and `extensions/eyg-codemode.ts:1726-1734` mutates
   `process.env` around `pi.exec` - the rest of the parent's env inherits to the
   child, but nothing sets a persona policy, because the slot does not exist yet.
3. **Another harness's subagent.** A persona is harness-agnostic markdown. Tau has
   its own role system - named aliases for model and behavior settings plus a
   sub-task-role catalog (`~/Git/tau/docs/agent-roles.md`, read 2026-12-08) - so a
   persona can be mapped to a tau role's prompt. But tau carries no EYG
   integration: `grep -rlin eyg` over `~/Git/tau/docs/`, `README.md` and
   `FEATURES.md` returns nothing (2026-12-08), and hermes/ohmypi are not checkouts
   under `~/Git/` (2026-12-08). A subagent in such a harness that never spawns pi
   gets the persona's prompt and none of this package's boundary - its effects are
   not policy-decided, because the guard ships with this package. The rule for any
   harness: if it can spawn pi, case 1 applies inside it; if it cannot, the persona
   is prompt-only there.

## The plan: bind the policy to every launcher

Task 5 of `notes/pi-codemode-cascading-permissions-research.md` already owns the
persona seam; this note fills the one thing ADR-007 left open - **how a session is
"started as a named persona"** - and adds the launcher surface. Ordered; each task
names the file it moves.

1. **Name the seam: `EYG_PERSONA=<name>`.** A proposal, not yet decided: env is the
   one surface every launcher can reach - bash sets it, an extension's `pi.exec`
   inherits it through `process.env`, any harness that spawns pi can pass it - and
   it matches the existing env surface (`EYG_POLICY`, `EYG_SUBAGENT_POLICY`,
   `EYG_ALLOWED_ROOTS`). ADR-007 already rejected a settings key for the policy's
   location, so env is the decision-consistent choice. Done when the name is written
   into the guide's slot table as the persona slot's source.
2. **Add the slot.** `policySlots` in `lib/render-helpers.mjs` gains `persona`
   between `spawner` and `project`; `resolvePolicy` reads `EYG_PERSONA`, resolves
   the policy file, and skips the slot when it names nothing - the rule every slot
   already follows. Open question task 1 must answer first: resolve
   `personas/<name>/policy.eyg` against the package directory (the package ships the
   personas, and a subagent in another project should reach them) or against the
   session's project (a project may ship its own personas). Recommendation: package
   directory first, project directory as fallback, and record the answer in the slot
   table. Done when `action: config` names the slot under `EYG_PERSONA` - the
   research note's own done-criterion for task 5.
3. **Write the first `policy.eyg`.** One persona directory gets a policy module -
   self-contained, importing nothing (`invariant.policy-self-contained`) - and
   `eyg check` passes on it, the way the audit's shipped-modules row checks the rest.
4. **Propagate through the spawner.** `childEnvOverrides` inherits the rest of
   `process.env`, so `EYG_PERSONA` reaches children with no change; the spawner slot
   sits above the persona slot, so a spawner-named `EYG_SUBAGENT_POLICY` still wins
   (replace, deny-wins - ADR-007). Done when a test shows a child under
   `EYG_PERSONA=x` with a spawner policy resolves the spawner's module.
5. **Make `persona-run.mjs` set it.** One change in `runPass`: the spawn's env gets
   `EYG_PERSONA=<name>` derived from `--persona`. The script keeps its cap, tally
   and record; the policy binding now travels with the prompt instead of beside it.
6. **Document and record.** A guides section "personas outside pi": prompt-only
   versus enforced, the three launchers, and the tau mapping. Then the world-model
   claim (research note task 6): a claim whose verify runs `action: config` under
   `EYG_PERSONA` and checks the named slot, and `runbook.next-milestone.md` gains
   the row. Done when `node pi-simple-world-model/bin/world_verify.mjs` exits 0 on
   the new claim.

## What this plan does not change

- The replace model and deny-wins precedence: decided in ADR-007, unchanged here.
- The spawner's authority over a child: the persona slot sits below it, so a spawner
  that names a policy for its child still decides.
- `persona-run.mjs`'s measurement role: it stays the tally harness; enforcement no
  longer depends on it.