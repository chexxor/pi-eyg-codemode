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

## Phase 5 — policy model research

These are design questions, not implementation tasks. Each item names the question, what the
current model already does, what it does not do, and the sub-questions that a decision must
answer. The output of each item is a note in `notes/` with the decision and its reason, and a
task set for the implementation that follows.

| item | question | what the current model does | what it does not do | sub-questions for the decision |
| --- | --- | --- | --- | --- |
| P5-A — cascading permissions | Can a session have a system-wide policy, a workspace-local policy, and an agent/persona-specific policy, and have them compose per-effect? | One policy file decides every effect for the whole session. Resolution is a linear chain of 6 slots (argument → grant → spawner → project settings → `EYG_POLICY` → package default); the first slot that names a module wins. The `policy` argument can only narrow; a grant can widen. There is no per-effect composition: the winning module is the one for the whole session. | No layering: you cannot say "system-wide allows read, workspace denies write in this directory, agent denies fetch" and have all three apply. No per-effect override: the winning module decides every field, not just the ones it names. No path-scoped policy: the policy is one file for the whole session, not a set of files each scoped to a path prefix. | 1. What does "compose" mean: layering (most specific wins per-effect), intersection (all must agree), union (any can allow), or override (most specific can narrow but not widen)? 2. Where do the layers live: system-wide in `$HOME/.pi/eyg-policy.eyg`, workspace in `.pi/settings.json` `eyg.policy`, agent in the spawner's `EYG_SUBAGENT_POLICY`? 3. Does a layer that names no field inherit from the layer below it, or does a missing field default to deny? 4. How does the guard apply a composed policy: does it call each layer's rule in order until one answers, or does it merge the records first and call one rule? 5. What does the refusal message say: which layer denied, and what was the decision of the layers below it? |
| P5-B — dependent policies | Can a policy decision depend on something other than the value of the effect being asked? | A rule is a stateless function of the effect's value: `(value) -> Pass(value) \| Mock(reason)`. The rule can read the value (e.g., the path in a `WriteFile` request) and decide based on it. The policy module can read the environment at the top of the module (outside the guard), so a rule can close over a value the module computed. | No state between effects: a rule cannot know what effects the program has already performed, so "allow `WriteFile` only if `ReadFile` succeeded first" is not expressible. No path-scoped policy set: the policy is one file, not a set of files each scoped to a path prefix, so "different rules for `/workspace` than for `/home`" requires one rule that matches on the path string. No override mechanism: there is no password, token, or human-in-the-loop that lets the operator override a denial for one effect. `/eyg-grant` is a session-level widening, not a per-effect override. No conditional between effects: "allow `Fetch` only if `WriteFile` to a log succeeded" is not expressible because the rule has no memory of the `WriteFile`. | 1. Path-dependent policies: should the policy be a set of files, each with a `scope` field naming a path prefix, with a resolution order (most specific prefix wins)? Or should the policy remain one file, and the rule match on the path? 2. Stateful rules: does the policy model need a mutable context that the rule reads and writes, so a rule can remember what was allowed before? If so, what is the shape of the context, and who owns it (the guard, the policy module, the session)? 3. Conditional between effects: is "allow A if B was allowed" a policy question or a program question? The program can check B's result before asking for A; the policy cannot see B's result. Should the policy be able to see the program's effect history? 4. Override mechanism: should there be a per-effect override, where the operator answers a denial with a token that lets the guard perform the effect once? Or is `/eyg-grant` (session-level widening) sufficient, and the per-effect override is a different mechanism with a different name? 5. Password for overriding: if the override is a token, where does the token live (the policy module, the session, the environment), and how does the operator provide it (a prompt, an environment variable, a file)? |

### P5-A — initial research: what the current model already gives you

The current resolution chain is already a form of cascading, but it cascades the **module**, not
the **decision**. One module wins, and that module decides every field. The chain is:

1. The `policy` argument of the call (narrow only)
2. A session grant made with `/eyg-grant`
3. The spawner's `EYG_SUBAGENT_POLICY` (subagent sessions only)
4. `eyg.policy` in `.pi/settings.json`
5. `EYG_POLICY` environment variable
6. `policies/agent-roots.eyg` (package default)

The first slot that names a module wins. The winning module's record decides every field. A
field the record does not name is a type error in the guard (the guard expects a function for
each of the 19 fields it names), so a partial record is not a layer — it is a broken module.

What this means for cascading: the current model **cannot** layer. If you want system-wide to
allow read, workspace to deny write in one directory, and agent to deny fetch, you need one of:

- **A composed module**: a module that imports all three and merges their records. The merge is
  manual: the composed module names each field and calls the right layer's rule. This works today
  with no language change, but it is a file the operator writes, and it is one file per
  composition. The `gap.policy-record-extension` record is the ask for a language-level shape that
  makes this shorter.
- **A per-field resolution chain**: the guard calls each layer's rule for a field, in order, until
  one answers `Pass` or `Mock`. A layer that answers `None` ("I don't decide this field") passes
  to the next. This requires the policy record to have an optional field (a field that can be
  absent), which the current record shape does not have — a missing field is a type error.
- **A path-scoped policy set**: the policy is a list of `{scope: path_prefix, module: path}`
  pairs, and the guard resolves the path to the most specific scope before calling the rule. This
  requires the guard to know about scopes, which it does not today.

