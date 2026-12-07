---
name: pi-codemode-dependent-policies-research
description: Initial research on dependent policies - a different policy set per action location (workspace vs home vs another project vs a subdirectory) plus dependency rules (Action1 allowed if Action2 allowed, Action1 denied if the expression has a special property, a password override) - grounded against this tree's mechanism, with the prior art and an ordered task set
date: 2026-12-07
---

# Dependent policies: research and task set

The question the operator asked, in two halves:

1. **Per-location policy sets.** A different policy set applies to actions in the workspace
   than to actions in the home directory, a different project on the host, or a subdirectory
   of the workspace.
2. **Dependency rules.** Action1 is allowed if Action2 is allowed; Action1 is denied if the
   EYG expression to run has something special about it that allows it; and a password (or
   equivalent) for overriding the policy.

This note is an investigation, not a feature. It grounds both halves in what the tree already
does, records the prior art, lists the open questions, and ends with an ordered task set.

## Where this tree already decides by location and by value

**By location.** The policy a path effect sees is already a function of the path.
`policies/agent-roots.eyg` composes each path rule as `hide_secrets(effect, path_of,
under(effect, roots, path_of))`: the `under` rule checks the absolute path against `ctx.roots`,
and the `hide_secrets` wrapper refuses a path that passes through a hidden directory or ends
in `.env.eyg` *before* the roots are consulted. The guard has already turned a relative path
absolute and resolved it before a rule sees it (`guides/how-to-write-a-policy.md`: "paths
arrive absolute, with no `.` or `..` segment"). So a rule already reads *where* the effect is
pointing - the per-location half is not a new axis, it is a wider use of the value a rule
already receives. What is missing is not "can a rule see the location" but "can *different
rules* apply to different locations within one call," which is a decision over the record,
not inside one rule.

**By value.** A rule is a function of the effect's value (`guides/how-to-write-a-policy.md`:
"three shapes cover the whole record," and a rule "may read the value before it decides").
The `Fetch` value is a record with `method`, `scheme`, `host`, `port`, `path`, `query`,
`headers` and `body`, and the host-check example reads `request.host`. So "Action1 is denied
if the expression has something special about it" is expressible *inside one rule* today: a
rule that reads the value and denies on a property of it. What is *not* expressible is a rule
that reads *another effect's* decision - "Action1 allowed if Action2 allowed" - because the
record names one independent rule per effect, and the guard applies each around its own
effect with no channel between them. That is the dependency half, and it is the one the tree
cannot do today.

**The override seam already exists, in a different form.** A grant is the operator answering
a refusal (`guides/how-to-write-a-policy.md`: "a grant is the operator answering a refusal,
so the widening is a human act"). The tool has no parameter through which a program could
choose a wider module, and the grant's record is a session entry the branch replays
(`docs/world/entities/pi.session-grants.md`, `notes/pi-codemode-session-grants.md`). This is
already a password-shaped override - a human act that widens a policy for a bounded duration -
except the "password" is the operator's presence at the terminal, not a secret a program could
hold. The dependency question inherits this: an override must stay a human act, or the guard
stops being the one host.

## Prior art: other systems

Found via Kagi search on 2026-12-07.

**OPA / Rego - conditional rules and fail-closed defaults.**
`https://openpolicyagent.org/docs/policy-language`, `https://www.openpolicyagent.org/docs/policy-reference/keywords/if`,
`https://docs.enforceauth.com/opa/rego-patterns`, `https://docs.styra.com/apps/models/howto/abac`.

- A rule is `name if { conditions }` - the condition is the body, and the decision is a pure
  function of the input (subject, action, resource, environment). This is the dependency
  half expressed as logic: `allow if { is_destructive(action); is_on_call(subject);
  is_production(resource); is_weekend(time) }` is "Action1 allowed iff a set of conditions
  hold," which is the operator's "Action1 allowed if Action2 allowed" generalized to
  attributes rather than to other effects.
- `default allow := false` is the fail-closed default: an action with no matching allow rule
  is denied. Deny-overrides aggregation: `decision := "deny" if { deny } else := "allow" if
  { allow } else := "deny"` - a hard deny evaluated after the allows, and the PEP checks
  `decision == "allow"`. This is the precedence rule the dependency half needs.
- The `with` keyword overrides input and data for a rule - a scoped override, the closest
  Rego has to "Action1 denied if the expression has something special."

**sudo / JIT elevation - the password override, scoped and expiring.**
`https://linuxsecurity.com/news/server-security/privilege-elevation-and-delegation-management`,
`https://linuxidentity.com/pillars/jit-sudo-without-cyberark/`, `https://jitsudo.dev/docs/cli/request/`.

- sudo supports `NOTBEFORE` and `NOTAFTER` on a rule - a time bound on an exception, the
  direct analogue of a grant's duration (`gap.grant-polish-undecided` is still measuring the
  N-call duration and any time bound).
