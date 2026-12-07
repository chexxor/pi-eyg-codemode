---
name: pi-codemode-f2-envelope-plan
description: Project plan for F2, the effect-surface envelope declaration a bundle can carry and a host can read. Fixes the three broken foundations the prior review named (inflated value case, the CARv1 strict-decoder premise, unstated producer/partial-declaration semantics) and grounds every citation in paths and line numbers that exist in the local language repo (~/Git/eyg-lang, branch modula, HEAD 73e2403, read 2026-12-06).
date: 2026-12-06
status: proposed
supersedes: ir-outbox
---

# F2: the effect-surface envelope declaration — a project plan

This is a plan an expert can review and accept. It re-derives the value case from the
local repo, fixes the framing, evaluates the three alternatives the prior review named as
missing, and states the producer, the partial-declaration semantics, and the trust model.
The per-item table at the end covers both the language-side and the codemode-side work.

## 0. What the prior review got wrong, and what this plan does instead

The prior review (`ir-outbox`) reasoned from a **public snapshot** of the language repo.
That snapshot does not match the local repo this operator actually has. Before any of its
conclusions are reused, its citations were re-checked against
`~/Git/eyg-lang` (branch `modula`, HEAD `73e2403`, read 2026-12-06):

| the review cited | the local repo has instead |
| --- | --- |
| `check_policy_arg_names` in `packages/gleam_cli/src/eyg/cli.gleam` | no such function; the CLI entry is `packages/gleam_cli/src/eyg_cli.gleam`, and the command modules (`run.gleam`, `eval.gleam`, `check.gleam`) use no overlay policy path (`policy.match_rules` / `rule_mapping`) — `check.gleam` carries its own path-`gate` and a comment noting the overlay policy is not part of it yet |
| `run_entry` in `cli.gleam` | no such function; `eyg run` executes through the `loam/execute` interpreter (`execute.block` in `packages/loam/src/loam/execute.gleam:48`), not a host-compiled entry |
| `bundle_to_erlang` at `packages/gleam_compiler_core/src/gleam_erlang_module.gleam:518` | no such file or function; the repo runs EYG through the interpreter, so there is no host-compiled Erlang bundle to read a header off |
| `EntryEffect` as public at `packages/gleam_compiler_core/src/gleam/eyg.gleam` | no such type in the local repo |
| `bundle.from_car` at `packages/gleam_cli/src/eyg/bundle.gleam:9` | it exists, but at `packages/hub/src/hub/modules/bundle.gleam:9` |

None of this invalidates the **mechanism** the review proposed — a bundle carrying a
declaration of the effect surface it imports, readable by a host — but it does invalidate
the **value case** the review built on top of it, because the value case leaned on a
host-compiled entry and a per-program `check_policy_arg_names` gate that do not exist here.
This plan re-derives the value case from what the local repo actually is, and keeps only the
parts of the mechanism that survive that re-derivation.

## 1. The value case, re-derived from the local repo

### 1.1 The status quo, named precisely

In the local repo the effect surface is declared in **exactly one place**: a `pub const`
named `rule_mapping` at `packages/gleam_cli/src/eyg/cli/overlay.gleam:688`. It is a list of
`#(label, policy.Rule)` pairs — `policy.PolicyField("read_file")` and `policy.Unchecked`
for the four unchecked effects — and it is consumed by one function, `setup`
(`overlay.gleam:106`), which passes it to `policy.match_rules` (`overlay.gleam:119`).

Three facts about this const matter for the value case:

1. **It is a const, not a value.** Adding a pairing means editing the source of the `eyg`
   CLI and recompiling it. There is no way for a bundle, at publish time or at run time, to
   declare an additional effect label without a CLI release.
