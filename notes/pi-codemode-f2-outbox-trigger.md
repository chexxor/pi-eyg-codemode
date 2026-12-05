name: pi-codemode-f2-outbox-trigger
description: The F2 IR Outbox is blocked until the language side accepts and implements the proposal. The trigger to re-run is named here.
date: 2026-12-04

The F2 (IR Outbox) item of the work plan is blocked on the language side. The proposal is
in place and committed in the language repo (`docs/world/proposed/ir-outbox.md`, commit
`e2f8963`), but the language repo is read-only from this workspace — the implementation
of the `Outbox` IR node + eval rule + per-domain policy + IR test case is the language
repo's work, not this package's.

The trigger to re-run F2 is the Open question in the proposal:

> **Is the per-domain policy the right unit, or should the Outbox carry the domain name
> and let the policy decide the allowed effects per domain?**

When the language side decides that question and moves the proposal (accepts it, writes
the IR node, adds the eval rule, adds the test case), this package's F2 work is:
extend the effect scan (`lib/effect-scan.mjs`) to recognize the `Outbox` effect in the
grounding records, and add a test case that exercises the Outbox effect through the
guard. The cost is small — the scan already has the per-effect pattern table, and the
test case is one row in `test/host-coverage.test.mjs`.

The proposal's grounded design is:
- The IR node: `Outbox(domain, payload, effects)` — a single node that carries the
  domain, the payload, and the set of effects the domain may perform. The IR tree
  already has the shape for this (the `Effect` node in `docs/guides/ir.md`), and the
  eval rule is one clause in `eval.eyg` that performs the effects the domain names.
- The per-domain policy: the policy module decides which effects the domain may
  perform, and the guard applies the policy to the Outbox's effect set.
- The IR test case: `effects_suite.json` carries a test case that exercises the Outbox
  effect through the guard, with a per-domain policy that allows a subset of the effects.

The proposal's `Why` section records the grounding: the IR tree, the evaluator, and
`effects_suite.json` all have the shape for this, and the effect surface is the
intersection of three files (the CLI's, the guard's, and the policy's). The Outbox
extends the surface without touching the CLI — the policy decides the per-domain
effect set, and the guard applies it.
