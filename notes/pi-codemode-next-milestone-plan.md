---
name: pi-codemode-next-milestone-plan
description: Why the next milestone plans language-first, which codemode gaps the surface-envelope proposal answers, and what the plan defers with its trigger
date: 2026-12-04
---

The next milestone has two kinds of rows, and they are not worked in the same order.

Some rows are work **this package** can do now: the dangling F1 commit, the arbitrary-path
denial (S1), the dry-run (S2), the effect-surface drift guard (F3), the script failure line
(F4), and the persona-effect coverage (M1). These are local; a session can finish them without
touching the language.

The other rows are work **this package asks the language for**: `gap.policy-record-extension`
(extend the policy record instead of copying it), `gap.one-host-check-not-transitive` (a parse
that names the handler labels of imported modules), and `gap.symlinks-escape-the-roots` (a
`stat`-like effect or `realpath`). All three are "ask the language for an effect/parse that does
not exist yet." The surface-envelope proposal added to the language repository
(`docs/world/proposed/surface-envelope.md`, 2026-12-05) is the first of those asks, written as a
real proposal with a verify command, because the codemode research found that the effect surface
is a property of the runner, not the program, and that extending it means touching the CLI. The
envelope declaration makes the surface self-describing without inverting the direction of
control: the program requests, the host grants.

Why language-first, then local:

- The surface-envelope proposal is **already committed** in the language repository, so the
  language side is one review ahead of the codemode side. The codemode fixes (F1, S1, S2, F3, F4)
  do not depend on the proposal landing; they depend only on this tree. So the plan does the
  codemode fixes while the proposal is reviewed, and the codemode work that *does* need the
  envelope declaration (reading the surface from the CAR header) waits for the proposal to land.
- The "ask the language" gaps are **parked with a trigger**, not dropped: the trigger for each is
  the language shipping the capability, and the trigger is named on the gap record. The plan does
  not re-litigate them; it sequences the codemode-local work so it does not block on them.

What the plan deliberately does not do:

- It does not decide `gap.language-skill-home-undecided` (the operator's call; the measurement
  and recommendation are already in `notes/pi-codemode-language-skill-packaging.md`).
- It does not run a Windows session (`gap.windows-is-undocumented` needs a Windows host, not this
  one).
- It does not push either repository. Local commits only.

The plan itself is `PLAN.md` in this tree. The gaps it covers, with owner/trigger/cost/done, are
in that file; this note carries only the ordering decision and the reason, which the code and the
runbook do not show.
