---
id: gap.cascading-permissions-undecided
type: entity
owner: delegate
status: current
verified_at: 2026-12-07
verify: "test -f notes/pi-codemode-cascading-permissions-research.md && grep -q 'Decide the composition model' notes/pi-codemode-cascading-permissions-research.md && ! grep -Rqi 'cascading\\|layered-permission\\|policy-cascade' docs/world/decisions/"
confidence: high
sources: [notes/pi-codemode-cascading-permissions-research.md, guides/how-to-write-a-policy.md, policies/agent-roots.eyg, host/guard.eyg, docs/world/runbooks/runbook.next-milestone.md]
supersedes: null
superseded_by: null
---

# Gap: how a policy cascades across system, workspace and persona is undecided

The policy a call gets is chosen by a fixed six-slot order that *replaces* rather than
*merges*: exactly one module wins, and a higher slot that names a policy does not add to a
lower one (`guides/how-to-write-a-policy.md`, "Which policy a call gets"). The question this
record opens is the cascade the operator asked for - a decision that depends on *where* the
session is (system-wide, this workspace, a subdirectory) and *who* is running (a named agent
or persona), composed rather than replaced.

The research is done: `notes/pi-codemode-cascading-permissions-research.md` grounds the
question in the six-slot order and the record-of-rules shape, records the prior art (Codex
CLI v0.133's config-layer precedence with deny-wins and admin floors, OS ACL inheritance,
ABAC, per-agent role scoping), names the three axes (location, trust, identity), lists the
five open questions, and ends with a six-task set. What is missing is the decision the task
set's first three tasks write: the composition model (replace or merge), the precedence rule
(deny-wins vs. last-wins), and where a persona's policy is named. Until a decision record in
`docs/world/decisions/` names those, the cascade is a research note, not a mechanism.

This record's `verify` answers while the hole is open: the research note exists, its task set
is named, and no decision record for the cascade has landed in `docs/world/decisions/`. When
the decision record lands, the `! test -d ... && ls ... | grep` half fails and this record
moves with the new evidence.

## Not this

- Not the six-slot order itself - how one policy is chosen is `docs/world/entities/pi.policy-config.md`
  and the table in `guides/how-to-write-a-policy.md`; this record is about composing *more*
  than one.
- Not the record-extension ask - a policy module extending the record another returned is
  `docs/world/entities/gap.policy-record-extension.md`; the cascade's merge question is the
  same ask seen from the composition side, and the decision record this record waits for
  names which one it is.
- Not a feature: nothing in `policies/`, `host/guard.eyg` or `lib/` moves until the decision
  is written, and no shipped policy is loosened to imitate one.
