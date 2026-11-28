---
id: runbook.persona-issue-triage
type: runbook
owner: delegate
status: current
verified_at: 2026-11-28
verify: "grep -q 'gap.surface-rows-name-no-argument' docs/world/runbooks/runbook.persona-issue-triage.md && grep -q 'gap.unchecked-effect-ask-costs-the-cap' docs/world/runbooks/runbook.persona-issue-triage.md && grep -q 'gap.eval-mode-answers-no-value' docs/world/runbooks/runbook.persona-issue-triage.md && grep -q 'gap.duplication-literals-in-prose' docs/world/runbooks/runbook.persona-issue-triage.md && grep -qF '32 calls' notes/pi-codemode-new-user-persona.md && grep -qF '| calls total | 32 | 38 |' notes/pi-codemode-persona-delta.md && grep -qF '19 parse refusals' notes/pi-codemode-persona-delta.md && grep -qF 'unhandled effect' bin/agent/invented-effect-probe.mjs"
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

**The two passes that ended the work.** Both ran after the fixes, each in a fresh one-shot session,
each tallied from its own transcript by `bin/agent/persona-run.mjs`: the to-do persona again, and the
maintainer persona in `personas/2026-11-27-maintainer/persona.md` - read a file in slices, change one
function in place, rename across two files, never write an app fresh. The numbers, what dropped and
what did not, are in `notes/pi-codemode-persona-delta.md`; read that note before adding a row here.
The parse refusals went up in the second to-do pass, 2 to 5, and the maintainer pass spent 19 of its
53 calls on syntax: neither is a hole the fixes made, it is the syntax the model already knows and a
reference it read without reading it as syntax.

The maintainer pass leaves three rows for the next goal:

| row | what it costs a session | the first step |
| --- | --- | --- |
| `docs/world/entities/gap.language-skill-home-undecided.md` | 12 calls to find the shape of a function literal, after call 8 printed that shape in the signature column | decide where the syntax prose lives: a persona session that declares only this package has no syntax guide it can reach |
| a parse refusal pastes the runner's error and adds nothing of its own (`refuseToRun` at `extensions/eyg-codemode.ts:1192`), where a type mismatch and an invented builtin each name `action: reference` | one round trip per syntax guess | give the parse refusal the pointer the other refusals carry |
| no effect changes a few lines of a file, and nothing in `guides/` says so in those words | a maintainer's whole workflow becomes read-then-rewrite | write the recipe in `guides/`, or park it as a language gap with its own record |

## Not this

- the holes the documentation audit found before this experiment, and the first step for each:
  `docs/world/runbooks/runbook.next-milestone.md`;
- the measurement itself, the persona's expectations, and its friction list:
  `notes/pi-codemode-new-user-persona.md`;
- what the tool prints for each effect, and what a refusal row says: `guides/tool-reference.md`;
- the effect surface and its policy fields: `docs/world/entities/codemode.effect-surface.md`.
