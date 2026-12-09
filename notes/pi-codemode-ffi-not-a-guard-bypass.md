---
name: pi-codemode-ffi-not-a-guard-bypass
description: The language repo's FFI (modula branch, spike/ffi/) targets builtins, not effects, so it cannot bypass this package's host guard; no patch is required.
date: 2026-12-08
---

# The FFI path does not bypass the host guard

## The question

The language repository's workspace (read-only from here) has a working FFI
implementation on the `modula` branch under `spike/ffi/` plus the compiler and
interpreter changes it argues for (`ADR-004-performance-ffi`). The question this
session answered: does that FFI path open a security hole in this codemode
package that needs a patch?

## The answer

No. The FFI path targets **builtins**, and the host guard decides **effects**, not
builtins. Because a running program reaches the outside world only through
effects, and the FFI mechanism changes only the bodies of builtins, the FFI path
cannot bypass the guard. There is no hole, so no patch is written.

## Why the two do not touch

The word "guard" is overloaded across the two trees, and the confusion is the
whole risk. There are two different things that both get called a guard:

| | this package | the language repo (modula) |
| --- | --- | --- |
| file | `host/guard.eyg` | `spike/ffi/guard.mjs` (and the `Number.isSafeInteger` check the compiler emits into `js.gleam`) |
| what it is | the effect-deciding host: one `handle <Label>` clause per effect row of `guides/eyg-surface.tsv` | a numeric range check spliced into emitted JavaScript |
| what it decides | whether a program may perform an effect, and with what value | whether an integer result is `Number.isSafeInteger`, else throws `Unrepresentable` |
| where it runs | inside the entry the tool writes, around the model's program | in the compiled output, per call site |
| touches effects | yes - it is the host for them | no - builtins are pure computation |

They share a name and nothing else: different trees, different mechanisms, no
interaction. A program running under this package's guard cannot reach the FFI
guard, and the FFI guard decides nothing the policy cares about.

## The evidence, grounded

**The FFI targets builtins, not effects.**
`@measured 2026-12-08 by `git show modula:spike/ffi/manifest.json`` (read from the
`modula` branch of the language repository without checking it out). Every entry's key is
`["builtins.json", <name>]` with `<name>` one of `int_multiply`, `int_add`,
`int_divide`, `int_subtract`, `base64_encode`, `list_fold`. All six are `!`-prefix
builtins declared in `spec/builtins.json`. None is an effect label. The resolver's
own output (`RESULTS.md` section 1, `@measured 2026-12-05` as recorded there) names
the same set and rejects `base64_encode` precisely because the contract does not
declare it - the mechanism only admits names a builtin contract already names.

**The guard decides effects, not builtins.**
`@measured 2026-12-08 by `grep -oE 'handle [A-Za-z]+[[:space:]]*\(' host/guard.eyg | sort -u``
(23 effect labels, matching the 23 effect rows of `guides/eyg-surface.tsv`);
`@measured 2026-12-08 by `grep -nE 'handle [!]' host/guard.eyg`` (no match - the guard
names no `!` builtin). `guides/eyg-surface.tsv` keeps the two kinds apart: 29
`builtin` rows and 23 `effect` rows (`@measured 2026-12-08 by `awk` over the file).
The guard's `build` wraps only the 23 effect handlers around the body; builtins are
evaluated inside the body as pure functions, and no `handle` clause ever intercepts
one. `test/host-coverage.test.mjs` pins this: "the guard names every effect in the
surface file" asserts the handled labels equal the surface's effect rows exactly.

**The FFI changes bodies, not the effect surface.**
`ADR-004-performance-ffi` (modula), Decision 2: the manifest "lives in the CAR
envelope, not the term," so "a consumer that fetches a CAR must be able to read the
manifest from the CAR" and "a program's content identifier is unchanged by a
manifest entry" (`RESULTS.md` section 1: "the resolver never touches the IR term").
A fast body can therefore not add an effect label a program did not already carry -
it swaps the implementation of a name the program already names. The set of effects
a program may perform is fixed by its source and decided by the guard, and the FFI
does not move that set.

**A host fast path cannot re-enter the machine across an effect row.**
The one FFI entry that would have let a body cross an effect boundary is refused on
that exact ground. `manifest.json`'s `list_fold` entry has precondition
`reducer_is_pure` ("the reducer performs no effects"), `decidable_from_literals:
false`, and the resolver answers `REFUSE` (`RESULTS.md` section 1). The note field
states the security property: "a host reduce cannot honour a row the reducer
crosses, so the precondition is not decidable at the call site and the entry is
refused." That is the design principle doing its job: because a fast body cannot be
proven effect-free, it is not admitted. The FFI mechanism structurally excludes any
body that performs an effect, which is the only thing the guard decides.

**The two guards are in different trees and never interact.**
This package's guard is `host/guard.eyg`, imported by the per-call entry
(`test/host-coverage.test.mjs`: "the guard is imported first"; the entry wraps the
program in `guard.build(...)`). The FFI's guard is emitted inside the language
repo's compiler (`packages/gleam_compiler/src/eyg/compiler/js.gleam`) and run in
the compiled output. This tree never imports the language repo at run time
(`invariant.policy-self-contained`; AGENTS.md: "Nothing in this tree reads another
workspace at run time"), and the language repo's FFI never imports this package's
guard. There is no path by which a program under the effect guard reaches the FFI
guard, or by which the FFI mechanism changes what the effect guard decides.

## What would have to be true for a hole to exist

For the FFI to bypass the guard, one of these would have to hold, and none does:

1. An FFI fast body performs an effect. It cannot: builtins are pure, and the one
   entry whose body would re-enter the machine across an effect row (`list_fold`) is
   refused.
2. The FFI adds a new effect label to a program's surface. It cannot: it changes
   only the body of an existing builtin, beside the IR term, without changing the
   term or its content identifier.
3. The FFI mechanism reaches this package's guard, or this package's guard reads the
   FFI manifest. Neither happens: the trees do not import each other at run time.
4. The FFI's "guard" is mistaken for the policy guard and trusted to decide an
   effect. It is not: the FFI guard is a numeric range check; it has no `Pass`/
   `Mock` contract, no policy field, and no reach over an effect label.

## Conclusion and the record this leaves

The FFI path does not bypass the host guard, for the structural reason that the
guard decides effects and the FFI touches only builtins. No patch to
`host/guard.eyg` or `lib/render-helpers.mjs` is required. The note is the
deliverable.

The one durable fact worth carrying forward, and the reason the word "guard" is
dangerous here: this package's guard and the language repo's FFI guard are unrelated
mechanisms that share a name. If the language repo later generalises its FFI to
admit a host body that performs an effect, or to add effect labels, the analysis
above would have to be re-run - the property that makes it safe is exactly the
property that would be broken. The trigger to revisit is an FFI entry whose
precondition is `decidable_from_literals: false` yet is admitted, or a manifest key
that names a label from the `effect` rows of this package's surface file rather than
the `builtin` rows.
