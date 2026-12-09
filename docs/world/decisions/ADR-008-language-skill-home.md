---
id: ADR-008-language-skill-home
type: adr
owner: human
status: accepted
verified_at: 2026-12-09
verify: "grep -q 'the full language skill stays a separate package' docs/world/decisions/ADR-008-language-skill-home.md && test -f skills/eyg-basics/SKILL.md && grep -q '^superseded_by: ADR-008-language-skill-home' docs/world/entities/gap.language-skill-home-undecided.md && grep -q 'eyg[-_]lang-skill' .pi/settings.json && test $(wc -c < skills/eyg-basics/SKILL.md) -le 4118"
confidence: high
sources: [.pi/settings.json, notes/pi-codemode-language-skill-packaging.md, docs/world/entities/gap.language-skill-home-undecided.md, docs/world/entities/usability.without-language-skill.md, skills/eyg-basics/SKILL.md, skills/eyg-codemode/SKILL.md]
supersedes: null
superseded_by: null
---

## Context

The EYG language reference a model writes against lives in a separate package
(`eyg-lang-skill`, a sibling checkout), declared by path in `.pi/settings.json` - the one line of
this tree that reaches outside it. `gap.language-skill-home-undecided` carried the open question
with three shapes: leave it outside, vendor it, or publish it and declare it by name. The note
that carries the options and costs is `notes/pi-codemode-language-skill-packaging.md`, and its
measured recommendation was to keep it outside and not vendor it.

## Decision

The full language skill stays a separate package, and this package ships the hot-path subset.
`skills/eyg-basics/SKILL.md` carries the forms a first EYG program gets wrong - the closed
builtin set, the tagged `match` with its braced else branch, effects bound and matched as values,
the check-then-run loop - at no more than about 15% of the full package's skill markdown
(3,770 bytes against the 27,457-byte baseline measured 2026-12-09 by
`find <skill-package>/skills -name '*.md' | xargs wc -c`). The full reference stays where the
language owns it: one copy of the language's prose, and the declaration in `.pi/settings.json`
keeps pointing at the sibling checkout.

## Alternatives rejected

- **Vendor it** (`pi-simple-world-model/`-style): a second copy of prose the language changes with
  every release, and the copy would point outside itself for the graded examples and scripts. The
  world-model tool is a tool with a stable interface; the language reference is not.
- **Publish it and declare it by name**: the normal shape of a dependency, and the shape that
  stops the drift, but it needs a release nobody in this tree owns. Publishing is the operator's
  act (`AGENTS.md`, hard rules).

## Trigger to revisit

The first `npm` or git release of either package: until one exists the declaration cannot be
written by name, and the sibling-checkout shape is the only one that works on a machine without
the checkout. When a release lands, this decision's declaration row changes and nothing else
moves.