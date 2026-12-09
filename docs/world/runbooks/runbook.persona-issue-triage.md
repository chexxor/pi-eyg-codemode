---
id: runbook.persona-issue-triage
type: runbook
owner: delegate
status: current
verified_at: 2026-12-08
verify: "grep -q 'gap.surface-rows-name-no-argument' docs/world/runbooks/runbook.persona-issue-triage.md && grep -q 'gap.unchecked-effect-ask-costs-the-cap' docs/world/runbooks/runbook.persona-issue-triage.md && grep -q 'gap.eval-mode-answers-no-value' docs/world/runbooks/runbook.persona-issue-triage.md && grep -q 'gap.duplication-literals-in-prose' docs/world/runbooks/runbook.persona-issue-triage.md && grep -qF '32 calls' notes/pi-codemode-new-user-persona.md && grep -qF '| calls total | 32 | 38 |' notes/pi-codemode-persona-delta.md && grep -qF '19 parse refusals' notes/pi-codemode-persona-delta.md && grep -qF '| maintainer | 2026-11-28, after | 21 | 6 (29%) | 9 (43%) | 2 (9%) | 1 (5%) | 0 |' notes/pi-codemode-persona-delta.md && grep -qF 'unhandled effect' bin/agent/invented-effect-probe.mjs && grep -q 'parseFailureRefusal' lib/render-helpers.mjs && grep -q 'PASS_CAP_S = 18000' bin/agent/persona-run.mjs && grep -qF '| todo | 2026-11-29, under the 18000 s wall | 62 | 28 (45%) | 20 (32%) | 10 (16%) | 0 | 0 |' notes/pi-codemode-persona-delta.md"
confidence: high
sources: [notes/pi-codemode-new-user-persona.md, notes/pi-codemode-persona-delta.md, personas/2026-11-26-todo-mari/persona.md, personas/2026-11-27-maintainer/persona.md, docs/world/entities/gap.eval-mode-answers-no-value.md, docs/world/entities/gap.unchecked-effect-ask-costs-the-cap.md, docs/world/entities/gap.surface-rows-name-no-argument.md, docs/world/entities/gap.duplication-literals-in-prose.md, docs/world/runbooks/runbook.next-milestone.md]
supersedes: null
superseded_by: null
---
# Triage: the findings the new-user run left, ranked by what each costs a session

The experiment that produced these rows is recorded in `notes/pi-codemode-new-user-persona.md`: one
fresh session, tools limited to `eyg`, a scratch project that declares this package, asked for a
JavaScript to-do app. Its transcript answered 32 calls - 12 performed, 9 type mismatches, 2 parse
refusals, 3 refusals the guard named, 1 call that spent the 30 s cap, 5 information actions - and the
model's own report of the run counted 24 calls, so the transcript is the record and the report is not.

Each row is a claim whose `verify` passes while the hole is open, in the same rule as
`docs/world/runbooks/runbook.next-milestone.md`: when a row's command starts failing, the fix landed.

| row | what it costs a session | the fix this package owns alone | what it costs |
| --- | --- | --- | --- |
| `docs/world/entities/gap.surface-rows-name-no-argument.md` | 9 type mismatches, and three calls to land one deletion | an argument-shape column on the 23 effect rows, generated and drift-checked | 2-3 h, 0.04 s on the surface check |
| `docs/world/entities/gap.unchecked-effect-ask-costs-the-cap.md` | closed 2026-11-27: 0.35-0.44 s and a named row per wrong ask, no run started | the four guard clauses state their argument shape, and the audit's mis-shape row gained a fixture per effect | done, 0.5 s on the audit |
| `docs/world/entities/gap.eval-mode-answers-no-value.md` | a call that spends half a second to answer `[]` | the entry written for eval ends with the program's value | ~1 h, plus 440 s to prove it in a fresh session |
| `docs/world/entities/gap.duplication-literals-in-prose.md` | one number in a note that reads as a fact about two files | the note names the command; a sixth prose check fails on the class | minutes, 0.01 s |

**Reported, and not this package's to fix.** The persona could not run what it wrote: no effect starts
a process, and no policy field would grant one, so a process effect is an operator's decision
recorded as an open question rather than a row here. The CLI's own answer for an effect the runtime
does not implement suggests handling it, which the one-host rule then refuses; the effect reaches
nothing either way (`bin/agent/invented-effect-probe.mjs`), so the wording is the language's and the
package can only add a row next to it. A read of `guides/eyg-surface.tsv` from a project whose root is
the project alone is refused; whether the refusal's own text names `action: reference` as the
reachable route is unchecked here, so it stays a question rather than a row.

**The passes that ended the work.** Four fresh one-shot sessions, each tallied from its own transcript
by `bin/agent/persona-run.mjs`: the to-do persona before the fixes and again after them, and the
maintainer persona in `personas/2026-11-27-maintainer/persona.md` - read a file in slices, change one
function in place, rename across two files, never write an app fresh - twice. Every pass after the
first was cut by the harness cap rather than settling, so the comparison is the share of calls, not
the count. The numbers are in `notes/pi-codemode-persona-delta.md`; read that note before adding a
row here. What stopped happening: the 30 s wall, the eval call that prints nothing, the invented
builtin, the refusal that reads as a crash. What is left is syntax - parse refusals are the largest
bucket in every pass after the first, and the shapes missed are the function literal, `match`, and
`None({})` written as `null`.

The maintainer pass leaves three rows for the next goal:

| row | what it costs a session | the first step |
| --- | --- | --- |
| `docs/world/entities/gap.language-skill-home-undecided.md` | 12 calls to find the shape of a function literal, after call 8 printed that shape in the signature column | decide where the syntax prose lives: a persona session that declares only this package has no syntax guide it can reach |
| a parse refusal names `action: "reference"` and `guides/eyg-surface.tsv` now (`parseFailureRefusal` at `lib/render-helpers.mjs:552`), where a type mismatch and an invented builtin already did | closed 2026-11-29; the round trip it saves is one per syntax guess, and the next persona pass is the count | re-run a pass and compare the parse bucket against the settled table |
| no effect changes a few lines of a file, and nothing in `guides/` says so in those words | a maintainer's whole workflow becomes read-then-rewrite | write the recipe in `guides/`, or park it as a language gap with its own record |
| a settled pass writes `libraries: ["search"]` as the first line of the program, so the tool's parameter lands in the source and the call dies in the parser | one call per parameter a session has never typed | `guides/tool-reference.md` and the skill state where `libraries` is passed, not only what it binds |

## Not this

- the holes the documentation audit found before this experiment, and the first step for each:
  `docs/world/runbooks/runbook.next-milestone.md`;
- the measurement itself, the persona's expectations, and its friction list:
  `notes/pi-codemode-new-user-persona.md`;
- what the tool prints for each effect, and what a refusal row says: `guides/tool-reference.md`;
- the effect surface and its policy fields: `docs/world/entities/codemode.effect-surface.md`.