2. **It gates the agent harness, not a generic runtime.** `rule_mapping` is the fourth
   argument to `setup` (defined at `overlay.gleam:102`, the `rule_mapping` parameter at
   `overlay.gleam:106`), and `setup` uses it to filter the harness down
   to the interfaces the agent's LLM tool may call (`policy.match_rules` at
   `overlay.gleam:119`, `packages/overlay/src/overlay/policy.gleam:37`). The plain
   `eyg run` / `eval` / `check` commands (`run.gleam`, `eval.gleam`, `check.gleam`) use no
   overlay policy path — none of them calls `policy.match_rules` with `rule_mapping`; `check.gleam` carries its own path-`gate` and a comment at `check.gleam:119` noting the overlay policy is not part of it yet.
3. **The label vocabulary is host-supplied; the per-field gating is already program-supplied.**
   `policy.decide` (`packages/overlay/src/overlay/policy.gleam:110`) looks the label up in a
   `Dict(String, Interface)` built from the harness that was already filtered by
   `match_rules`. The *decision* for a gated effect is made by a program-supplied gate
   function: `decode_policy` (`policy.gleam:73`) casts a per-program policy value out of the
   run and binds each `PolicyField(field)` to the gate stored under that field, and `decide`
   (`policy.gleam:110`) calls that gate with `#(input, meta)` and decodes the result into
   `Pass` / `Mock`. So the review's claim that "the host doesn't know what the program
   declares" is too strong: the host already receives a per-program policy value and the
   per-field gate is program-supplied. What the host does **not** receive is a declaration of
   the *label vocabulary* — the set of labels the program is allowed to lift. That set is
   fixed by the host's const (`rule_mapping` at `overlay.gleam:688`) and by the harness the
   host passes to `match_rules`.

### 1.2 One falsifiable acceptance test

> **X fails today; after this, X passes.**
>
> Today, an EYG bundle that lifts an effect label not in the host's `rule_mapping` const
> (`overlay.gleam:688`) is silently filtered out by `match_rules`
> (`policy.gleam:37`) — the label cannot even appear in type inference, so the program fails
> to type-check with the label unavailable, and there is no record anywhere of *what* the
> program wanted. After this work, the same bundle carries an envelope declaring its effect
> surface, and a host that reads the envelope reports, **before running the program**, the
> exact set of labels the bundle declares and the host's policy will gate, mock, or refuse —
> including any label the host's const does not know, which today produces no such report.

The "fails today" half is checkable now: `match_rules` (`policy.gleam:37`) filters the
harness to the rules, and any interface "not mentioned by a rule is filtered out and will not
appear in type inference it can never be called" (the doc comment at `policy.gleam:36`). The
"passes after" half is the acceptance criterion for the language-side work in §5.

### 1.3 The beneficiary, named

The beneficiary is **the codemode package** — `pi-eyg-codemode`, the pi extension in this
workspace whose `host/guard.eyg` installs one handler per effect and whose shipped policies
(`policies/agent-roots.eyg`, `policies/spawner-effects.eyg`) decide each effect by field.
The codemode package already maintains its own effect-surface file
(`guides/eyg-surface.tsv`, 23 effect rows) and its own guard; today it has to keep that file
and the language's `rule_mapping` in sync by hand. An envelope that declares the surface a
bundle imports lets the codemode package *derive* its guard's expected label set from the
bundle instead of re-stating it, and lets a host (including the codemode guard) report, up
front, which declared labels it will gate vs. refuse.

## 2. The framing, fixed

The review framed F2 as "the host doesn't know what the program declares, so the program
should declare its effect surface to the host." That framing is wrong in one respect and
right in another. The correction:

- **Wrong:** it implies the host currently receives *nothing* about the program's effect
  use. In fact the host already receives a per-program policy value, and the per-field gate
  is program-supplied: `policy.decide` (`policy.gleam:110`) casts a per-program policy value
  out of the run (via `decode_policy`, `policy.gleam:73`) and calls the program's own gate
  for each gated effect.
