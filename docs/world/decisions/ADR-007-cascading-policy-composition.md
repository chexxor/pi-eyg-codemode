---
id: ADR-007-cascading-policy-composition
type: adr
owner: human
status: suspect
verified_at: 2026-12-08
verify: "test -f docs/world/decisions/ADR-007-cascading-policy-composition.md && grep -q 'Composition model: replace' docs/world/decisions/ADR-007-cascading-policy-composition.md && grep -q 'Precedence rule: deny-wins' docs/world/decisions/ADR-007-cascading-policy-composition.md && grep -q 'personas/<name>/policy.eyg' docs/world/decisions/ADR-007-cascading-policy-composition.md && ! grep -Rqi 'cascading\\|layered-permission\\|policy-cascade' docs/world/decisions/"
confidence: high
sources: [notes/pi-codemode-cascading-permissions-research.md, guides/how-to-write-a-policy.md, policies/agent-roots.eyg, host/guard.eyg, docs/world/entities/gap.cascading-permissions-undecided.md, docs/world/entities/pi.policy-config.md, docs/world/entities/overlay.policy-rules.md]
supersedes: null
superseded_by: null
---
# ADR-007: the cascading policy composes by replace, deny-wins, and a persona's policy is named in `personas/<name>/policy.eyg`

## Context

The policy a call gets is chosen by a fixed six-slot order that *replaces* rather than *merges*:
exactly one module wins, and a higher slot that names a policy does not add to a lower one
(`guides/how-to-write-a-policy.md`, "Which policy a call gets"). The question this record answers
is the cascade the operator asked for - a decision that depends on *where* the session is
(system-wide, this workspace, a subdirectory) and *who* is running (a named agent or persona),
composed rather than replaced.

The research is done: `notes/pi-codemode-cascading-permissions-research.md` grounds the question
in the six-slot order and the record-of-rules shape, records the prior art (Codex CLI v0.133's
config-layer precedence with deny-wins and admin floors, OS ACL inheritance, ABAC, per-agent role
scoping), names the three axes (location, trust, identity), lists the five open questions, and
ends with a six-task set. This record is the decision the task set's first three tasks write: the
composition model (replace or merge), the precedence rule (deny-wins vs. last-wins), and where a
persona's policy is named.

The three axes the cascade must answer:

1. **Location axis** (system → workspace → subdirectory). Prior art: OS ACL inheritance, Codex
   config layers. This tree's seam: `ctx.roots` already cascades by location; a policy cascade by
   location would add a second decision over the record, keyed on `cwd` and the roots.
