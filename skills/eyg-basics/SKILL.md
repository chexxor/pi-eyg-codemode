---
name: eyg-basics
description: "Write or fix EYG source through the `eyg` tool or the CLI: no infix operators, `!`-prefixed builtins, tagged `match` with braced arms, effects bound and matched as values. Use before the first EYG program of a session, or whenever a program answers a parse or type error. The full language reference is the separate language-skill package's `eyg-expressions` skill; this is the hot-path subset. Not for this package's own source."
---

# EYG basics: the hot path

EYG is expression-based: no statements, no loops, no infix operators, and a block's value is its
last expression. The forms below are the ones a first program gets wrong; each row pairs the shape
that fails with the shape EYG has instead.

| What you write | What EYG has |
| --- | --- |
| `1 + 2`, `a == b`, `xs \|> f` | `!int_add(1, 2)`, `!equal(a, b)`: no infix operator parses, so no type change fixes one |
| `!list_map(xs, f)`, `!str_len(s)` | an invented builtin: the set is closed - fold with `!list_fold`, and ask `action: "reference"` for the names |
| `match x { 1 -> .. }`, `_ -> ..` | tags only, every arm braced, the else branch starts with `\|`: `match v { Ok(x) -> { x } \| (o) -> { 0 } }` |
| `match (perform F({..})) {` | an effect is not a scrutinee: bind it - `let r = perform F({..})` - then match `r` |
| `if flag { 1 } else { 2 }`, `true` | no `if` and no boolean literals: `True({})` and a match on the tag |
| `let x = 1.5`, `let n: Int = 1` | integers only and types inferred: scale to cents; write no annotation |
| a program ending in `let` | end with the bare expression that uses the binding, or the run answers `unexpected end of input` |
| `{new: 1, ..r}` | a record spread overwrites existing fields; adding one means listing every field in a fresh record |
| `[1, "a"]` | lists are homogeneous: two types live in a record `{n: 1, s: "a"}` |
| `() -> { 1 }` | a function takes at least one parameter: `(_) -> { 1 }`; `f(a, b)` is sugar for the curried `f(a)(b)` |
| `let handle = 1` | `handle`, `perform`, `match` and `import` are keywords, not names |
| `let x = 1 # one` | `//` comments to end of line; `#` starts a content reference |
| `contents: "text"` in a write | the write effects take `Binary`: `contents: !string_to_binary("text")` |

## Effects are values, and refusals are values

`perform Name({...})` returns a value: `Ok(v)` or `Error(reason)` for most effects, an `Option`
for `Env`, the unit value for output. A refusal from the host policy arrives as an ordinary
`Error` value in that shape, never as a crash, so bind the answer and match it - a program that
drops the answer on the floor reports nothing. Recursion needs `!fix`, which passes the function
to itself; `!list_fold` is the loop, because there is no `for`, `each` or `while`.

## The loop that keeps errors cheap

`eyg check -c '<code>'` first: it names the position and the offending token, and the fix is that
token, not a reformat of the block. `eyg eval -c` for a pure value - it stays pure and answers
`error: unhandled effect` if the program performs one. `eyg run` only when the program performs
an effect. Re-run the same command and proceed only at exit 0.

## Where the rest lives

The full language reference - every form, every builtin, the traps table with the exit status each
one prints - is the `eyg-expressions` skill in the separate language-skill package this project's
`.pi/settings.json` declares. What a call here may perform is answered without the language:
`guides/eyg-surface.tsv` is one row per effect with the policy field that decides it, and
`action: "effects"` answers what the policy in force decides for every one.
`skills/eyg-codemode/SKILL.md` carries the harness side: what a refusal means and how to ask for
a widening.