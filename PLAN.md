# PLAN — the next milestone, sequenced

This is the first planning document in this tree. `AGENTS.md` records that no planning system is
here yet and names the trigger to port one: a task from the operator that spans several steps.
This task is that. The plan covers the gaps the codemode research described and the gaps the
`runbook.next-milestone` record still lists as open, in the order they unblock each other.

The ordering decision and its reason are in `notes/pi-codemode-next-milestone-plan.md`. This file
carries the rows: what, owner, trigger, cost, done.

## Phase 0 — language side (done)

| item | what | owner | trigger | cost | done |
| --- | --- | --- | --- | --- | --- |
| `surface-envelope` proposal | the effect surface is declared in the CAR envelope (the header that is not part of the CID hash), not in a new IR node; the declaration is a request from the program, not a grant from the host; reuses the existing `overlay/policy` module | delegate (this session) | the codemode research found the effect surface is a property of the runner, not the program; the IR-level Outbox was rejected because a grant belongs to the host, not the program | one proposal doc + one map row, committed locally in the language repository (`232bec0`, 2026-12-05) | **done** — `docs/world/proposed/surface-envelope.md` (language repository), verify exits 0, grounded in `car.gleam` / `cid.gleam` / `overlay/policy.gleam` / `overlay.gleam` |

The proposal is the first of the "ask the language" gaps to be written down as a real ask. It does
not land until the language repository reviews it; the codemode work that depends on it (Phase 3's
F2) waits for that.

## Phase 1 — codemode-local, unblocks nothing but should land first

These are local to this tree; none depends on the language moving. Land them first so the tree is
clean before the larger work.

| item | what | owner | trigger | cost | done |
| --- | --- | --- | --- | --- | --- |
| F1 — land the dangling commit | `extensions/eyg-codemode.ts:249` calls a `render-helper` function that does not exist in `lib/render-helpers.mjs`; the tree does not build. Land the missing function and the matching test. | delegate | the tree does not build; `node --test 'test/*.mjs'` fails at import | one function in `lib/render-helpers.mjs` + one test; a local commit | the import resolves; `node --test` passes; the F1 commit is in the history, not the working tree |
| S1 — arbitrary-path denial | a path outside the roots that the policy should deny is being answered by the run, not by a refusal. Fix the guard/tool so an out-of-root path is refused with the path named. | delegate | a refusal that should be a refusal is a run | the guard's path check + a test fixture; a local commit | an out-of-root path returns the refusal value, not a performed effect; the fixture is in `test/fixtures/` |
| S2 — dry-run | a call that should report what it *would* do is performing it. Add the dry-run path so a call can answer the decision without performing. | delegate | a call that should be a report is a run | a flag on the tool + the guard's answer shape; a local commit | a dry-run call returns the decision and performs nothing |

## Phase 2 — codemode-local guards

| item | what | owner | trigger | cost | done |
| --- | --- | --- | --- | --- | --- |
| F3 — effect-surface drift guard | the drift guard compares `lib/render-helpers.mjs`'s `POLICY_FIELDS` against `test/fixtures/rule_mapping.gleam`; add the check that the guard names every effect row of `guides/eyg-surface.tsv` (the `test/host-coverage.test.mjs` row) and that the two agree. | delegate | `node bin/agent/gen-surface.mjs --check` or `test/host-coverage.test.mjs` fails | the test row + the surface file regeneration; a local commit | `test/host-coverage.test.mjs` passes; `gen-surface.mjs --check` passes; the drift is caught by a test, not by a person |
| F4 — script failure line | a `eyg script` failure prints a stack, not a line naming the install and the command run. Add the `runnerFailureLine` shape to the script path (it exists for the run path). | delegate | a script failure is unreadable | the failure line in the script path + a test; a local commit | a script failure prints one line naming the install and quoting the command |

## Phase 3 — coverage and the envelope-dependent work

| item | what | owner | trigger | cost | done |
| --- | --- | --- | --- | --- | --- |
| M1 — persona-effect coverage | no persona pass has asked for `CreateKey`, `Env`, `Exit`, `EYGParse`, `Flip`, `Sign` or `StandardIn`. Write the persona whose task cannot be done without one of them, run it, re-read `node bin/agent/persona-coverage.mjs --gap`. | delegate | `persona-coverage.mjs --gap` prints the seven-effect list | one persona + one run + the re-read; a local commit of the record | the seven-effect list shrinks or disappears from `--gap` |
| F2 — declare the effect surface in the envelope | once the `surface-envelope` proposal lands in the language, the runner reads the surface declaration from the CAR envelope and uses it as the `rule_mapping`, instead of the CLI's default. | delegate | the `surface-envelope` proposal lands (Phase 0) | the guard/tool reads the envelope declaration; a local commit | a codemode program's effect surface is declared in its envelope; the CLI's `rule_mapping` is the fallback, not the source |

## Phase 4 — the "ask the language" gaps, parked with their trigger

These are not worked in this milestone; they are parked because they need the language to ship a
capability. Each has a named trigger on its gap record; the plan re-states the trigger so the park
is visible.

| gap | what the language must ship | trigger to un-park |
| --- | --- | --- |
| `gap.policy-record-extension` | a way to extend/override the policy record the host loaded, so changing one handler is not a file copy | the language ships the shape in `notes/pi-eyg-codemode-policy-record-extension.md`; then shrink `policies/spawner-effects.eyg` |
| `gap.one-host-check-not-transitive` | a parse that names the handler labels of imported modules, so a clause in an imported module is refused before the run | the language ships the transitive parse |
| `gap.symlinks-escape-the-roots` | a `stat`-like effect or `realpath` builtin | **closed 2026-11-29** by `host.refuses-symlink-paths` (the tool refuses a path whose resolution leaves the roots); re-verify the record, do not re-ask |
| `gap.policy-runner-not-on-main` | a host of the language's own in its default branch | the language lands the host on `main` and publishes it; then re-capture `test/fixtures/rule_mapping.gleam` |
| `gap.windows-is-undocumented` | a Windows session run and recorded | a Windows host is available (not this one) |
| `gap.grant-polish-undecided` | a live proof of the N-call duration + a deadline shape | drive one RPC session that spends a 2-call grant; decide the deadline shape before adding a field |
| `gap.language-skill-home-undecided` | a decision on where the skill package lives | the operator's call; the measurement and recommendation are in `notes/pi-codemode-language-skill-packaging.md` |

## Done criteria for the whole plan

- Phase 1: the tree builds, `node --test 'test/*.mjs'` passes, F1/S1/S2 are committed locally.
- Phase 2: `test/host-coverage.test.mjs` and `gen-surface.mjs --check` pass; F3/F4 committed.
- Phase 3: `persona-coverage.mjs --gap` no longer prints all seven effects (M1); F2 lands when the
  surface-envelope proposal does.
- Phase 4: each parked gap's trigger is named on its record; none is re-litigated in this plan.
- Neither repository is pushed; local commits only. Every dated claim carries `@measured` or the
  date; nothing unverified is stated as fact.
