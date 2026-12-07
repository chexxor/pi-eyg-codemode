---
name: pi-codemode-cascading-permissions-research
description: Initial research on cascading permissions - system-wide, workspace-local, and agent/persona-specific policy profiles - grounded against this tree's policy resolution order and the record-of-rules shape, with the prior art and an ordered task set for the milestone
date: 2026-12-07
---

# Cascading permissions: research and task set

The question the operator asked: how would this package decide a policy when the decision
depends on *where* the session is (system-wide, this workspace, a subdirectory) and *who*
is running (a named agent or persona), rather than on a single module the operator named?

This note is an investigation, not a feature. It grounds the question in what the tree
already does, records the prior art found in other systems, lists the open questions, and
ends with an ordered task set for the milestone.

## Where this tree already cascades

The policy a call gets is chosen by a fixed six-slot order, stated once in
`guides/how-to-write-a-policy.md` ("Which policy a call gets"):

1. the call's `policy` argument - honoured only when it names a policy the chain already
   chose or the narrowest shipped policy (`deny-all`), so it can only narrow
2. a grant the operator made in this session with `/eyg-grant`
3. the spawner's policy for a subagent (`EYG_SUBAGENT_POLICY`), read only when
   `EYG_CODEMODE_DEPTH` says this package started the process
4. `eyg.policy` in `.pi/settings.json`
5. `EYG_POLICY`
6. `policies/agent-roots.eyg`, the package default

This is already a cascade, but it is a cascade of *one* decision: exactly one module wins,
and the others are skipped. There is no merging. A higher slot that names a policy does not
add to a lower one - it replaces it (and only when it narrows). The unit of the decision is
the whole record of rules, not one rule.

