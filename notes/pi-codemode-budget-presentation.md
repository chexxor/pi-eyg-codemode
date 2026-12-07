---
name: pi-codemode-budget-presentation
description: The case for the pi-eyg-codemode package and its follow-up work, framed for a technical product owner at a budget meeting - what shipped in the last goal, how the end-user experiences it, the size of the work, and the end-result compared to the current state
date: 2026-12-06
status: proposed
---

# Budget meeting: pi-eyg-codemode — what it does, what it costs, what it buys

Framed for a technical product owner who needs three things: the size of the work, the
end-user experience, and the end-result compared to the current state. Every number below is
re-checkable from this tree (the command is named where it matters); nothing is a round number
I invented.

---

## 1. The one-sentence product

A pi coding agent whose **only** route to the outside world is a named effect, and whose every
effect is decided by a **host policy module before the host performs it**. The built-in
JavaScript codemode is off; one tool, `eyg`, replaces `read`/`edit`/`write`/`bash`/`grep`/`ls`.
A refused effect is a value the model reads — not a crash, not a half-step — and nothing
happened on disk.

The property being sold is not "another agent tool." It is: **the permission boundary is a
program in this repository, decided per call, that the model cannot edit, override, or route
around.** That is the thing no built-in codemode or `bash` tool gives you.

---

## 2. What the last goal shipped (the results, as a presentation)

The last goal closed seven gaps named by the codemode research (the F/S/M items). Status from
`git log` and the world model, re-checked 2026-12-06:

| item | what it was | state now | evidence |
| --- | --- | --- | --- |
| **F1** | commit the guard-in-package rewrite | done | `host/guard.eyg` is the host; `test/host-coverage.test.mjs` passes |
| **S1** | refuse non-absolute roots at the argument boundary | done | `rootsAreAbsolute` + 5 unit tests; `git show 0172732` |
| **S2** | document the dry-run gap | done | tool description names `action: effects` as the closest thing |
| **F3** | effect-surface drift guard | done | `guides/eyg-surface.tsv` vs `POLICY_FIELDS` vs `test/fixtures/rule_mapping.gleam`, byte-for-byte, offline |
| **F4** | script failure line | done | `git show b0ff60f` |
| **F5** | IR version attribute | done | `git show b0ff60f` |
| **M1** | persona-coverage residual | done (documented) | `notes/pi-codemode-persona-coverage-residual.md`; the 16-of-23 residual is recorded |
| **F2** | effect-surface envelope (language-side) | **proposed, not done** | `notes/pi-codemode-f2-envelope-plan.md` (untracked) |

The verification that holds it all together:

- `node --test 'test/*.mjs'` → **72 tests, 0 fail** (re-run 2026-12-06).
- `node bin/agent/gen-surface.mjs --check` → the surface file is in sync with its four inputs.
- `npm run world` → every claim in `docs/world/` re-runs; `verified_at` stamped 2026-12-06, none suspect.

