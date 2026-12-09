---
id: gap.language-skill-home-undecided
type: entity
owner: delegate
status: superseded
verified_at: 2026-12-09
verify: "grep -q '^superseded_by: ADR-008-language-skill-home' docs/world/entities/gap.language-skill-home-undecided.md && test -f docs/world/decisions/ADR-008-language-skill-home.md && grep -q 'eyg[-_]lang-skill' .pi/settings.json"
confidence: high
sources: [.pi/settings.json, notes/pi-codemode-language-skill-packaging.md, docs/world/entities/usability.without-language-skill.md, docs/world/runbooks/runbook.next-milestone.md]
supersedes: null
superseded_by: ADR-008-language-skill-home
---

# Gap: the language-skill package's home is decided, and the declaration stays this tree's one outside line

Closed 2026-12-09 by `docs/world/decisions/ADR-008-language-skill-home.md`: the full language
skill stays a separate package declared by path, and this package ships the hot-path subset
(`skills/eyg-basics/SKILL.md`, 3,770 bytes against the 27,457-byte baseline). The record below is
the question as it stood when it was open; its triggers are the ADR's trigger to revisit.

`.pi/settings.json` declares the EYG language-skill pi package by path, one directory above
this one (`@measured 2026-12-01` by `grep -q 'eyg[-_]lang-skill' .pi/settings.json`, and `pi list`
printing the resolved directory under the declaration). The package was renamed on 2026-11-28
and the declaration kept pointing at the old name until this session re-pointed it; the rename
is the row `docs/world/traps.md` carries. It is the
only declaration in the tree that reaches outside it: the extension resolves its policy, roots
and libraries from `import.meta.url` (`pi.codemode-tool`), and the world-model tool is vendored
*inside* the package (`world-model.package`). Three shapes are possible and none is chosen:

- **as it stands** - a sibling checkout, declared by relative path. It works only where that
  checkout sits where the settings file expects, and a scratch project two directories deep
  writes `../../..` and loads nothing (`docs/world/traps.md`).
- **vendored** - a copy inside this package, the way `pi-simple-world-model/` sits here. No
  dangling declaration, at the cost of a second copy of prose the language owns.
- **published** - declared by name, the way `npm:@woksin/pi-context-budget` is declared in the
  same file. The normal shape of a dependency, but someone must own a release first.

The measured recommendation is on record and unexecuted: keep it outside, do not vendor it. Its
reason - that the declaration loaded no skill at all - is gone: the front-matter fix landed
upstream and a session started here on 2026-12-01 lists five skills, `eyg-expressions` among them
(`@measured 2026-12-01 by `pi --print --mode json --no-session --no-context-files
--model strata/does-not-exist "x"``, whose system prompt carries the skill names). What the
loaded skill buys over this package's `guides/` mirrors is still unmeasured
(`usability.without-language-skill`, `@measured 2026-11-20`). The decision is
the operator's - it is a publishing decision, and publishing is out of scope for a session here
(`AGENTS.md`, hard rules). Options, costs and the reasoning are
`notes/pi-codemode-language-skill-packaging.md`.

## What to do about it

One step for the next goal, no code: read the note, re-run the A/B if the upstream front-matter
fix has landed and the loaded skill now beats this package's `guides/` mirrors, and write the
choice as a decision record named for the topic (`docs/world/decisions/`). This record's
`verify` fails the moment such a record exists, which is how it retires.

Trigger to decide, either of: a re-run of the A/B beats the surface this package generates, plus
its own skill, by more than reading those costs - the front-matter half of that condition is met
as of 2026-12-01, the re-run is not; or the first `npm` or git release of either package, which
lets the declaration be written by name instead of by path.

## Not this

It does not say the declaration is broken: as of 2026-12-01 the path resolves and the skill loads.
The open question is where the package lives, not whether the line works. It is not about this package's own skill
(`skills/eyg-codemode/SKILL.md`), which is inside the tree and does load. It does not propose
vendoring, publishing or editing the other package: those are the operator's acts, and the other
workspace is read-only from here.
