# pi-eyg-codemode

**Status: a first draft.** The package is written and unit-tested, and the checks it promises
run on the installed EYG CLI - the guard is this package's own program, so nothing waits on a
build of the language. It has not been proved in use: no long-running session, and no
comparison against the built-in JavaScript codemode measured
(`docs/world/entities/pi.first-draft.md`). Treat the design as settled and the use as unproven.

**EYG** is a small scripting language: everything is an expression, there are no statements,
and the only route a program has to the outside world is a named effect -
`perform ReadFile({path: "/abs/file", offset: 0, limit: 60})`. It has no effect that runs a
shell command. When you write and run your own EYG programs, the effect implementations you
provide are your policy: you chose what `perform WriteFile(...)` does, so you already decided
what the program can do. **This package is for the other case: a model writes the program, and
you want the host to decide each effect before it performs it.** The built-in JavaScript
codemode is disabled, one tool `eyg` replaces `read`, `edit`, `write`, `bash`, `grep` and
`ls`, and every program runs inside a guard this package ships (`host/guard.eyg`), so the host
- not the program - decides every effect, per call, before the host performs it. A refused
effect is a value (`Error("write_file denied by policy: /abs/path")`), so the model reads the
permission it was refused and acts on it; nothing happened on disk.

The mechanism is an entry file the package writes: it imports the guard, a policy module, and
the program, and the guard applies the policy around every effect in the program. The CLI runs
the entry with `eyg run entry.eyg`; no `--policy` flag is needed because the entry **is** the
assignment. `guides/how-to-write-a-policy.md` shows the pattern.

The language, its compiler, and **its documentation** live elsewhere. Check the
**EYG website, <https://eyg.run>** for details.

## Who reads this page

Three readers, and each needs one thing from this tree:

- **You, installing the package.** You need what has to be true on your machine, one call to
  try, and what to do when every call is refused. This page answers the first;
  `guides/first-session.md` answers the other two.
- **The model this package runs.** It reads `skills/eyg-codemode/SKILL.md` and the tool's own
  rows before it writes EYG; it needs the forms, the shape of a refusal, and where to ask for a
  function it can reuse.
- **The agent working in this repository.** It reads `AGENTS.md` and `docs/world/`, and needs
  the commands with their costs and the rules a change must satisfy.

## The words this package uses

| word | what it means here |
| --- | --- |
| runner | the EYG CLI this package starts a call in, asked for nothing but `<mode> <file>`; the checks live in the guard this package writes around the program, not in the runner |
| policy | a record of effect-handlers, one per effect the guard names: `Pass` is the handler an effect keeps when the policy leaves it at its default. The guard applies it around the program. This package ships `policies/agent-roots.eyg`, `policies/deny-all.eyg`, and `policies/spawner-effects.eyg` for a child session whose spawner named an effect allowlist |
| roots | the directories a session may reach; the tool writes them into the entry it builds for the call, and `eyg.roots` in the project settings, `EYG_ALLOWED_ROOTS` and a grant are how they get chosen |
| the checks | a policy's decision for one effect, made before the host performs it |
| checked, unchecked | an effect a policy decides, and an effect no policy can forbid |
| registry scope | a directory of function-sets the tool reads: the workspace, the home, this package's `libraries/` |
| kept binding | a top-level `let` a call keeps by name under `extern` - in `session`, `workspace` or `user` scope; the store holds its source text, so the call that names it evaluates it |

## Read next