The cheapest path to a working cascading model is the composed module: it works today, it requires
no language change, and it is one file the operator writes. The cost is that the file is manual
and the merge is explicit. The `gap.policy-record-extension` ask is what would make it shorter.

### P5-B — initial research: what the current model already gives you

A rule is `(value) -> Pass(value) \| Mock(reason)`. The rule can read the value, which means it
can decide based on the path, the host, the method, any field of the effect's record. The policy
module runs at the top of the guard, outside the checks, so it can read the environment, read a
file, compute a value, and close over it in the rules it returns. This means:

- **Path-dependent decisions work today**: a rule that matches on the path string can allow
  `/workspace` and deny `/home`. The rule is `(req) -> match !string_starts_with(req.path, "/workspace/") { True(_) -> Pass(req) | False(_) -> Mock("denied") }`. This is one rule in one file, and it works.
- **Environment-dependent decisions work today**: the policy module can read `EYG_ENV` or any
  environment variable at the top of the module and close over it. A rule that allows `Fetch`
  only when `EYG_ENV == "production"` is expressible.
- **State between effects does not work**: the rule has no memory. It cannot say "allow `WriteFile`
  only if `ReadFile` succeeded on the same path." The guard does not pass the effect history to the
  rule, and the rule has no mutable state.
- **Conditional between effects does not work**: the rule cannot see what other effects the program
  has performed or will perform. "Allow `Fetch` only if `WriteFile` to a log succeeded" is not
  expressible in the policy. It is expressible in the program: the program checks the `WriteFile`
  result before calling `Fetch`. But the policy cannot enforce it.
- **Override does not work**: there is no per-effect override. `/eyg-grant` widens the session's
  policy, but it is a human act, not a rule. A password or token that the operator provides to
  override a denial is not in the model.

The cheapest path to dependent policies is: **the rule matches on the value, and the module closes
over the environment.** This covers path-dependent and environment-dependent policies with no
language change. State between effects and conditional between effects require a model change: the
guard would need to pass the effect history to the rule, and the rule would need a mutable context.
That is a language-side ask, not a package-side one.

### Task sets

**P5-A tasks (if the decision is "composed module, works today"):**

1. Write `guides/how-to-compose-policies.md`: the pattern for a composed module that imports
   system-wide, workspace, and agent policies and merges their records. One worked example.
2. Add a `policies/composed-example.eyg` to the package: a composed module that imports
   `deny-all` and `agent-roots` and merges them, showing the shape.
3. Update `guides/how-to-write-a-policy.md` to link to the compose guide and to say "the current
   model composes by importing and merging; a per-field resolution chain is a language-side ask
   (`gap.policy-record-extension`)."
4. Write the note: `notes/pi-codemode-cascading-permissions.md` with the decision, the reason,
   and the trigger to revisit (the language ships the record extension shape).

**P5-A tasks (if the decision is "per-field resolution chain"):**

1. File the ask against the language: the policy record needs an optional field (a field that can
   be absent, answered as `None` by the rule, meaning "I don't decide this field"). The guard
   calls each layer's rule in order until one answers `Pass` or `Mock`.
2. Write the guard change: the guard resolves a field by calling each layer's rule in order. A
   rule that answers `None` passes to the next layer. The refusal message names the layer that
   denied and the layers that passed.
3. Write the policy shape: a list of `{module: path}` pairs, in resolution order. The guard
   imports each and calls its rules in order.
4. Write the note and the guide.

**P5-B tasks (if the decision is "rule matches on value, module closes over environment"):**

1. Write `guides/how-to-write-path-dependent-policies.md`: the pattern for a rule that matches on
   the path, with one worked example for workspace vs. home vs. temp.
2. Add a `policies/path-scoped-example.eyg` to the package: a policy with one rule per path
   prefix, showing the shape.
3. Update `guides/how-to-write-a-policy.md` to link to the path-dependent guide.
4. Write the note: `notes/pi-codemode-dependent-policies.md` with the decision, the reason, and
   the boundary: state between effects and conditional between effects are language-side asks,
   not package-side.

**P5-B tasks (if the decision is "stateful rules" or "override mechanism"):**

1. File the ask against the language: the guard passes the effect history to the rule, and the
   rule has a mutable context. The shape of the context is the question: a record of
   `{effect_name: last_result}` pairs, or a free-form value the policy module defines.
2. File the ask for the override: a per-effect override where the operator answers a denial with a
   token. The token lives in the environment or a file, and the guard prompts the operator when a
   rule answers `Mock` and the token is present.
3. Write the note with the decision, the reason, and the trigger to revisit.

## Done criteria for the whole plan

- Phase 1: the tree builds, `node --test 'test/*.mjs'` passes, F1/S1/S2 are committed locally.
- Phase 2: `test/host-coverage.test.mjs` and `gen-surface.mjs --check` pass; F3/F4 committed.
- Phase 3: `persona-coverage.mjs --gap` no longer prints all seven effects (M1); F2 lands when the
  surface-envelope proposal does.
- Phase 4: each parked gap's trigger is named on its record; none is re-litigated in this plan.
- Neither repository is pushed; local commits only. Every dated claim carries `@measured` or the
  date; nothing unverified is stated as fact.
