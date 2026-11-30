---
name: pi-codemode-local-strata-wall
description: Why the persona harness's pass cap is 18000 s while the tool's own per-call caps stay small, and what the local model server forced
date: 2026-11-29
---

Every provider this workspace talks to is a model server on this machine, so a session's
wall is generation on this box, not a network round trip. That is the reason a persona
pass needs a wall an installed package would never carry.

## The two numbers that are not the same thing

- `PASS_CAP_S = 18000` in `bin/agent/persona-run.mjs` is how long one **persona session**
  is allowed to run before the harness kills it and tallies what it wrote. It bounds the
  experiment, not the tool.
- The tool's own caps - 120 s per `eyg` call, 300 s per spawned subagent - are per call and
  stay as they are. A persona pass that needs more wall is a slow model, not a slow guard:
  the 2026-11-29 to-do pass spent 21270 ms of tool time inside 6886 s of wall, so raising the
  per-call cap would buy nothing and would let a genuinely hung run sit for minutes.

Raising the per-call cap is the tempting wrong fix. It makes the wall bigger where the
time is not spent, and it weakens the one check that keeps a mis-shaped ask from sitting
until the timeout (`notes/pi-codemode-misshaped-ask.md`).

## Why `.pi/settings.json` carries the timeouts

`httpIdleTimeoutMs` and `retry.provider.timeoutMs` are pi's, not this package's. They are
set here because this project is the workspace that runs the measurements; a package that
someone else installs into their project does not inherit them. `notes/pi-codemode-project-settings-key.md`
records which keys this package reads from a project's settings and which it does not -
these two are pi's, read by pi.

## What the cap is for

A killed pass is still evidence: the harness streams the transcript as pi writes it, so a
pass cut at the cap is talliable up to the call it reached (`8ece72e`). The cap exists so a
pass that never ends does not run forever, and the record now says which happened -
`killed_at_cap` true or false - so a tally from a killed pass is never read as a completed
one.
