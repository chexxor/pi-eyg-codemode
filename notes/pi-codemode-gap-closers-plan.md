---
name: pi-codemode-gap-closers-plan
description: The plan for the codemode gap closers (F1, S1, S2, F2, F3, F4, M1), with owner, trigger, cost and done criteria per item, and the sequence.
date: 2026-12-04
---

# Plan: codemode gap closers

One plan, two trees. Language-side items live in the language repository (local,
modula branch); codemode-side items live in this workspace (main). The language
repository is read-only from this session's workspace, so language-side items are
**delegated to the operator** with exact commands; this session implements everything
codemode-side and reports the rest.

## Items

### F1 — Commit the v0.2.0 extension (codemode)
The 324-line rewrite of `extensions/eyg-codemode.ts` (grants, subagent, config,
reference, registry, variable scopes) is uncommitted on main. Nothing else hinders
it: tests pass, doc-checks pass.
- **Owner:** this session (codemode).
- **Trigger:** now - it blocks the commits below from being reviewable on main.
- **Cost:** one `git add` + commit; 1 min.
- **Done:** `git log -1` on main names the rewrite; `git status` clean for that file.

### S1 — Arbitrary-path write fix (codemode)
The tool's own documentation (`extensions/eyg-codemode.ts:634`, the tool description)
promises "absolute paths for the policy that are outside the session's working
directory" are refused, but `resolveRoots` (`lib/render-helpers.mjs:745`) concatenates
the grant, spawner, project and env roots with the cwd without checking that the
roots are absolute, and a **relative** root is silently resolved against the cwd
(or, worse, a path that normalizes outside it). The guard's `absolute()` normalizes
lexically, so a root like `../../etc` would be written as-is into the entry and the
policy would decide against it - but the tool never refuses the argument first.
- **Owner:** this session (codemode).
- **Trigger:** now - the tool's documented contract is unmet.
- **Cost:** ~30 min: validate each root of `resolveRoots` is absolute (or resolve it and
  check it is under the cwd), refuse the call with one line naming the offending root
  when it is not; one unit test in `test/`.
- **Done:** `resolveRoots` refuses a non-absolute root with a refusal the model can read;
  `node --test 'test/*.mjs'` green; the tool description's "outside the session's
  working directory" line is now true.

### S2 — Dry-run fix (codemode)
The tool's `mode` parameter is documented as `run` or `eval`, but
`extensions/eyg-codemode.ts` has no `mode` parameter at all - the tool schema
(`extensions/eyg-codemode.ts:634`) exposes `action`
(run/eval/effects/config/reference/list_functions/describe_function), and a model that
asks for `mode: "dry-run"` gets the default policy's refusal. The gap: **no dry-run
exists**. A model cannot preview which effects a program would perform without
`action: "effects"` (which probes every effect the CLI can name, not the program's
actual asks).
- **Owner:** this session (codemode), with the language-side proposal as the real fix.
- **Trigger:** the surface-envelope declaration lands (F2) - the envelope carries the
  per-program surface, so the runner can preview which effects a program would perform
  before the run; until then this item is the codemode-side mitigation: document in the
  tool description that `action: "effects"` is the closest thing to a dry-run.
- **Cost:** mitigation ~10 min (one line in the tool description + a note); the real
  fix is F2's cost.
- **Done:** the tool description names `action: "effects"` as the dry-run until the
  envelope declaration lands; the note records F2 as the permanent fix.

### F2 — Surface declaration in the CAR envelope (language)
`docs/world/proposed/surface-envelope.md` in the language repository - **written by
this session, committed as 232bec0 on the modula branch, not pushed**. The proposal:
the effect surface is declared in the CAR envelope (the header that is not part of the
CID hash), not in a new IR node. The declaration is a **request** from the program, not
a **grant** from the host: the runner reads it, decides whether to honour it, and the
decision goes through the existing `policy.decide` seam. No new IR node, no new
evaluation rule, no CID change, no second gating path. Grounded in
`packages/gleam_ir/src/eyg/ir/car.gleam` (the `Header` type at `:14-19`, `encode` at
`:115`, `decode` at `:59`), `packages/gleam_ir/src/eyg/ir/cid.gleam` (`cid.from_tree`
hashes the term only), and `packages/overlay/src/overlay/policy.gleam`
(`match_rules`, `decode_policy`, `decide`), read this session.
- **Owner:** operator (language repository is read-only from this workspace).
- **Trigger:** the operator reviews the proposal on the modula branch.
- **Cost:** operator's review; the proposal is already written.
- **Done:** the proposal is accepted (or amended) by the operator; the modula branch
  is either merged or the proposal is rejected with a reason recorded in the entity.