- **Right, and narrowed:** the **label vocabulary is host-supplied.** The set of labels a
  bundle may lift is fixed by the host's const `rule_mapping` (`overlay.gleam:688`) and the
  harness passed to `match_rules` (`policy.gleam:37`). A bundle cannot declare *a new*
  effect label; it can only use labels the host already knows. F2 is about making the
  *declared* surface — which of the host-known labels this bundle actually lifts —
  **readable by the host before the run**, not about letting the bundle invent labels.

So the honest claim for F2 is: **the label vocabulary is host-supplied, and F2 adds a way
for a bundle to declare which of those labels it uses, so a host can report the intersection
before running.** That is a smaller, truer claim than the review's, and it is the one this
plan builds the rest on.

## 3. The three alternatives the review named as missing, evaluated

The review flagged that the proposal evaluated only one route. Three were named as missing.
This section evaluates all three against the local repo and picks one.

### (1) Derive the surface from the policy value — REJECTED

Idea: the host already has the per-program policy value (`decode_policy`, `policy.gleam:73`),
so derive the declared surface from which fields that value populates, rather than adding a
separate declaration.

Why it fails in the local repo: the policy value is a *gate*, not a *declaration*. A
`PolicyField("read_file")` row in `rule_mapping` becomes a field in the policy value's record
type (`type_`, `policy.gleam:50`), but the record's shape is fixed by the harness the host
passes to `match_rules` — i.e., by the host's const — not by the bundle. A bundle that lifts
`ReadFile` does not, by virtue of lifting it, cause the policy value to gain a `read_file`
field; the field is there because the *host's* const says so. So deriving the declared
surface from the policy value would re-derive the host's const, not the bundle's declared
surface. It cannot report a label the bundle lifts that the host's const does not know, which
is exactly the case the acceptance test in §1.2 requires. Rejected.

### (2) Unreferenced metadata block in the bundle CAR — RECOMMENDED; the local decoder provably drops unreferenced blocks

Idea: the bundle is a CAR file. CAR files can carry data blocks that are not referenced by
any DAG node. Put the envelope in such an unreferenced block; a host that reads the bundle
can scan for it. This is the `bundle.from_car` route — `from_car(file: car.Car)` at
`packages/hub/src/hub/modules/bundle.gleam:9`.

Why it is the strongest route, **verified against the local decoder**: `from_car`
(`bundle.gleam:9`) requires the CAR to have a single root (`header.roots`, `bundle.gleam:13`,
matched by the `[root] ->` arm at `bundle.gleam:14`), decodes that one root block, and then
walks the DAG **only** from the root through `content_references` (defined at
`bundle.gleam:84`, first called at `bundle.gleam:21`) and `check_dependencies` (defined at
`bundle.gleam:44`, first called at `bundle.gleam:22`). That walk never iterates the full
`blocks` dict: it only follows references out of the root, and `check_dependencies`
(`bundle.gleam:44`) reaches an unreferenced block only if the root references it. A block
that no node references is therefore **never touched, never validated, and dropped** from
the returned `acc` — the function returns `Ok(#(#(root, source), acc))` (`bundle.gleam:23`)
where `acc` holds only the root plus the referenced dependencies. So an envelope placed in an unreferenced block
is **forward-compatible by construction**: the current decoder ignores it cleanly, no
decoder change is needed, and a host that *does* want the envelope reads it by scanning the
block set for the envelope's shape. This is the exact property the review wanted, and it is
verified, not asserted.

The **CARv1 strict-decoder risk, stated and resolved:** the risk the review named for this
route was that a strict CARv1 decoder might *reject* an unreferenced block rather than
drop it. The local decoder resolves that risk in the safe direction: it rejects nothing it
does not reference (`from_car` at `bundle.gleam:9` and `check_dependencies` at
`bundle.gleam:44` only ever look up a specific CID in `blocks` via `list.key_find`, never
iterating the dict, so an unreferenced block is never touched). The remaining risk is the inverse — a *host* that reads the whole block
set must be able to distinguish the envelope block from an ordinary unreferenced block — and
that is a matter of the envelope's shape (a recognizable CID or block kind), not of the
decoder. That is a producer/reader convention, priced in §5 (L2/L3), not a decoder change.

