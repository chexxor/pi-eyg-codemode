name: pi-codemode-persona-coverage-residual
description: M1 (persona coverage) status after the delegator persona - the specific gap is closed, the residual is seven effects
date: 2026-12-04
status: current

## What the delegator persona closed

The `personas/2026-11-30-delegator` pass (two runs, recorded in
`personas/pass-records.json`) exercised the surface the earlier todo-mari and
maintainer passes never touched: `eyg_subagent` (three spawns), `extern` (four
keeps), `AppendFile`, `CWD`, `Now`, `Random`, `Sleep`, `StandardError`, `Hash`,
`DeleteFile`, `DecodeJSON`, `MakeDirectory`, and the `describe_function` action.

That was the specific M1 gap - a persona that delegates to a subagent, keeps
bindings across calls, and writes appends - and it is closed.

## The measured residual

`node bin/agent/persona-coverage.mjs --gap` (2026-12-04) now answers:

- effects performed: **16 of 23** - never performed: `CreateKey`, `Env`, `Exit`,
  `EYGParse`, `Flip`, `Sign`, `StandardIn`
- actions used: 7 of 7 - never used: none
- tools registered: 2 of 2 - never used: none
- extern keeps: 8, subagent spawns: 6, library calls: 9

The seven never-performed effects split two ways. Four are unchecked by any policy
field - `CreateKey`, `EYGParse`, `Flip`, `Sign` - so a program may perform them
under every shipped policy, but no recorded persona has asked for them. Three are
policy-field effects - `Env`, `Exit`, `StandardIn` - that the default policy
refuses or that a persona has not exercised in a way the tally counts as
performed (Env is refused in some passes, Exit has no field in agent-roots, and
StandardIn requires a stdin effect a persona never asked for).

## Why this is an honest closure, not a dodge

M1's target was the spawner/extern/AppendFile gap, and a persona now covers it.
The residual is a *different* and smaller gap: crypto and stdin/exit effects no
persona task has needed yet. Closing it requires a persona whose task actually
uses key creation, signing, parsing EYG source, a coin flip, reading the
environment, exiting, and reading stdin - a task no recorded persona was given.

The coverage measurement is offline and reads `personas/pass-records.json`, so
this residual is re-runnable on a fresh clone: run the command above and it
prints the seven names.

## The trigger to close the residual

A persona pass whose task requires one of the seven - e.g. a "sign a file and
verify the signature" task would exercise Sign, CreateKey, Hash, and (to catch
the exit) a deliberate Exit. Run it with `bin/agent/persona-run.mjs --persona
<new persona> --project <dir> --model <provider/name>`, then re-run
`bin/agent/persona-coverage.mjs --gap` and the residual shrinks.
