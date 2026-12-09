---
id: gap.cascading-permissions-undecided
type: entity
owner: delegate
status: superseded
verified_at: 2026-12-09
verify: "test -f notes/pi-codemode-cascading-permissions-research.md && grep -q 'Decide the composition model' notes/pi-codemode-cascading-permissions-research.md && test -f docs/world/decisions/ADR-007-cascading-policy-composition.md && grep -q 'Composition model: replace' docs/world/decisions/ADR-007-cascading-policy-composition.md && grep -q 'Precedence rule: deny-wins' docs/world/decisions/ADR-007-cascading-policy-composition.md && grep -q 'personas/<name>/policy.eyg' docs/world/decisions/ADR-007-cascading-policy-composition.md"
confidence: high
sources: [notes/pi-codemode-cascading-permissions-research.md, guides/how-to-write-a-policy.md, policies/agent-roots.eyg, host/guard.eyg, docs/world/decisions/ADR-007-cascading-policy-composition.md, docs/world/runbooks/runbook.next-milestone.md]
supersedes: null
superseded_by: ADR-007-cascading-policy-composition
---

# Gap closed: how a policy cascades across system, workspace and persona is decided

The policy a call gets is chosen by a fixed six-slot order that *replaces* rather than
*merges*: exactly one module wins, and a higher slot that names a policy does not add to a
lower one (`guides/how-to-write-a-policy.md`, "Which policy a call gets"). The question this
record opened was the cascade the operator asked for - a decision that depends on *where* the
session is (system-wide, this workspace, a subdirectory) and *who* is running (a named agent
or persona), composed rather than replaced.

It closed on 2026-12-08, with the decision record in `docs/world/decisions/ADR-007-cascading-policy-composition.md`. The decision is: **composition model: replace** (the six-slot order stays as it is; exactly one module wins, and the others are skipped; the unit of the decision is the whole record of rules), **precedence rule: deny-wins** (a higher-trust layer's deny cannot be weakened by a lower-trust layer; the `policy` argument already can only narrow, which is deny-wins in disguise), and **where a persona's policy is named: `personas/<name>/policy.eyg`** (a file under the persona's directory, a new slot in the six-slot order between the spawner and the project key).

The rationale for the decision: the merge is a language act that is not available in the installed CLI (`eyg v0.1.0`), and a tool act that reads both modules and combines their records would violate the invariant that a policy module is self-contained and imports nothing (`invariant.policy-self-contained`). The language has no record-merge builtin, and a policy module imports nothing, so the merge is either a language act (ask the language for a record-composition builtin or an `extends` on the policy record - the same ask as `gap.policy-record-extension`) or a tool act that reads both modules and combines their records before handing one to the guard. The decision is to keep replace: the six-slot order is already a cascade of one decision, and the unit of the decision is the whole record of rules.

The implementation (tasks 4-6 in the research note) is not started until the decisions are made, and this record is the decision. The implementation is a separate milestone, and it moves a different file depending on the answer.

The implementation landed on 2026-12-08, one milestone later: the persona slot reads `EYG_PERSONA` and is recorded in `docs/world/entities/pi.persona-policy-slot.md`, with the launchers in `guides/how-to-run-a-persona.md`. Task 4 (the tool-side merge) never applied, because task 1 chose replace.

## Not this

- Not the six-slot order itself - how one policy is chosen is `docs/world/entities/pi.policy-config.md`
  and the table in `guides/how-to-write-a-policy.md`; this record is about composing *more*
  than one, and the decision is to keep the replace, not to merge.
- Not the record-extension ask - a policy module extending the record another returned is
  `docs/world/entities/gap.policy-record-extension.md`; the cascade's merge question is the
  same ask seen from the composition side, and the decision record `ADR-007-cascading-policy-composition.md`
  names which one it is: replace, not merge.
- Not a feature: nothing in `policies/`, `host/guard.eyg` or `lib/` moves until the implementation
  is written, and no shipped policy is loosened to imitate one. The implementation is a separate
  milestone, and it moves a different file depending on the answer.