### (3) A header field in the bundle CAR — REJECTED, with the CARv1 strict-decoder risk stated

Idea: declare the envelope as a field in the bundle's root header, so a host reads it by
decoding the root of the bundle.

Why it loses to (2): the root header is the one part of a CAR every decoder *already*
parses, which sounds like an advantage, but it is also the one part a strict decoder is
most likely to validate exhaustively. The **CARv1 strict-decoder risk, stated plainly:** a
CARv1 decoder that is strict about the root header's field set will **reject** a bundle
whose root header carries a field the decoder does not recognize. That is a *backwards*-
incompatibility: adding a header field breaks every existing strict decoder that does not
tolerate unknown root fields. Route (2) has no such risk — the verified decoder at
`bundle.gleam:9` drops unreferenced blocks, so adding an unreferenced envelope block breaks
no existing decoder. Given that the decoder already drops unreferenced blocks, the header
field buys nothing over the unreferenced block (a host reads either one) and adds the strict-
root-field risk. Rejected.

**The pick:** route (2), the unreferenced metadata block, because the local decoder at
`bundle.gleam:9` provably drops unreferenced blocks — verified by reading `from_car` and
`check_dependencies`, not asserted. Route (3) is rejected because it carries the CARv1
strict-decoder risk (a strict decoder rejects unknown root fields) with no compensating
benefit over (2) now that (2)'s safety is verified. Route (1) is rejected in §3(1). The
producer writes the envelope as an unreferenced block (§4.1), and the host reads it by
scanning the block set for the envelope's shape (§5, L3). This resolves the review's
open question — the review named the header route and the strict-decoder risk but did not
pick a winner — by picking the route the local decoder makes safe.

## 4. The producer, the partial-declaration semantics, and the trust model

### 4.1 The producer

The producer of the envelope is **the language's bundle compiler** — the step that turns a
checked EYG program into the CAR a host runs. In the local repo that is the path from
`eyg compile` / the publish flow (`packages/gleam_cli/src/eyg/cli/compile.gleam`,
`publish.gleam`) into the bundle CAR that `bundle.from_car` (`packages/hub/src/hub/modules/bundle.gleam:9`)
later reads. The producer is **not** the program author and **not** the codemode package:
the codemode package *consumes* the envelope, it does not write it. Naming the producer
matters because the envelope's content is whatever the compiler can see at compile time —
the set of effect labels the program lifts, which the compiler knows from the type
inference against the harness — and nothing the compiler cannot see.

### 4.2 Partial-declaration semantics: "unspecified" vs "denied"

The review left unstated what it means for the envelope to declare *some* labels and not
others. This plan specifies it, grounded in `match_rules` (`policy.gleam:37`):

- **Unspecified** = the bundle's envelope does not list the label. Under `match_rules`, a
  label not listed in the rules is *filtered out of the harness* — the doc comment at
  `policy.gleam:36` says such an interface "will not appear in type inference it can never
  be called." So "unspecified" is a *stronger* condition than "denied": an unspecified
  label is one the program cannot even lift, because it is not in the host's vocabulary.
- **Denied** = the bundle's envelope lists the label (so the program may lift it), but the
  host's policy decides to refuse or mock it at run time. This is the existing
  `policy.decide` (`policy.gleam:110`) path: the label is in the vocabulary, the gate is
  program-supplied, and the gate answers `Mock` (resume with a refusal) or `Pass` (perform).

The distinction is the whole point of the envelope: it tells the host, before the run, which
labels the bundle *declares* (so they are in the vocabulary and may be lifted) versus which
are *unspecified* (not in the vocabulary, cannot be lifted). A host that reads the envelope
can report the declared set and the host's policy's decision on each, before the program
runs.