### F3 — Effect-surface drift guard (codemode)
`bin/agent/gen-surface.mjs --check` compares `guides/eyg-surface.tsv` against its
four inputs, but the **effect** rows of the surface are generated from
`test/fixtures/rule_mapping.gleam` (a recorded snapshot of the language repository's
`overlay.gleam`), not from the installed CLI. The drift guard names the snapshot's
md5 (`9cb5e8ace42e1df79083bab255ee9bb1` at capture) but does not re-capture when the
installed CLI's labels differ.
- **Owner:** this session (codemode).
- **Trigger:** the envelope declaration lands (F2) - the surface the envelope declares
  must match the surface the guard names; until then the guard is a no-op over the 23
  effect rows.
- **Cost:** ~20 min: extend `gen-surface.mjs --check` to compare the installed CLI's
  effect labels (via `eyg reference` or the fixture's labels) against the surface's
  effect rows, and print the diff when they disagree; the re-capture procedure is
  already in `test/fixtures/rule_mapping.PROVENANCE.md`.
- **Done:** `gen-surface.mjs --check` fails with a diff when the installed CLI's
  effect labels differ from the surface; the envelope's declared surface is compared
  against the guard's handler list when the envelope declaration lands.

### F4 — Script failure line (codemode)
`runnerFailureLine` in `lib/render-helpers.mjs:617` names the install and quotes the
command that was run when the binary is missing or has no such mode command, but it
does not distinguish a **script** failure (the entry the tool wrote does not parse or
type-check) from a **runner** failure (the binary is missing). The model gets one
line either way; the fix is to run `eyg check <entry.eyg>` before the run and surface
the check's output when it fails.
- **Owner:** this session (codemode).
- **Trigger:** now - a misshaped ask inside the guarded body spends the whole timeout
  printing nothing (`notes/pi-codemode-misshaped-ask.md`).
- **Cost:** ~30 min: add a pre-run `eyg check` step to `runGuarded`
  (`extensions/eyg-codemode.ts:509`), and when it fails, return the check's output as
  the tool result instead of the run's timeout.
- **Done:** a misshaped ask returns the check's error line, not a timeout;
  `notes/pi-codemode-misshaped-ask.md` is updated; the misshape-probe still passes.

### M1 — Persona coverage (codemode)
`bin/agent/persona-coverage.mjs --gap` measures which effects, actions and tools no
recorded persona pass touched, against the surface file and the extension's own
registrations. The gap: **no persona pass has touched the grants, subagent, config,
reference or registry actions** (the 324-line rewrite added them after the last
persona pass).
- **Owner:** this session (codemode).
- **Trigger:** the F1 commit lands (the rewrite is on main) and the F4 fix lands (a
  persona pass that hits a misshaped ask no longer spends 30 s).
- **Cost:** one persona pass (~115 min wall, the measured cost of a 62-call pass) run
  in the background, then `persona-coverage.mjs --gap` to confirm the new actions are
  covered.
- **Done:** `persona-coverage.mjs --gap` names no grant/subagent/config/reference/
  registry action as untested; the pass is recorded in `personas/pass-records.json`.

## Sequence

1. **F1** (codemode) - unblocks the reviewable commit.
2. **S1** (codemode) - the tool's documented contract is unmet; fix before the
   persona pass (M1) so the pass runs against a tool that refuses non-absolute roots.
3. **S2** (codemode) - document the `action: "effects"` dry-run mitigation; the real
   fix is F2.
4. **F4** (codemode) - the misshaped-ask fix; unblocks M1 (a persona pass that hits a
   misshaped ask no longer spends 30 s).
5. **F3** (codemode) - the drift guard; needed when F2 lands, so do it before the
   operator reviews F2.
6. **F2** (language) - operator reviews the surface-envelope proposal on the modula
   branch; this session writes nothing more to the language repository.
7. **M1** (codemode) - the persona pass; runs after F1, S1, S2, F4 are on main.

## Done criteria for the whole plan

- F1: main has the v0.2.0 commit; `git status` clean for `extensions/eyg-codemode.ts`.
- S1: `roots()` refuses a non-absolute root; unit test green; tool description true.
- S2: tool description names `action: "effects"` as the dry-run; note records F2 as
  the permanent fix.
- F4: a misshaped ask returns the check's error line; misshape-probe passes; note
  updated.
- F3: `gen-surface.mjs --check` fails with a diff on label drift; the re-capture
  procedure is in the PROVENANCE file.
- F2: the surface-envelope proposal on the modula branch is accepted or rejected by
  the operator with a reason recorded.
- M1: `persona-coverage.mjs --gap` names no new action as untested; the pass is
  recorded.
- This session's workspace: all codemode-side items committed locally on main, not
  pushed; notes written; world model verified; traps appended.

## Constraints (carried from the session)

- **Never write outside the pi-eyg-codemode tree**, except the one proposal in the
  language repository (explicitly permitted by the objective). The language
  repository is otherwise read-only from here.
- **Do not push, publish or release.** Local commits only; check
  `git branch -r --contains <commit>` answers nothing before saying nothing was pushed.
- **Ground every claim** in a file read, a command run, or a fetched page, with a
  date and the command.
- **Bash is not the work.** EYG does not have an effect to run shell commands; bash
  here is for reading this tree and for work EYG cannot express.