| you want | read |
| --- | --- |
| one call to try, and how to read a refusal | `guides/first-session.md` - the tutorial |
| to point the tool at a CLI you built or downloaded | `guides/how-to-point-the-tool-at-your-runner.md` |
| to change what a session may reach: roots, one host, secrets | `guides/how-to-write-a-policy.md` |
| to read a file bigger than one result | `guides/how-to-read-in-slices.md` |
| to reuse a function rather than write a helper | `guides/how-to-share-functions.md` |
| to keep a name between calls instead of pasting its source again | `guides/how-to-keep-bindings.md` |
| to hand a chunk of work to a second session that cannot reach more than you can | `guides/how-to-spawn-a-subagent.md` |
| to give a fresh session a role, and its boundary when the launcher carries it | `guides/how-to-run-a-persona.md` |
| the tool's knobs, rows, probes, limits and the seam it cannot check | `guides/tool-reference.md` |
| what happens inside one call, in order, with the commands to see each step | `guides/what-a-call-does.md` - the explanation |
| the language itself: surface syntax, builtins, every effect | <https://eyg.run/guides>; the machine-readable surface this package ships is `guides/eyg-surface.tsv` |
| to run a whole pi agent in EYG rather than one call | `skills/eyg-codemode/SKILL.md` loaded for the model, and the `policies/` records written out in full |
| to compare this package with the language's own agent harness (Overlay) and choose between them | `docs/world/entities/overlay.agent-harness.md` for what each owns, `notes/pi-eyg-codemode-vs-overlay.md` for the trade-off |
| what this tree claims about itself, and the command that re-checks each claim | `docs/world/00-map.md` |
| the commands a session here runs, with measured costs and the hard rules | `AGENTS.md` |

## What you need before it does anything

Install the package itself first, from wherever it sits on your machine:

```bash
pi install <the path to this package> -l   # installed from inside it, the declaration pi writes is ".."
pi list                                    # prints the absolute path every declaration resolves to
```

A local declaration is written relative to `.pi/settings.json`, which lives one level down, so
it reads as `..` (`docs/world/traps.md`). The same command installed *inside* a copy of this
repository also declares the vendored `pi-simple-world-model/` package, which is what checks
the claims in `docs/world/`.

**The EYG CLI is not in this package** - nothing here builds it. Install one from
<https://eyg.run/guides/install-a-prebuilt-binary> or
<https://eyg.run/guides/install-from-source> (Gleam >= 1.7 and Bun). Neither page says anything
about this package's requirement of the binary, because the requirement is the ordinary one -
`eyg run <file>` - and this package answers it here and in
`guides/how-to-point-the-tool-at-your-runner.md`.

Then the tool has to find what you installed. It starts one binary, from exactly two places,
in this order (`runnerCandidates` in `lib/render-helpers.mjs`):

1. **`EYG_CODEMODE_RUNNER`** - the absolute path to the runner. Set it and nothing else is
   considered, so installing the compiler somewhere off `PATH` is fine as long as you name it here.
2. **`eyg` on `PATH`** - whatever `command -v eyg` finds.

Ask the binary nothing about what it can do: a missing binary, or one whose `run` command does
not take a file, ends the call with one line that names the install and quotes the command that
was run. What the installed release actually answers is a claim with its own command
(`docs/world/entities/cli.prebuilt-binary.md`).

What stays unproven is the package in use, not the checks: no long-running session
(`docs/world/entities/pi.first-draft.md`), and the drift guard against
`test/fixtures/rule_mapping.gleam` is a record of the language's effect surface rather than a
run of it.

## What it changes, and what it does not

- **One channel, decided per call.** Files, network and processes are reached only by effects the
  policy in force allows. Roots are a configuration line rather than a capability patch: `read_file`
  under one root, `write_file` under a narrower one, `fetch` refused. Four effects - `DecodeJSON`,
  `EYGParse`, `Hash`, `Sign` - are checked by nothing, since they compute over values they were given.
- **A refusal is not a crash and not a half-step.** The program continues with `Error(reason)`, and
  the host never performed the effect, so there is no partial file and no window in which the tool
  trusted something that was not there.
- **A store outside the history, read in slices.** `ReadFile` takes `offset`/`limit` and `Search`
  takes a `limit` spent while walking, so a knowledge base or an instruction set can live under a
  root while a session pulls the slice it needs. `guides/how-to-read-in-slices.md` is the how-to;
  this tree is the working example, since every claim in `docs/world/` re-runs in well under a
  second and nothing enters the prompt until a session asks for it.
