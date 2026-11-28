---
name: pi-codemode-persona-delta
description: The same persona run before and after the four fixes, tallied from the transcripts by the harness, what actually dropped, and the two things the tally was wrong about until it was fixed
date: 2026-11-28
---

## What was re-run

`bin/agent/persona-run.mjs` starts a pass and tallies it, or replays a transcript already on
disk:

```
node bin/agent/persona-run.mjs --persona personas/2026-11-26-todo-mari/persona.md \
  --project /abs/scratch/project --model qwen3.8-flash-next-iq3_xxs --timeout 2700
node bin/agent/persona-run.mjs --transcript /abs/scratch/project/run.jsonl --compare /abs/older/run.jsonl
```

Transcripts live under `.ai-work/personas/<date>-<persona>/run.jsonl` and are untracked, so
this note is the record of the numbers; the command above re-counts any of them on this
machine.

## The todo persona, before and after

Same persona file, same model, same scratch project shape; the first pass ran on 2026-11-26,
before the fixes, the second on 2026-11-27, after commits `8e6f49a`, `bd89b95`, `038ff09` and
`452d99e`. Counted by the harness, not by the model.

| what the call was | before | after |
| --- | --- | --- |
| calls total | 32 | 38 |
| performed | 13 | 23 |
| type mismatch | 9 | 5 |
| parse refusal | 2 | 5 |
| guard refusal | 3 | 1 |
| timeout at the 30 s cap | 1 | 0 |
| info action (`config`, `effects`, `reference`, `list_functions`) | 4 | 4 |

| friction | before | after |
| --- | --- | --- |
| an eval call that printed nothing | 2 | 0 |
| a call that hit the wall | 1 | 0 |
| a type mismatch pointed at a surface row | 9 | 5 |
| a refusal that reads as a crash | 1 | 1 |
| a path named in a guard refusal | 2 | 1 |

What went down is the three things the fixes targeted: no eval call answers `[]` any more, no
call spends the cap on a wrong ask, and the type mismatches that happened were all answered by a
row of `guides/eyg-surface.tsv` rather than by guessing. What did not go down is the parse
refusals: 2 became 5. That is not a regression the fixes caused - it is the same model writing
the syntax it knows, and the second pass simply made more attempts because it stopped wasting
calls on argument shapes.

The second pass was killed by the harness cap before the session settled, so it counts 38 calls
and not the calls it would have made; the first pass ran to its end.

## The maintainer persona

Dana, a maintainer of an existing JavaScript repo (`personas/2026-11-27-maintainer/persona.md`),
made 53 calls: 27 performed, 19 parse refusals, 4 type mismatches, 3 info actions, no guard
refusal, no timeout, no call that printed nothing from an eval. The cost of that pass is syntax,
not permissions: twelve attempts went on finding the shape of a function literal -
`fn(a, acc) { ... }`, `\a, acc -> { ... }`, `fn(x) -> x` - before `(a, acc) -> { ... }` parsed.

`action: reference` had already answered it. At call 8 the session printed the builtin row for
`!list_fold`, whose signature is `(List(a), b, (a, b) -> b) -> b` (`grep -n list_fold
guides/eyg-surface.tsv`); the model read that row as a description and not as syntax. The
findings this pass leaves for the next goal, in the same rule as every other row:

- a signature column answers the shape but not the syntax, and this package's prose carries no
  worked function literal (`grep -rq 'function literal' guides/ skills/` answers nothing); the
  worked examples are the language skill's, which is the packaging question parked in
  `docs/world/entities/gap.language-skill-home-undecided.md`;
- a parse refusal pastes the runner's error and adds nothing of its own
  (`refuseToRun` at `extensions/eyg-codemode.ts:1192`), while a type mismatch and an invented
  builtin each get a pointer to `action: reference`;
- a maintainer's actual job - change a few lines in a file - has no effect: the answer is read the
  file, rebuild the text, write it back, and nothing in `guides/` says so in those words.

## Two things the first version of the tally got wrong

The buckets and the friction greps searched the whole answer. A call whose program *prints* a page
of this package's skill is a call that printed the words "timed out after", and the first
tally read it as a timeout: the after-fix todo pass showed 1 wall-hit that was not one, and 7
"path outside the roots" hits that were mostly a program printing a note about refusals. The
tally now reads the status line and the guard's refusal record only (`statusLine` and `toolText`
in `bin/agent/persona-run.mjs`), and `test/persona-tally.test.mjs` holds the eleven shapes that
must be told apart. Re-counting the archived transcripts is the way to see the difference: the
baseline replay prints the same 32 calls either way; the after-fix replay prints 23 performed
and 0 timeouts rather than 21 and 1.
