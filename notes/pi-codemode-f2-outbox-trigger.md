name: pi-codemode-f2-outbox-trigger
description: The F2 IR Outbox is blocked until the language side accepts and implements the proposal. The trigger to re-run is named here.
date: 2026-12-04

The F2 (IR Outbox) item of the work plan is blocked on the language side. The proposal is
in place and committed in the language repo (`docs/world/proposed/ir-outbox.md`, commit
`e2f8963`), but the language repo is read-only from this workspace — the implementation
of the `Outbox` IR node + eval rule + per-domain policy + IR test case is the language
repo's work, not this package's.

The trigger to re-run F2 is the operator's review of the proposal. When the operator
accepts the proposal (or amends it and the amendment is committed), this package's F2
work is:
- Extend the effect scan (`lib/effect-scan.mjs`) to recognize the `Outbox` effect in the
  grounding records, so the drift guard (F3) can compare the envelope's declared surface
  against the guard's handler list.
- Add a test case that exercises the Outbox effect through the guard, with a per-domain
  policy that allows a subset of the effects.

The cost is small — the scan already has the per-effect pattern table, and the test case
is one row in `test/host-coverage.test.mjs`.

The proposal's grounded design is:
- The IR node: `Outbox(rules: List(#(String, Rule)), policy: state.Value(m))` in
  `packages/gleam_ir/src/eyg/ir/tree.gleam` — a single node that carries the rules and
  the policy on the IR itself.
- The `dag_json` row: a decoder case for a new kind tag and the mirror encoder row in
  `packages/gleam_ir/src/eyg/ir/dag_json.gleam`, reusing the existing Cons/Tail encoding
  for the rules list.
- The evaluation rule: the overlay loop (`packages/gleam_cli/src/eyg/cli/overlay.gleam:416`)
  reads the root node and feeds `rules` to `policy.match_rules` and `policy` to
  `policy.decode_policy`. `policy.decide` stays the seam.
- The test cases: `spec/ir_suite.json` pins the encoding and the CID of an `Outbox`
  document; `spec/evaluation/effects_suite.json` pins a decision path in which an
  `Outbox`-declared effect is `Mock`ed.

The proposal's `Why` section records the grounding: the policy machinery is real and pure
(`policy.gleam:37-48`, `:110-143`), but the `rule_mapping` that drives it is passed into
the CLI's `setup`, not carried on the program. The Outbox extends the surface without
touching the CLI — the program declares its own surface, and the runner decides whether
to honour it through the existing `policy.decide` seam.