- **What you give up:** the model writes EYG rather than JavaScript and `bash`. The forms it needs
  are in `skills/eyg-codemode/SKILL.md` (loaded automatically); the surface syntax is
  <https://eyg.run/guides/eyg-syntax-guide> and the effect reference is
  <https://eyg.run/guides/cli-effects-reference>; `action: "reference"` prints the builtin
  names and the effect surface without performing an effect. The language *skill* is the separate
  pi package, declared in `.pi/settings.json`; `pi list` prints the absolute path a
  declaration of it resolves to on your machine.
- **When not to use it:** a workspace whose agent must run arbitrary host commands - builds, git,
  a compiler - or a session whose job is editing this package's own source. If the harness itself
  should be written in EYG - its own loop, its own model client, a project config file - that is
  the language repository's Overlay harness, not this package
  (`docs/world/entities/overlay.agent-harness.md`).
- **Costs** live in `AGENTS.md`'s command table, dated where they were measured; a capture taken
  outside this workspace names where it came from (`guides/tool-reference.md`).

## What it installs

Each path this package ships, and what it is for:

| path | what it is |
| --- | --- |
| `extensions/eyg-codemode.ts` | the one pi extension: registers `eyg`, the `eyg_subagent` spawner and the operator's `/eyg-grant`, resolves policy/roots/runner from inside the package, writes the entry that puts the guard around the program, renders the rows, reads the registry scopes |
| `host/guard.eyg` | the host every call runs in: one handler per effect the surface file lists, the policy applied to each, and a label it does not name left with no host |
| `policies/agent-roots.eyg` | the default policy: files under the call's roots, nothing else, `.env.eyg` never readable |
| `policies/deny-all.eyg` | the narrowest policy: a session that may only compute |
| `policies/spawner-effects.eyg` | `agent-roots` with an allowlist over each of its fields, for a child session: `EYG_SUBAGENT_EFFECTS` names the fields it may perform, unset refuses every gateable one |
| `libraries/search.eyg` | the search helper bound as `search_lib` by the `libraries` parameter; carries the `metadata` record the registry reads |
| `lib/render-helpers.mjs` | the pure shapes the tool and its test share (plain JS: jiti does not transform a `.mjs`, so annotations in it are a parse error at load) |
| `test/render-helpers.test.mjs` | the unit test over those shapes and the drift guard |
| `bin/agent/gen-surface.mjs` | generates `guides/eyg-surface.tsv` and drift-checks it: `--check` against four inputs, `--builtins <the page as markdown> --write` to re-capture the builtin rows |
| `bin/agent/doc-checks.mjs` | the six doc checks over this package's prose: one term, resolving citations, headings, no mirrors, no dated prose, line count; one row each in `bin/agent/audit.sh` |
| `test/fixtures/surface.PROVENANCE.md` | where the surface file's builtin rows were captured, when, their checksum, and how to re-capture them |
| `test/fixtures/rule_mapping.gleam` | the runtime's `rule_mapping` recorded verbatim, so the guard runs without the language repository present (`test/fixtures/rule_mapping.PROVENANCE.md`: where it came from, its checksums, how to refresh it) |
| `skills/eyg-codemode/SKILL.md` | the pi skill loaded when a model writes EYG: the forms, what a refusal means, how to ask the registry |
| `skills/eyg-basics/SKILL.md` | the hot-path subset of the language skill: the forms a first EYG program gets wrong, at ~15% of the full language-skill package's markdown (`docs/world/decisions/ADR-008-language-skill-home.md`) |
| `guides/` | this package's tutorial, how-tos and tool reference, plus `eyg-surface.tsv`: the builtin rows and one effect row per name with the policy field that decides it |
| `notes/`, `docs/world/`, `pi-simple-world-model/` | the decision record, the claims with the tool that checks them |

## Commands that run here

`AGENTS.md` carries the command table with measured costs: `node --test 'test/*.mjs'`,
`eyg check` on the shipped modules, `node pi-simple-world-model/bin/world_{lint,map,verify}.mjs`,
and `pi --world-model-check`. Do not run `node --test test/` - node takes a file or a glob,
not a directory (`docs/world/traps.md`).