That is the shape the extension has to compose against. A policy module is a function
`rules(ctx) -> record`, where the record names one rule per effect the guard names
(`policies/agent-roots.eyg` and `policies/deny-all.eyg` both end `{rules}`, and
`guides/how-to-write-a-policy.md` says "the record is the interface and the decision inside
it is data"). `ctx` carries `roots`, `cwd` and `fields` - the tool writes it into the entry
it generates. Two consequences for cascading:

- **The context is already threaded.** `ctx.roots` is how the roots cascade (the spawner's
  narrowed roots, then the project key, then `EYG_ALLOWED_ROOTS`, then the working directory,
  plus a grant's additions, in that order - `guides/how-to-write-a-policy.md`). A
  system/workspace/persona policy cascade would arrive through the same `ctx`, so the seam
  already exists; what is missing is a second level of decision *over* the record, not a
  different `ctx`.
- **The record is the unit.** Composing two policies means composing two records rule by
  rule, with a precedence rule (which rule wins when two disagree). The language has no
  record-merge and a policy module imports nothing (`invariant.policy-self-contained`), so
  the merge is either a language act or a tool act that reads both modules and combines
  their records before handing one to the guard.

The guard is where the composition would land, because it is the one host for every effect
(`host/guard.eyg`), and it already applies the resolved policy around the program. But the
guard is this package's file and the note `notes/pi-codemode-policy-shape.md` keeps the
record-of-rules shape on purpose: a generic `decide(effect, value)` field does not
type-check, and a record with fewer fields is a hole, not a default. A cascade that
composes records must preserve that property - the effective record still names every effect
the guard names, or `test/host-coverage.test.mjs` stops passing.

## Prior art: other systems

Found via Kagi search on 2026-12-07. Each is a different answer to "how do layers of policy
combine," and each names a property this tree would have to choose.

**Codex CLI permission profiles (v0.133, 2026-05-21).** Closest structural analogue.
`https://codex.danielvaughan.com/2026/05/22/codex-cli-permission-profile-inheritance-composable-security-policies-v0133/`

- Inheritance is config-layer composition, not an `extends` key: higher-precedence layers
  *add or replace* entries under the same profile name without restating it. The precedence
  chain is CLI flags → profile overrides → project config → user config → org-managed →
  system → built-in defaults - a seven-layer cascade that is the same shape as this
  package's six-slot order, one layer wider.
- Within a profile, `deny` overrides `write`, which overrides `read`; more specific paths
  win over broader; for network, deny overrides allow. A system-level `**/*.env = deny`
  cannot be overridden by a project-level `write` - **deny always wins**, so a lower-trust
  layer cannot weaken a higher-trust one.
- `requirements.toml` is an admin-enforced floor at the highest precedence: its deny rules
  are effectively immutable, applied without a restart on sign-in for managed plans.
- A `--trace` flag annotates each effective rule with the config file and line that defined
  it - the auditability answer to "which layer decided this."
- It is enforced through OS sandboxes (Seatbelt, bwrap+seccomp/Landlock, Windows ACLs), and
  a rule the sandbox cannot enforce is refused at start, not silently dropped.

**OS ACL inheritance (Solaris 11.4, Windows).** `https://docs.oracle.com/en/operating-systems/solaris/oracle-solaris/11.4/secure-files/acl-inheritance.html`
and `https://learn.microsoft.com/en-us/windows/security/identity-protection/access-control/access-control`.
A child object inherits the parent's ACL; the effective permission on an object may differ
from what its own ACL shows. Two properties: inheritance is a *traversal* rule (parent →
child, with explicit vs. default inheritance), and the effective set is the *union with
masking*, not a single layer winning. This is the per-location half of the operator's
question (workspace vs. subdirectory): a subdirectory would inherit the workspace's policy
unless it states its own.

**Attribute-Based Access Control (Databricks Unity Catalog).**
`https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/access-control/`
Privileges plus ABAC policies plus object ownership plus data-level restrictions. The
decision is a function of attributes of the subject, the action, the resource and the
environment - which is exactly the "who is running" half (a named persona is an attribute of
the subject).

**Per-agent role scoping (AI coding agents).**
`https://github.com/Playful-Sincerity/CCE-Claude-Code-Entities/blob/main/research/2026-04-15-stream3-permission-first-safety.md`
- a code-reviewer agent gets `[Read, Glob, Grep]`, a builder gets `[Read, Write, Edit, Bash]`
- per-agent-definition role scoping, not yet per-invocation.
`https://www.microsoft.com/en-us/security/blog/2026/07/16/least-privilege-for-ai-agents-identity-access-and-tool-binding/`
names the identity problem: an agent without a managed identity and least-privilege RBAC.
This is the persona half: a persona is a named role, and the policy it runs under is the
policy for that role, not the policy for the directory it happens to be in.

## The three axes, named

The operator's "system-wide, workspace-local, and agent/persona-specific" is three axes that
other systems answer independently, and the task set below keeps them separate:

1. **Location axis** (system → workspace → subdirectory). Prior art: OS ACL inheritance,
   Codex config layers. This tree's seam: `ctx.roots` already cascades by location; a policy
   cascade by location would add a second decision over the record, keyed on `cwd` and the
   roots.
2. **Trust axis** (higher-trust layer's deny cannot be weakened by a lower-trust layer).
   Prior art: Codex's deny-wins and `requirements.toml` floors. This tree's seam: the
   `policy` argument already can only narrow, and a grant is an operator act - the same
   "widening is a human act" rule the cascade would extend.
3. **Identity axis** (named agent/persona runs under its own role's policy). Prior art:
   per-agent tool-subset scoping, Microsoft least-privilege-for-agents. This tree's seam:
   `EYG_SUBAGENT_POLICY` already lets a spawner name a child's policy, which is the
   per-invocation case of the persona axis; a named persona would be a stable role, not a
   one-off spawner.

## Open questions

Each is a decision the milestone must make before code, and each names the file it would
move.

- **Composing records, or replacing them.** The six-slot order replaces; a cascade that
  *merges* needs a rule for "two records, one effect, which rule wins." The language has no record
  merge and a policy imports nothing, so the merge is either a language act (ask the language
  for a record-composition builtin or an `extends` on the policy record - the same ask as
  `gap.policy-record-extension`) or a tool act that reads both modules and combines their
  records before the guard. Which one is the milestone's to decide. (`host/guard.eyg`,
  `lib/render-helpers.mjs`.)
- **Deny-wins, or last-wins.** Codex says deny always wins, so a lower layer cannot weaken a
  higher one. This tree's `policy` argument already can only narrow, which is deny-wins in
  disguise. A location cascade (subdirectory overriding workspace) needs to say whether a
  subdirectory can *widen* what the workspace denied, and the prior art says no. Decide the
  rule before composing. (`guides/how-to-write-a-policy.md`'s table.)
- **Where the persona's policy is named.** A persona is a named role. Is its policy a key in
  `.pi/settings.json` (a `eyg.personas` map), a file under `personas/<name>/policy.eyg`, or
  a grant the operator makes when the persona is invoked? The spawner path
  (`EYG_SUBAGENT_POLICY`) covers one-off children; a stable persona needs a stable name.
  (`personas/`, `.pi/settings.json`.)
- **Auditability: which layer decided.** Codex's `--trace` annotates each effective rule
  with its source file and line. This tree's `action: config` already prints the policy and
  the slot that chose it (`pi.config-action`), and `action: effects` names the field that
  answered. A cascade multiplies the slots; the trace has to say which layer's rule won, per
  effect, not just which module loaded. (`extensions/eyg-codemode.ts`, `action: config`/`effects`.)
- **Fail-closed on an unmergeable layer.** Codex refuses to start when a rule the sandbox
  cannot enforce is named. The analogue here: a cascade that names a policy the guard cannot
  apply (a missing field, a type mismatch) should refuse the call rather than run with the
  lower layer alone. The existing "if none exists, the tool refuses to run anything rather
  than run unchecked" rule is the precedent. (`lib/render-helpers.mjs` `resolvePolicy`.)

## Task set for the milestone

Ordered; each task names the file it moves and the evidence that it is done. Tasks 1-3 are
the investigation's own work (decide, then record); tasks 4-6 are the implementation the
decisions unlock.

1. **Decide the composition model: replace or merge.** Write the decision as a record in
   `docs/world/decisions/` (named for the topic, following ADR-006's shape). If merge, the
   decision names the rule for "two records, one effect" and whether it is a language act or
   a tool act. Done when the record exists and `world_verify.mjs --all` passes over it.
2. **Decide the precedence rule: deny-wins vs. last-wins, and which axes compose.** Extend
   the six-slot table in `guides/how-to-write-a-policy.md` to name the location and identity
   axes and the rule for when two layers disagree. Done when the table states the rule and
   `doc-checks.mjs --all` passes.
3. **Decide where a persona's policy is named.** Choose among the `eyg.personas` settings
   key, `personas/<name>/policy.eyg`, and an invocation grant; write the choice into the
   decision record from task 1. Done when the choice is named and the file it lives in is
   identified.
4. **Implement the tool-side merge (if task 1 chose tool act).** Add the record composition
   to `lib/render-helpers.mjs` so the entry it writes carries one effective record, and
   extend `action: config`/`effects` to print which layer's rule won per effect. Done when
   `node --test 'test/*.mjs'` passes with a new test over the merge, and `action: effects`
   names the winning layer.
5. **Implement the persona seam (if task 3 chose a stable name).** Resolve a named persona's
   policy in the six-slot order (a new slot between the spawner and the project key, or a
   reader for `personas/<name>/policy.eyg`). Done when a session started as a named persona
   runs under that persona's policy, proven by `action: config` naming the slot.
6. **Record the cascade in the world model.** Add a claim (`docs/world/entities/`) that the
   cascade composes the way the decision says, with a verify command that runs `action:
   config` under a two-layer setup and checks the effective record. Done when the claim's
   verify exits 0.

The first three tasks are the milestone's deliverable for this note: the decisions, written
down. The last three are what they unlock, and they are not started until the decisions are
made, because each one moves a different file depending on the answer.
