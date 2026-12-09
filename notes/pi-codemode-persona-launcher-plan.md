---
name: pi-codemode-persona-launcher-plan
description: The plan for applying a persona to a subagent or to any session a launcher starts - what works today prompt-only, the naming seam ADR-007 left open, and the six tasks that bind a persona's policy to every launcher
date: 2026-12-08
---

## Status

Implemented 2026-12-08: tasks 1-5 landed (the `EYG_PERSONA` seam, the slot in the
six-slot order with package-first resolution recorded in the guide's table, the first
`policy.eyg` at `personas/2026-12-04-crypto/policy.eyg`, the spawner propagation with
its test, and `persona-run.mjs` setting the variable when the persona directory holds a
policy), and task 6 landed with the world-model claim `pi.persona-policy-slot` and
`guides/how-to-run-a-persona.md`. The literal-content question stays a decision to
record, not a task: ADR-007 stands unless separately amended.

## The question this answers

Operator, 2026-12-08: is `bin/agent/persona-run.mjs` necessary to use the personas
feature, and can a persona be applied to a subagent - a bash-spawned headless pi
subprocess, a pi extension's subagent, or a subagent native to another harness
(tau, hermes, ohmypi - checkouts on the operator's machine)?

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
spawner and the project key, but `policySlots` in `lib/render-helpers.mjs:721` took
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
   sub-task-role catalog (the tau checkout's own `docs/agent-roles.md`, read 2026-12-08) - so a
   persona can be mapped to a tau role's prompt. But tau carries no EYG
   integration: `grep -rlin eyg` over the tau checkout's `docs/`, `README.md` and
   `FEATURES.md` returns nothing (2026-12-08), and hermes/ohmypi are not checkouts
   on this machine (2026-12-08). A subagent in such a harness that never spawns pi
   gets the persona's prompt and none of this package's boundary - its effects are
   not policy-decided, because the guard ships with this package. The rule for any
   harness: if it can spawn pi, case 1 applies inside it; if it cannot, the persona
   is prompt-only there.

## The plan: bind the policy to every launcher

Task 5 of `notes/pi-codemode-cascading-permissions-research.md` already owns the
persona seam; this note fills the one thing ADR-007 left open - **how a session is
"started as a named persona"** - and adds the launcher surface. Ordered; each task
names the file it moves.

1. **Name the seam: `EYG_PERSONA=<name-or-path>`.** A proposal, not yet decided: env is the
   one surface every launcher can reach - bash sets it, an extension's `pi.exec`
   inherits it through `process.env`, any harness that spawns pi can pass it - and
   it matches the existing env surface (`EYG_POLICY`, `EYG_SUBAGENT_POLICY`,
   `EYG_ALLOWED_ROOTS`). ADR-007 already rejected a settings key for the policy's
   location, so env is the decision-consistent choice. The value is a persona **name**
   (resolved against a personas directory) or an **absolute path** to a persona
   directory - not policy content; see "Literal content" below. Done when the name is
   written into the guide's slot table as the persona slot's source.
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

## Literal content in an env var: name, path, or blob

Operator question, 2026-12-08: can a subprocess spawner pass the persona definition
literally in an env var instead of through a file ref? The persona has two halves and
they answer differently.

**The prompt half is already literal.** pi takes it as text: `--append-system-prompt
<text>` accepts "text or file contents" (verified 2026-12-08 by `pi --help`), and
`persona-run.mjs` passes the persona file's contents as the prompt argument, not a
path. A spawner holding a persona in memory passes it with no file anywhere.

**The policy half could be carried literally, mechanically, but the design says no to
the persona slot.** Mechanically nothing blocks it: the tool already writes scratch
files per call (`program.eyg`, `entry.eyg`, `extensions/eyg-codemode.ts:534-541`),
the entry imports the policy by whatever path it is handed, the spawn is argv with no
shell so quoting cannot be a hazard, and the pre-run `eyg check` type-checks a
written blob the same as a module in place. Three grounded reasons not to:

1. **A blob has no name, and ADR-007's identity axis exists because names are the
   point.** The decision record rejected invocation grants for the persona slot as
   "not a stable name"; a literal env blob is weaker still - no name at all. Every
   artifact that cites a policy (`action: config`'s slot line, the refusal record,
   the world-model claim's verify command) could only carry a byte count or a hash.
2. **Every input the six-slot order takes is a path.** `resolvePolicy` resolves
   modules; it does not carry content. A content-valued slot moves the tool one step
   toward being a policy interpreter, which ADR-007 rejected for the merge option.
3. **Reviewability is the policy's job to keep.** A path policy can be read in full,
   `eyg check`ed, diffed, and snapshotted by the drift guard; a blob exists only while
   the process does. (Exposure is not the difference - env is readable via
   `/proc/<pid>/environ` to the same user, as a file on disk is - it is lifecycle.)

The architecture already carries the "policy I composed in memory" case one layer up:
the spawner slot (`EYG_SUBAGENT_POLICY`, a path, above the persona slot). A spawner
that composes a policy writes it to a file and names it - the sanctioned per-invocation
channel. For an external harness whose persona lives outside this package, task 1's
name-or-path value reaches it without a blob.

If literal transport is wanted anyway, the honest shape is a separate env var (say
`EYG_PERSONA_POLICY_SOURCE`) the tool writes into the scratch directory as
`persona-policy.eyg` and imports, with the record carrying its byte count and sha256 -
and that amends ADR-007's stability rationale, so it is a decision to record, not a
task to fold in. Recommendation: name-or-path, not blob.

## What this plan does not change

- The replace model and deny-wins precedence: decided in ADR-007, unchanged here.
- The spawner's authority over a child: the persona slot sits below it, so a spawner
  that names a policy for its child still decides.
- `persona-run.mjs`'s measurement role: it stays the tally harness; enforcement no
  longer depends on it.