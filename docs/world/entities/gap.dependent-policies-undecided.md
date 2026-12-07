---
id: gap.dependent-policies-undecided
type: entity
owner: delegate
status: current
verified_at: 2026-12-07
verify: "test -f notes/pi-codemode-dependent-policies-research.md && grep -q 'Decide the dependency model' notes/pi-codemode-dependent-policies-research.md && ! grep -Rqi 'dependent-polic\\|dependency-rule\\|effect-to-effect' docs/world/decisions/"
confidence: high
sources: [notes/pi-codemode-dependent-policies-research.md, guides/how-to-write-a-policy.md, policies/agent-roots.eyg, host/guard.eyg, docs/world/entities/pi.session-grants.md, docs/world/runbooks/runbook.next-milestone.md]
supersedes: null
superseded_by: null
---

# Gap: how policies depend on each other, on location and on an override is undecided

The record-of-rules shape names one independent rule per effect, and the guard applies each
around its own effect with no channel between them (`policies/agent-roots.eyg`,
`policies/deny-all.eyg`, `host/guard.eyg`). The question this record opens is the dependency
the operator asked for, in two halves: a different policy set per action location (workspace
vs home vs another project vs a subdirectory), and dependency rules - Action1 allowed if
Action2 is allowed, Action1 denied if the EYG expression has something special about it, and
a password for overriding the policy.

The research is done: `notes/pi-codemode-dependent-policies-research.md` grounds both halves
in what the tree already does (a rule already reads the location and the value; the override
seam already exists as a grant), records the prior art (OPA/Rego's `if` conditions and
fail-closed defaults, sudo/JIT's scoped-and-expiring tokens, jitsudo's OPA-gated
`--break-glass`), names the three dependency rules against the mechanism, lists the five open
questions, and ends with a six-task set. What is missing is the decision the task set's first
three tasks write: the dependency model (effect-to-effect channels, shared decided facts, or a
composition order), the per-location shape (location-keyed rules in one record, or a record
chosen by location), and the override split (a rule checks the override, a grant issues it,
or both stay outside the record). Until a decision record in `docs/world/decisions/` names
those, the dependency is a research note, not a mechanism.

This record's `verify` answers while the hole is open: the research note exists, its task set
is named, and no decision record for dependent policies has landed in `docs/world/decisions/`.
When the decision record lands, the `! grep -Rqi` half fails and this record moves with the
new evidence.

## Not this

- Not the per-path decision a rule already makes - `under` and `hide_secrets` in
  `policies/agent-roots.eyg` already decide by location and by name; this record is about
  *different rules per location* and *rules that read other rules*, which the record of rules
  does not carry.
- Not the grant mechanism itself - what a grant does and why it sits on the operator's side
  is `docs/world/entities/pi.session-grants.md` and `notes/pi-codemode-session-grants.md`;
  this record asks whether a *rule* can issue or check an override, not whether the grant
  works.
- Not a feature: nothing in `policies/`, `host/guard.eyg` or `lib/` moves until the decision
  is written, and no shipped policy is loosened to imitate one.