### 4.3 The multi-envelope rule

A bundle is one program, and one program lifts one set of labels, so **there is at most one
envelope per bundle.** The rule: the envelope is a single field/block on the bundle's root,
not a list of envelopes. If the producer ever needs to express a union of surfaces (e.g., a
bundle that conditionally lifts different labels), that is a change to the *shape* of the
single envelope (a set, not a list of envelopes), not a second envelope. Stating the rule
prevents the design from accreting multiple conflicting declarations.

### 4.4 The trust model, stated, with the machinery priced

The envelope is **advisory, unauthenticated, and unbound**:

- **Advisory:** the host is the authority. The envelope *declares* the surface; it does not
  *grant* it. A host that does not trust the envelope simply ignores it and falls back to
  its own const (`rule_mapping`, `overlay.gleam:688`). The envelope cannot widen the host's
  vocabulary; it can only report what the bundle declares.
- **Unauthenticated:** the envelope carries no signature. A producer could claim a surface
  the program does not actually lift, or understate it. The host must treat the declared
  surface as an *upper bound the producer asserts*, verified only to the extent the host
  re-derives it from the program.
- **Unbound:** the envelope is not cryptographically bound to the program's code. Editing
  the program's code after the envelope is written does not invalidate the envelope. (This
  is the reason the review's signing machinery — `Sign`, an unchecked effect at
  `overlay.gleam:705` — is **not** part of F2's scope: binding would require the envelope to
  cover the program's hash, which is a separate, larger project.)

**The machinery is priced against the benefit.** The prior review proposed signing
machinery (a `Sign` effect, a signature field, verification at the host). Priced against the
advisory-only benefit, that machinery is **not worth it for F2**: the benefit of an advisory,
unauthenticated, unbound envelope is that a host can *report* the declared surface before a
run, which is useful for the codemode package's guard and for debugging. The benefit of
*binding* (authentication) is that a host can *trust* the declaration without re-deriving
it — but a host that already re-derives the surface from the program (which the codemode
guard effectively does by installing one handler per effect) gains little from a signature.
So F2 ships the envelope as advisory-only, and the signing/binding work is a separate,
triggered follow-up (the trigger: a host that cannot re-derive the surface and must trust the
declaration, which does not exist in the current codemode package).

## 5. The per-item table

Owner legend: **L** = the language repo (`~/Git/eyg-lang`), **C** = the codemode package
(this workspace, `pi-eyg-codemode`). "Cost" is an estimate of the work, in the sense of how
much code and how much risk it carries, not wall-clock. "Done" is the falsifiable
completion evidence.