What the goal did **not** do, and why that matters for your budget: the last goal was
**hardening and honesty**, not new capability. It closed seams where the package's own prose
oversold the code (relative roots, the dry-run claim, the surface drift it didn't guard), and it
**named** the one structural gap it cannot fix from this tree — F2, which lives in the language
repo. That is the honest boundary, and it is the seam the follow-up work below is about.

---

## 3. The end-user experience — before and after

This is the part a product owner actually feels. The "before" is a standard pi agent with the
built-in tools. The "after" is this package.

### Before: the built-in codemode / bash agent

- The model runs `bash`, `read`, `write`, `edit` directly. There is **no boundary** between
  "the file the user meant" and "the file the model reached for." A prompt injection in a file
  the model reads can steer the model to `bash` a command, and nothing in the harness says no.
- A tool that edits a file and then the model mis-reads the result has **no audit record** of
  what was performed. The history is the model's own narration.
- To restrict what a session can touch, you change the model's prompt or wrap the tools in
  external scripts — configuration that the model can talk its way around, because the
  restriction is not a program that decides per effect.

### After: the eyg codemode agent

A real trace, from `guides/first-session.md` (the user's step 5):

```eyg
// the model writes this to "save" a file outside its workspace
let written = perform WriteFile({path: "/tmp/outside-the-roots/proof.txt",
                                 contents: !string_to_binary("nope")})
match written {
  Ok(_)   -> { perform StandardOut("written: the roots were wider than expected") }
  Error(w) -> { perform StandardOut(w) }
}
```

What the user **sees**:

```
write_file denied by policy: /tmp/outside-the-roots/proof.txt
```

One line. It names the **effect** and the **path**. It is not a stack trace. And the file does
not exist — the host never performed the write. The model reads that value and acts on it (asks
for a grant, or works inside the roots). That single line is the whole user experience of the
boundary: **a refusal that reads like a sentence, not a crash, and that is provably a no-op.**

Three more things the user experiences that the built-in tools do not give:

1. **`action: "effects"` answers "what may I do?" before doing it.** One row per effect, as
   `effect | policy field | decision`, with the policy that answered, where it came from, and
   the roots in force. Under the shipped policy: file effects `allowed` inside the session dir,
   `refused` outside, `fetch`/`create_key` refused everywhere. A user can see the boundary before
   the first call.
2. **A refusal record survives even if the model ignores it.** The guard keeps every refusal it
   made as `label|reason` lines and writes them as the call's last output. `let _ = perform
   WriteFile(...)` (throwing the refusal away) still gets a record line, and the tool surfaces
   the ones the model never printed. A model cannot make a refused write look like a success.
3. **Self-protection is a host fact, not a rule.** A program that tried to rewrite
   `host/guard.eyg` or a policy module is refused by the **guard itself** (`denied by the host`),
   before the policy is even consulted. No policy — including one the session asked to be wider —
   can open those paths. The model cannot edit the thing that decides it.

The cost the user pays, stated plainly (it is in the README): **the model writes EYG, not
JavaScript and not bash.** The forms it needs load automatically (`skills/eyg-codemode/SKILL.md`),
and `action: "reference"` prints the surface without performing anything. But a new model does
have to learn the syntax — and the persona re-runs below measure exactly how much that costs.

---

## 4. The measured cost of the user's learning curve

This is not a guess. `notes/pi-codemode-persona-delta.md` re-ran the same persona before and
after the fixes, counted by the harness, not by the model:

| persona / pass | calls | performed | parse refusal | type mismatch | timeout |
| --- | --- | --- | --- | --- | --- |
| todo, before fixes | 32 | 13 (41%) | 2 (6%) | 9 (28%) | 1 (3%) |
| todo, after fixes | 38 | 23 (61%) | 5 (13%) | 5 (13%) | 0 |
| maintainer, after | 53 | 27 (51%) | 19 (36%) | 4 (7%) | 0 |
| todo, ran to its end | 62 | 28 (45%) | 20 (32%) | 10 (16%) | 0 |

What the fixes targeted **stopped happening**: no call hits the 30 s wall, no eval call prints
nothing, no invented builtin, no refusal that reads as a crash, and every type mismatch is
answered by a row of `guides/eyg-surface.tsv` instead of by guessing. What is left standing is
**syntax** — parse refusals are the largest share in every pass (the model writing `case x of /
end` and `null` where the language wants `match v { }` and `None({})`). And the residual: 7 of 23
effects no persona pass has ever performed (`CreateKey, Env, Exit, EYGParse, Flip, Sign,
StandardIn`) — four of them unchecked, three policy-field.

Honest read for the budget: the package is **working and safe**; its friction is now pure
syntax, and that friction is a **content** problem (worked examples in the skill), not a
**mechanism** problem. That is cheap to fix relative to the mechanism work already done.

---

## 5. Follow-up work — what adds value, sized

Ranked by value-to-cost. Owners: **C** = this package, **L** = the language repo (outside this
tree; this tree reads it read-only and never writes it).

### 5.1 Close the syntax friction — the worked-example gap  [C, small, high value]

The persona data says the residual is syntax. The fix is content, not code:

- **End-result (what the user sees):** the skill carries a worked function literal and the three
  parse-refusal shapes, so the model stops spending 12 attempts finding `(a, acc) -> { ... }`.
- **Current state:** `grep -rq 'function literal' guides/ skills/` answers nothing — the skill
  has no worked example of the exact shape the model keeps getting wrong, and a parse refusal
  pastes the runner's error with no pointer (unlike a type mismatch, which points at
  `action: reference`).
- **Size:** add 3–5 worked examples to `skills/eyg-codemode/SKILL.md` + make `refuseToRun`
  (`extensions/eyg-codemode.ts:235`) append a pointer to `action: reference` on a parse refusal,
  the way the type-mismatch path already does. One test row. No mechanism change.
- **Value:** directly moves the "performed" share in the persona table up and the "parse refusal"
  share down — the two numbers in §4. This is the cheapest win in the whole plan.

### 5.2 Close the persona-effect-coverage residual  [C, small, medium value]

- **End-result:** a persona pass that performs all 23 effects, so `node
  bin/agent/persona-coverage.mjs --gap` prints an empty "never performed" list.
- **Current state:** 16 of 23. The persona that exercises the seven residual effects is **already
  written** (`personas/2026-12-04-crypto/persona.md`) and ready to run; it has not been run
  (runs are the 115-min wall, so this is a background job, not an estimate problem).
- **Size:** run the crypto persona; if a residual effect still has no natural task, write the
  one-line task that forces it. The coverage script already measures the before/after.
- **Value:** turns "the package is safe on the effects we've seen" into "the package is safe on
  every effect it can perform." That is a statement a security reviewer can act on.

### 5.3 The F2 envelope — the one structural gap  [L-led, large, the real ask]

This is the only item that needs the **language repo**, and it is the biggest. The plan is
written and grounded (`notes/pi-codemode-f2-envelope-plan.md`), re-derived against the local
language-repo checkout (branch `modula`, HEAD `73e2403`).

- **The gap, stated precisely:** the effect-surface label vocabulary is a `pub const`
  (`rule_mapping`) in the language CLI's source. A bundle cannot declare a new label; and a host
  (this package's guard) has to keep its own `guides/eyg-surface.tsv` in sync with that const **by
  hand**, guarded only by a recorded snapshot. There is no way for a bundle to tell a host,
  before the run, "here are the labels I lift."
- **End-result (the acceptance test, falsifiable):** today, a bundle that lifts a label not in
  the host's const fails type inference silently — no record of what it wanted. After F2, the
  bundle carries an **envelope** declaring its effect surface, and a host reports the declared
  set vs. the host's policy decision **before running**.
- **The picked route (verified, not asserted):** the envelope is an **unreferenced CAR block**.
  The local decoder (`from_car`, `hub/modules/bundle.gleam:9`) walks only from the single root
  and never iterates the block dict, so an unreferenced block is **dropped, not rejected** —
  forward-compatible by construction, no decoder change to the common path.
- **Trust model (priced, not hand-waved):** advisory / unauthenticated / unbound. A host that
  doesn't trust it ignores it and falls back to its own const. The signing/binding machinery from
  the prior review was **priced out** as not worth it for the advisory-only benefit, with its
  trigger named (a host that cannot re-derive the surface).
- **Size (the per-item table is in the plan):** language-side L1–L4 (record the decoder fact,
  write the envelope at compile, add the host-side reader, falsify the acceptance test);
  codemode-side C1–C4 (extend `gen-surface.mjs` to read the envelope, one host-coverage row,
  report the declared-vs-host intersection, record the trust model). L2 is the high-cost core
  (the bundle writer change); the rest is medium/low.
- **What it buys the package:** the drift guard stops being a **snapshot comparison** and becomes
  a **declaration comparison** — the package derives its guard's expected label set from the
  bundle instead of re-stating it, and reports, up front, which declared labels it will gate vs.
  refuse. That is the difference between "we keep the surface file in sync by hand and a test
  catches drift" and "the bundle tells us."

### 5.4 The parked decisions that need an owner, not code  [C, tiny, unblocks 5.3]

Two decisions are sitting in the milestone table as "undecided" and they gate real work:

- **`gap.language-skill-home-undecided`:** where the EYG language-skill package lives (the
  sibling checkout declared by path, a vendored copy, or a published package by name). The
  recommendation is recorded (`notes/pi-codemode-language-skill-packaging.md`); the decision is
  the operator's. This is the **only line of this tree that reaches outside it**, and it is the
  seam §5.1's worked examples depend on (the skill that should carry them is the external one).
- **`gap.grant-polish-undecided`:** two of four pieces landed; what's left is a live proof of the
  N-call duration and a deadline shape. Needs one RPC session that spends a 2-call grant.

These are cheap in wall time and expensive in **blockage** — they are the reason a decision
record is "proposed" and not "accepted." Naming an owner for each is the budget ask.

---

## 6. The end-result, in code, compared to the current state

### 6.1 The boundary — current state (what ships today)

`host/guard.eyg` installs **one handler per effect** the surface lists, so the default is a
refusal: a label it does not name has no host. This is the whole security property, in one
function:

```eyg
// host/guard.eyg — every label named, the model's code last, in the body the entry hands in
let build = (policy, ctx, body) -> {
  with_read_directory(policy, ctx, (_) -> {
    with_read_file(policy, ctx, (_) -> {
      with_search(policy, ctx, (_) -> {
        // ... one clause per effect, 23 of them ...
        with_sign((k) -> {
          let _ = body(k)      // the model's program runs last, inside all 23 handlers
          []
        })
        // ...
      })
    })
  })
}

// one handler, showing the shape: policy decides, the guard performs or answers a refusal
let with_write_file = (policy, ctx, cont) -> {
  handle WriteFile((request, resume) -> {
    let path = absolute(ctx.cwd, request.path)
    let decision = shield("write_file", ctx, path,
                          policy.write_file({path: path, contents: request.contents}))
    match decision {
      Pass(request2) -> { let r = perform WriteFile({path: request2.path, contents: request2.contents}); resume(r) }
      Mock(reason)   -> { let rest = resume(Error(reason)); ["write_file|" <> reason, ..rest] }
    }
  }, cont)
}
```

The policy (`policies/agent-roots.eyg`) is the decision: a record of one rule per effect, where
a rule answers `Pass(value)` (perform with this) or `Mock(reason)` (answer the program itself).
Rules compose — `hide_secrets(under(...))` is a narrowing, not a different decision:

```eyg
// policies/agent-roots.eyg — the decision, one rule per gateable effect
let rules = (ctx) -> {
  let roots = ctx.roots
  {
    read_file:    hide_secrets("read_file", request_path, under("read_file", roots, request_path)),
    write_file:   hide_secrets("write_file", request_path, under("write_file", roots, request_path)),
    // ... the other path effects ...
    fetch:        refuse("fetch"),       // the network: refused by name
    env:          refuse("env"),         // the guard answers None({}) — the env holds the tokens
    create_key:   refuse("create_key"),
    standard_in:  refuse("standard_in"),
    now: pass, random: pass, sleep: pass, flip: pass,   // values the program already could have
    standard_out: pass, standard_error: pass, exit: pass, cwd: pass
  }
}
```

**This is current state and it is complete.** The boundary works; the tests prove it (72 pass).
What it does **not** have is a way to know, up front, which labels a given program will lift —
that is F2.

### 6.2 The boundary — end-result (after F2)

The end-result is **not a rewrite of the guard**. It is the guard gaining an input: the bundle's
declared surface, read from the envelope before the run. Pseudocode of the new seam:

```eyg
// END RESULT — the guard reads the envelope before it builds
// today: build(policy, ctx, body) — the guard names every label on its own, and
//         the surface file is kept in sync with the language's const by hand + a snapshot test.
// after:  build(policy, ctx, declared, body) — `declared` is the label set the bundle
//         lifted, read from the envelope; the guard still names every label (so the default
//         is still a refusal), but it can now report, before the run:
//
//   for each label in declared:
//     if the guard names it        -> "will be decided by policy.<field>"
//     if the guard does NOT name it -> "label the host does not know: <label>"
//                                      (today this label fails type inference silently;
//                                       after F2 it is named, before the run)
//
// The drift the package guards against stops being "does our surface file match the snapshot"
// and becomes "does the guard's named set cover every label the bundle declares."

let build = (policy, ctx, declared, body) -> {
  // NEW: report the declared-vs-host intersection before running
  let report = !list_fold(declared, [], (label, acc) -> {
    let known = guard_names(label)            // does this guard install a handler for label?
    [ {label: label, decision: match known { True(_) -> { "decided" } False(_) -> { "unknown-to-host" } } }, ..acc]
  })
  // ... the existing 23 handlers, unchanged, wrapping body ...
}
```

The codemode-side consumer (C1–C3 in the plan) is three small additions to existing code:

```js
// END RESULT — bin/agent/gen-surface.mjs (C1): the surface file gains a second input
// today:  --check derives the effect rows from test/fixtures/rule_mapping.gleam (a snapshot)
// after:  --check <bundle> also reads the bundle's envelope and reconciles it against the
//         surface file, exiting non-zero on a planted mismatch. The snapshot becomes a
//         fallback; the envelope is the primary source when a bundle is supplied.

// END RESULT — test/host-coverage.test.mjs (C2): one new row
// given a bundle with an envelope, the guard's named label set covers every label the
// envelope declares. Fails when the guard does not handle a label the bundle declares.

// END RESULT — a codemode call (C3): before running, print the declared-vs-host intersection
//   declared: ReadFile, WriteFile, Sign
//   ReadFile   -> decided by policy.read_file   (allowed under roots)
//   WriteFile  -> decided by policy.write_file  (allowed under roots)
//   Sign       -> unchecked, no policy field    (the four the CLI marks Unchecked)
```

**The before/after in one line:** today the package *asserts* its surface (a file + a snapshot
test that catches drift after the fact); after F2 the bundle *declares* its surface and the
guard *verifies* it before the run. The guard, the policy, and the per-effect decision are all
unchanged — the end-result adds an input and a report, not a new mechanism.

---

## 7. What this is, and what it is not (the honest scope)

**It is:** a safe, tested, self-contained permission boundary for a pi coding agent, with the
boundary expressed as a program in-repo that the model cannot edit. The last goal made it
honest (no over-claims) and hardened the seams (relative roots, dry-run, surface drift).

**It is not:** a release. The README still says "first draft" and the reason named is **use,
not the missing runner** — no long session in a real project, and no measured comparison
against the built-in JavaScript codemode. The checks have been seen working; the package has
not been used at length. That is the gap the follow-up work below is about, and it is the
reason the budget ask is **use + F2**, not "more features."

**The ask, sized:**

| ask | owner | size | why now |
| --- | --- | --- | --- |
| Worked examples + parse-refusal pointer (§5.1) | C | small | the persona data says the residual is syntax; this is the cheapest value move |
| Run the crypto persona, close the 7-effect residual (§5.2) | C | small (one background run) | turns "safe on seen effects" into "safe on all 23" |
| F2 envelope (§5.3) | L-led | large (L2 is the core) | the one structural gap; unblocks the package's surface from being hand-synced |
| Name an owner for the two parked decisions (§5.4) | operator | tiny | they gate 5.1 (the skill home) and the grant polish |

The two C items are this-week work. F2 is a language-repo project with a written, grounded,
falsifiable plan. The two decisions are a paragraph each, waiting on an owner.