- The JIT model inverts durability: the default state is *no* privilege, and a need issues a
  short-lived signed token that names the user, the host or host class, the command pattern
  and an expiry. Three properties: **scoped** (a token grants `systemctl restart api*` on the
  "web" host class for 30 minutes, not blanket root), **audited** (each issuance and each
  invocation writes a tamper-evident row), **expires** (the break-glass case is "wait until
  4 pm," not "remove the engineer from sudoers").
- jitsudo gates the request on OPA eligibility policies and carries a `--break-glass` flag
  that bypasses the workflow with immediate alerting - an override that is itself audited
  and exceptional.

This is the password half: an override is a scoped, audited, expiring grant issued by a human
act, not a secret a program holds. The tree's existing grant is already this shape; the
dependency question is whether a *rule* can be the thing that issues or checks the override,
or whether the override stays outside the record, as the grant is today.

## The dependency rules, named against the mechanism

The operator named three dependency rules. Each maps to a different seam, and the task set
keeps them separate.

1. **"Action1 allowed if Action2 allowed."** A rule reading another effect's decision. The
   record names one independent rule per effect and the guard applies each around its own
   effect, so there is no channel between rules today. To express this, either the guard
   gains a way for one rule to see another's answer (a language act - the guard is EYG source
   in `host/guard.eyg`, and the ask is against the language), or the dependency is pulled out
   of the record and into a composition step that decides effects in an order and passes
   prior decisions forward (a tool act in `lib/render-helpers.mjs`, but it changes what the
   entry the tool writes looks like, which `test/host-coverage.test.mjs` pins). OPA answers
   this with `if` conditions over shared input rather than effect-to-effect channels, which
   is the cheaper shape: decide a *set* of conditions once, and let each rule read the same
   decided facts.
2. **"Action1 denied if the expression has something special about it."** A rule reading the
   value. Expressible inside one rule today - the host-check example reads `request.host`,
   and a path rule reads the path. The dependency is on the *value*, not on another effect,
   so it needs no new seam; it needs a *named* property to test. The question is what counts
   as "special": a path segment (the `hide_secrets` wrapper already does this for hidden
   names), a host (the `Fetch` example), or a property of the EYG source itself - which the
   tool would have to parse out of the program before the rule sees it, and the guard already
   refuses a program whose parse names a `handle` clause (`gap.one-host-check-not-transitive`),
   so a source-property test is a parse the guard would run, not a value a rule reads.