2. **Trust axis** (higher-trust layer's deny cannot be weakened by a lower-trust layer). Prior
   art: Codex's deny-wins and `requirements.toml` floors. This tree's seam: the `policy` argument
   already can only narrow, and a grant is an operator act - the same "widening is a human act"
   rule the cascade would extend.
3. **Identity axis** (named agent/persona runs under its own role's policy). Prior art: per-agent
   tool-subset scoping, Microsoft least-privilege-for-agents. This tree's seam: `EYG_SUBAGENT_POLICY`
   already lets a spawner name a child's policy, which is the per-invocation case of the persona
   axis; a named persona would be a stable role, not a one-off spawner.

## Decision

**Composition model: replace.** The six-slot order stays as it is: exactly one module wins, and
the others are skipped. There is no merging. The unit of the decision is the whole record of rules,
not one rule. A higher slot that names a policy replaces the lower one (and only when it narrows).

The rationale: the merge is a language act that is not available in the installed CLI (`eyg v0.1.0`),
and a tool act that reads both modules and combines their records would violate the invariant that
a policy module is self-contained and imports nothing (`invariant.policy-self-contained`). The
language has no record-merge builtin, and a policy module imports nothing, so the merge is either
a language act (ask the language for a record-composition builtin or an `extends` on the policy
record - the same ask as `gap.policy-record-extension`) or a tool act that reads both modules and
combines their records before handing one to the guard. The decision is to keep replace: the
six-slot order is already a cascade of one decision, and the unit of the decision is the whole
record of rules.

**Precedence rule: deny-wins.** A higher-trust layer's deny cannot be weakened by a lower-trust
layer. The `policy` argument already can only narrow, which is deny-wins in disguise: a higher slot
that names a policy does not add to a lower one, it replaces it, and only when it narrows. The
precedence rule is: when two layers disagree, the deny wins. A lower-trust layer cannot widen what
a higher-trust layer denied.

The rationale: Codex says deny always wins, so a lower layer cannot weaken a higher one. This
tree's `policy` argument already can only narrow, which is the same rule. The precedence rule is
deny-wins, and the axes that compose are the trust axis (higher-trust layer's deny cannot be
weakened by a lower-trust layer) and the location axis (a subdirectory cannot widen what the
workspace denied). The identity axis (a persona's policy) composes by replace: the persona's policy
replaces the lower slots, it does not merge with them.

**Where a persona's policy is named: `personas/<name>/policy.eyg`.** A persona is a named role. Its
policy is a file under the persona's directory, `personas/<name>/policy.eyg`. A new slot in the
six-slot order, between the spawner and the project key, reads this file when the session is started
as a named persona. The slot is: the persona's policy, read from `personas/<name>/policy.eyg` when
the session is started as a named persona, and it replaces the lower slots, it does not merge with
them.

The rationale: the spawner path (`EYG_SUBAGENT_POLICY`) covers one-off children; a stable persona
needs a stable name. The file `personas/<name>/policy.eyg` is the stable name: it is a file in the
persona's directory, it is self-contained (it imports nothing), and it is readable in full where it
is used. The alternative was a key in `.pi/settings.json` (a `eyg.personas` map), but that would
require the tool to read a new key and resolve a map, which is a significant change to the tool's
current behavior. The file is the simpler choice: it is a module the tool already knows how to read,
and it is self-contained.

## Options considered

| option | what a policy author writes | what it costs |
| --- | --- | --- |
| **Replace (shipped)** | unchanged; the six-slot order picks exactly one module | nothing; the cascade is already a cascade of one decision. The unit of the decision is the whole record of rules. A persona's policy is a new slot in the order, and it replaces the lower slots. |
| **Merge (language act)** | a record-composition builtin or an `extends` on the policy record | the language has no record-merge builtin, and the ask is the same as `gap.policy-record-extension`. Rejected: the merge is a language act that is not available in the installed CLI, and the package does not wait for one. |
| **Merge (tool act)** | the tool reads both modules and combines their records before handing one to the guard | a significant change to the tool's current behavior: the tool would parse and combine the policy modules, which violates the invariant that a policy module is self-contained and imports nothing. Rejected: the tool would become a policy interpreter, which moves the boundary out of reach of configuration. |

The persona's policy is a file in the persona's directory, not a key in `.pi/settings.json`:

| option | what a persona author writes | what it costs |
| --- | --- | --- |
| **`personas/<name>/policy.eyg` (shipped)** | a policy module in the persona's directory | nothing; the file is self-contained, it imports nothing, and it is readable in full where it is used. A new slot in the six-slot order reads it. |
| **`eyg.personas` map in `.pi/settings.json`** | a map of persona names to policy paths in the settings file | a significant change to the tool's current behavior: the tool would read a new key and resolve a map. Rejected: the tool already reads the settings file for `eyg.policy` and `eyg.roots`, and adding a new key would require a new reader and a new refusal message. |
| **Invocation grant** | a grant the operator makes when the persona is invoked | the grant is a session entry, and it is not a stable name: a persona that is invoked twice would need two grants. Rejected: a stable persona needs a stable name, and the grant is the per-invocation case, not the stable role. |

## Consequences

- The six-slot order gains a new slot: the persona's policy, read from `personas/<name>/policy.eyg`
  when the session is started as a named persona. The slot is between the spawner and the project
  key, and it replaces the lower slots, it does not merge with them.
- The precedence rule is deny-wins: a higher-trust layer's deny cannot be weakened by a
  lower-trust layer. The `policy` argument already can only narrow, which is the same rule.
- The composition model is replace: the unit of the decision is the whole record of rules, not one
  rule. A persona's policy replaces the lower slots, it does not merge with them.
- What is gained: a stable name for a persona's policy, and a precedence rule that says a
  lower-trust layer cannot weaken a higher-trust one.
- What is lost: the ability to merge two policies. A persona cannot extend the workspace policy,
  it replaces it. The trade-off is: the merge is a language act that is not available, and the tool
  act would violate the invariant that a policy module is self-contained.

## Not this

- the six-slot order itself - how one policy is chosen is `docs/world/entities/pi.policy-config.md`
  and the table in `guides/how-to-write-a-policy.md`; this record is about composing *more* than
  one, and the decision is to keep the replace, not to merge.
- the record-extension ask - a policy module extending the record another returned is
  `docs/world/entities/gap.policy-record-extension.md`; the cascade's merge question is the same
  ask seen from the composition side, and the decision this record names is replace, not merge.
- the implementation - the tool-side merge (task 4 in the research note) and the persona seam
  (task 5) are not started until the decisions are made, and this record is the decision. The
  implementation is a separate milestone, and it moves a different file depending on the answer.
