---
name: pi-codemode-delegator-persona
description: The delegator persona, the two passes it ran, what the first pass's friction turned into in the code, and the one fix the second pass proved only by probe rather than by a third run
date: 2026-11-30
---

## Why a third persona

`bin/agent/persona-coverage.mjs` reads `personas/pass-records.json` against the package's own
source (the effect rows of `guides/eyg-surface.tsv`, the tools `extensions/eyg-codemode.ts`
registers, the `ACTIONS` list). Before this persona (`@measured 2026-11-30 by
`node bin/agent/persona-coverage.mjs --gap --before 2026-11-30`): 8 of 23 effects performed,
`describe_function` never used, `eyg_subagent` never used, 1 `extern` keep in seven passes. The
spawner and the kept-binding store had no persona coverage at all, because
`bin/agent/persona-run.mjs` gave every session `--tools eyg`.

`personas/2026-11-30-delegator/persona.md` is Nadia, a staff engineer writing a handover report
for a repo she did not write. Her habits are delegation and reuse, so the task forces the four
things no earlier persona touched: a subagent with a call budget, an `extern` keep used in a
second call, an `AppendFile` progress log, and a deliberate refusal she must work around (the
directory above the project). She is also asked for `Hash`, `Sleep`, `Random`, `StandardError`,
`DeleteFile` and `CWD`, which is what made the second pass show the frictions below.

Both passes: `--model strata/qwen3.8-flash-next-q2_0 --timeout 18000 --tools eyg,eyg_subagent`,
scratch project written by `bin/agent/new-project.mjs`, record into `personas/pass-records.json`.

## The delta

`node bin/agent/persona-run.mjs --transcript <run2.jsonl> --compare <run.jsonl>` prints this; the
transcripts are gitignored, so the table is the record.

| | pass 1 (before the fixes) | pass 2 (after) |
| --- | --- | --- |
| calls | 35 | 57 |
| performed | 15 | 22 |
| type mismatch | 7 | 4 |
| parse refusal | 6 | 10 |
| guard refusal | 0 | 1 |
| timeout | 0 | 12 |
| effects performed | 8 | 14 |
| `extern` keeps | 4 | 3 |
| subagent spawns | 3 | 3 |
| library calls | 0 | 2 |
| `pi_exit` / killed at cap | 0 / false | 0 / false |
| wall, s | 744 | 2479 |
| tool time, ms | 16915 | 848303 |

The counts that moved in the direction the fixes aimed at are the ones the fixes targeted: the
three subagent spawns in pass 1 all died before the child started, and in pass 2 one child
answered in 3:51 with a full inventory of `src/`; type mismatches fell from 7 to 4; the kept
helper was written, read back and used in three later calls rather than poisoning the scope.

The number that went the wrong way is the timeout, 0 → 12, and it is not a regression in the
spawner. Two of the twelve are children hitting their wall (120 s and 180 s); ten are the same
`Hash` ask, retyped. That is the finding the note exists for.

## What the first pass fixed in the code

- **The child's model was the parent's bare id.** Every `eyg_subagent` spawn from a session
  started with `--model strata/qwen3.8-flash-next-q2_0` answered `Model "qwen3.8-flash-next-q2_0"
  is ambiguous across providers: strata-server/…, strata/…` and the child never started
  (`@measured 2026-11-30, three calls in the first pass). `childArgv` now receives
  `provider/id` (`ctx.model.provider` in `extensions/eyg-codemode.ts`).
- **A refused binding did not stop its neighbours.** `extern: "workspace"` refused to keep
  `count_lines` because its source performs `ReadFile`, then wrote `server_lines`, whose source
  names `count_lines`. The module landed in the scope, every later call imported it, and each
  one aborted on `variable undefined: count_lines` before its own program ran. `externBindings`
  now carries the refusal forward to any binding that names a refused name
  (`lib/render-helpers.mjs`). Narrowing, not widening: nothing that was kept before stops being
  kept unless it would have compiled against a name the call did not write.
- **A pass whose model is not served looked like a clean pass.** It exits 0 with 0 calls; the
  record now carries `provider_errors`, the count of `stopReason: "error"` rows.
- **A killed child said only "timed out".** The status line now names the two levers, `timeout`
  up to `SUBAGENT_MAX_TIMEOUT_S` (300 s) or a smaller task. The caps themselves are unchanged.

## The Hash finding, fixed by probe, not by a third run

`Hash` is one of the four effects no policy field decides. Its guard clause pins the record's
`bytes` with `let _ = !binary_size(bytes)`, but `algorithm` was a type variable, so
`perform Hash({algorithm: "sha256", bytes: …})` passed the entry check, reached the host, and the
run printed nothing for the whole cap - the same failure mode as
`docs/world/entities/gap.unchecked-effect-ask-costs-the-cap.md` for one field of one effect.
Ten calls, 293.4 s of the pass's wall between them (`@measured 2026-11-30 by summing the
`timed out after` status lines of the calls whose program named `Hash` in
`.ai-work/personas/2026-11-30-delegator/run2.jsonl`); five spellings tried: `"sha256"`, `"sha-256"`, `1`, `Sha256({})`,
`Sha256({})` with `!binary_from_integers` bytes. Nadia reported it as "the `Hash` stall is not a
refusal - the policy never sees it".

The clause now states the tag too:

```
handle Hash(({algorithm, bytes}, resume) -> {
  let _ = !binary_size(bytes)
  let _ = match algorithm {
    SHA256({}) -> { {} }
  }
  let reply = perform Hash({algorithm: algorithm, bytes: bytes})
  resume(reply)
}, cont)
```

`node bin/agent/misshape-probe.mjs --program
test/fixtures/unchecked-ask-misshape-hash-algorithm.eyg` answers
`1 mis-shaped ask(s) named by the check in 0.341 s, 0 runs, 0 bytes of run output`, and
`node bin/agent/refusal-probe.mjs --program test/fixtures/unchecked-ask-wellshaped.eyg` still
prints `the four unchecked effects answered` (`@measured 2026-11-30`). The pin costs 0.34 s and a
named row; the run it prevents costs up to the call's whole cap.

What is **not** proved: that the second pass's ten timeouts drop to zero. The fix went in after
pass 2, so the delta table above measures the fixes that were in the tree before it. A third pass
of this persona is the trigger to close that sentence - `node bin/agent/persona-run.mjs
--transcript <run3.jsonl> --compare <run2.jsonl>` is the command that does it.

## What the persona asked for that the package cannot give

- `Hash` on a file she quoted: the digest is computable once the ask's shape is stated; the
  wish recorded in her report was to make it work or say it does not.
- A helper that does I/O. The keep rule is deliberate (see `notes/pi-codemode-kept-bindings.md`):
  she had to split the read from the count, and said so in her report.
- Reading one level above the project. Refused, named, and pointed at `/eyg-grant`; she worked
  around it with the shipped `search` library inside her root.