3. **"A password for overriding the policy."** A scoped, audited, expiring grant issued by a
   human act. The tree's existing grant is already this shape (`pi.session-grants`,
   `notes/pi-codemode-session-grants.md`). The dependency question is whether the password is
   *in* the policy (a rule that checks a secret) or *outside* it (a grant that widens the
   policy the rule reads). The prior art and the tree's own threat model say outside: a
   secret in the policy module is authored on the host and read by the rule at module load,
   which is how the tree already keeps tokens out of the program (`guides/how-to-write-a-policy.md`:
   "a token belongs in the policy module rather than in the program, because the module is
   authored on the host"). But a password *override* is different from a token - it widens
   the policy, and widening is a human act, so the override stays a grant, and the "password"
   is the operator authenticating the grant, not a value a rule matches.

## Open questions

Each names the file it would move.

- **Effect-to-effect channels, or shared decided facts.** Rule 1 needs either a channel
  between rules (language act, `host/guard.eyg`) or a composition step that decides effects
  in an order (tool act, `lib/render-helpers.mjs` + the entry shape). OPA's shape - decide
  facts once, every rule reads them - is the third option and the cheapest. Which one the
  milestone takes. (`host/guard.eyg`, `lib/render-helpers.mjs`, `test/host-coverage.test.mjs`.)
- **What a "special property" of the expression is, and who tests it.** Rule 2 is expressible
  on a value today; on a property of the source it is a parse the guard runs. The guard
  already refuses a program that names a `handle` clause, so a source-property test extends
  that parse rather than adding a new one. Decide the set of testable properties and where
  the test lives. (`host/guard.eyg`, `gap.one-host-check-not-transitive`.)
- **The override stays a grant, or becomes a rule.** Rule 3: a password that widens is a
  human act, so it stays outside the record, as the grant is today. But if a rule is to
  *check* an override (a special property that allows), the check is in the record and the
  issuance is outside it - split the two, or keep both outside. Decide the split.
  (`pi.session-grants`, `notes/pi-codemode-session-grants.md`, `guides/how-to-write-a-policy.md`.)
- **Per-location: one record with location-keyed rules, or a record chosen by location.**
  The per-location half can be answered two ways: one record whose rules read `cwd` and the
  path and decide by location (the `under` rule already reads the path; widening it to pick
  among rule-sets by location), or a different record chosen for each location (the
  six-slot order extended to key on location). The first keeps one record and `test/host-coverage.test.mjs`
  passing; the second multiplies the records and the coverage check has to name the set.
  Decide which. (`policies/agent-roots.eyg`, `test/host-coverage.test.mjs`.)
- **Fail-closed on an undecidable dependency.** A dependency that cannot be decided (Action2
  never asked, so "Action1 allowed if Action2 allowed" has no antecedent) should deny, not
  allow. OPA's `default allow := false` is the precedent; the tree's "if none exists, the
  tool refuses to run anything rather than run unchecked" is the same rule. State it for the
  dependency case. (`lib/render-helpers.mjs` `resolvePolicy`.)

## Task set for the milestone

Ordered; each task names the file it moves and the evidence it is done. Tasks 1-3 are
decisions; tasks 4-6 are what they unlock.

1. **Decide the dependency model: effect-to-effect channels, shared decided facts, or a
   composition order.** Write the decision in `docs/world/decisions/` (named for the topic,
   ADR-006's shape). If shared decided facts (the OPA shape), name the facts and where they
   are decided. Done when the record exists and `world_verify.mjs --all` passes over it.
2. **Decide the per-location shape: location-keyed rules in one record, or a record chosen
   by location.** Extend `policies/agent-roots.eyg`'s comment (the decision block at the top)
   to name the shape, and state it in the decision record from task 1. Done when the shape is
   named and `eyg check policies/agent-roots.eyg` still exits 0.
3. **Decide the override split: a rule checks the override, a grant issues it, or both
   stay outside the record.** Write the split into the decision record, naming the password
   as the operator authenticating the grant (not a value a rule matches) unless the decision
   says otherwise. Done when the split is named and `guides/how-to-write-a-policy.md`'s grant
   paragraph points at it.
4. **Implement the shared-facts seam (if task 1 chose it).** Add the decided facts to the
   entry the tool writes and let a rule read them, without changing the record's one-rule-per-
   effect shape. Done when `node --test 'test/*.mjs'` passes with a new test proving a rule
   reads a decided fact, and `test/host-coverage.test.mjs` still passes.
5. **Implement the source-property test (if task 3 put a check in the record).** Extend the
   guard's parse (the one that refuses a `handle` clause) to test the named properties, and
   refuse on the property the way the `hide_secrets` wrapper refuses on a hidden name. Done
   when `eyg check` on a fixture with the special property answers the refusal, and
   `gap.one-host-check-not-transitive`'s fixture still measures the limit.
6. **Record the dependency rules in the world model.** Add a claim (`docs/world/entities/`)
   that the dependency rules decide the way the decision says, with a verify command that
   runs a guarded program exercising one dependency and checks the answer. Done when the
   claim's verify exits 0.

The first three tasks are the milestone's deliverable for this note: the decisions, written
down. The last three are what they unlock, and they are not started until the decisions are
made, because each moves a different file depending on the answer.