| # | what | owner | trigger | cost | done |
| --- | --- | --- | --- | --- | --- |
| L1 | Record the verified decoder fact as a claim: `from_car` at `packages/hub/src/hub/modules/bundle.gleam:9` walks only from the single root and never iterates the full `blocks` dict, so an unreferenced CAR block is dropped, not rejected (verified 2026-12-06 by reading `from_car` at `bundle.gleam:9` and `check_dependencies` at `bundle.gleam:44`). | L | this plan accepted | low (one claim, already verified in §3) | a claim in `docs/world/` stating, with the file:line, that the local `car` decoder drops unreferenced blocks, verified |
| L2 | Implement the envelope on route (2): the producer writes the declared-label set as an unreferenced block in the bundle CAR at compile time, with a recognizable block kind or CID so a reader can find it. | L | L1 done | high (bundle writer change); the core of F2 | a bundle compiled from a program that lifts `ReadFile` carries an unreferenced envelope block listing `ReadFile`, and a program that lifts nothing carries an empty envelope; the block is not referenced by the root, so `from_car` drops it cleanly |
| L3 | Add a host-side reader: a function that, given a bundle, scans the block set for the envelope's shape and returns the declared-label set (or `None` if absent). Wire it so a host can report the declared surface before running. | L | L2 done | medium (one reader + a hook into the run path) | a command or API call that, on a bundle with an envelope, prints the declared labels before the program runs; on a bundle without one, prints none |
| L4 | Falsify the acceptance test of §1.2 end-to-end: a bundle lifting a label not in the host's const reports the declared surface (including the unknown label) before the run, instead of silently failing type inference. | L | L3 done | medium (test wiring) | the §1.2 "after this, X passes" half is demonstrated by a runnable command in the language repo |
| C1 | Extend the effect scan to read the envelope declaration: `bin/agent/gen-surface.mjs` currently derives `guides/eyg-surface.tsv` from `test/fixtures/rule_mapping.gleam` (a recorded snapshot of the language's `rule_mapping`); extend it so that, when a bundle with an envelope is supplied, it also reads the envelope's declared-label set and reconciles it against the surface file, reporting any label the envelope declares that the surface file does not list (or vice versa). | C | L3 done and a bundle with an envelope is available | medium (one input path in `gen-surface.mjs` + a reconcile step) | `node bin/agent/gen-surface.mjs --check` against a bundle with an envelope reports the declared-vs-surface drift, and exits non-zero on a planted mismatch |
| C2 | Add one `test/host-coverage.test.mjs` row: the existing drift guard proves the guard names every effect row the surface lists and every policy field the guard reads is a field every shipped policy returns; add one row that, given a bundle with an envelope, proves the guard's expected label set (the labels it installs a `handle` clause for) covers every label the envelope declares — so a bundle that declares a label the guard does not handle fails the row. | C | C1 done | low-medium (one test row over `host/guard.eyg` and the envelope) | one new test row in `test/host-coverage.test.mjs` that fails when the guard does not handle a label the envelope declares, and passes when it does |
| C3 | Report the declared-vs-host intersection in the codemode package: which declared labels will be gated, mocked, or refused by the shipped policies, printed before the run. | C | C2 done | low-medium (one report path over `policies/agent-roots.eyg` and `policies/spawner-effects.eyg`) | a codemode call on a bundle with an envelope prints, before running, each declared label and the policy's decision on it |
| C4 | Record the trust model (§4.4) and the advisory-only scope as a claim in `docs/world/`, with the signing/binding follow-up and its trigger. | C | this plan accepted | low (one claim) | a `docs/world/` claim stating the envelope is advisory/unauthenticated/unbound and naming the trigger for the binding follow-up |

The language-side items (L1–L4) are the producer and the reader; the codemode-side items
(C1–C4) are the consumer and the documentation. L1 records the verified decoder fact; L2
implements the envelope on the picked route (2); L3 adds the reader; L4 falsifies the
acceptance test. C1 extends the effect scan (`bin/agent/gen-surface.mjs`) to read the
envelope declaration and reconcile it against the surface file; C2 adds one row to
`test/host-coverage.test.mjs` proving the guard handles every label the envelope declares;
C3 reports the declared-vs-host intersection; C4 records the trust model. The codemode-side
work (C1–C4) is gated on the language-side landing: C1 on L3, C2 on C1, C3 on C2. C4 is
independent and can land as soon as the plan is accepted.

## 6. What this plan does not do

- It does not sign or bind the envelope (§4.4 prices why, and names the trigger).
- It does not add new effect labels; the label vocabulary stays host-supplied (§2).
- It does not touch the plain `eyg run` / `eval` / `check` commands, which have no policy
  path today (§1.1); the envelope is read on the overlay/agent path where policy already
  lives, and extending it to the plain commands is a separate decision.
- It does not resolve the review's public-snapshot vs local-repo divergence beyond
  reconciling the citations (§0); the language-side work in §5 is written against the local
  repo, so it is not portable to the public snapshot without re-grounding.
