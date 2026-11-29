---
name: link-narrowing
description: Why the guard refuses a path that is a symbolic link instead of resolving it, and what that costs.
date: 2026-11-29
---

# The guard cannot resolve a link, so it refuses one

The boundary this package ships compares path text: `absolute` in `host/guard.eyg` collapses `.` and
`..` lexically and the roots and the shield are matched against that text. A symbolic link standing
inside a root is therefore decided as the path inside the root, while the host's effect lands wherever
the link points. Closing that with the guard alone is impossible: the effect surface has no `stat`,
`lstat` or `realpath`, so an EYG program cannot ask what a path is.

Three ways out were on the table (`docs/world/entities/gap.symlinks-escape-the-roots.md` named them):

1. ask the language for a link-resolving effect. That is the clean fix and it is not this package's to
   make: the language repository owns the effect surface, and this package copies it from a recorded
   fixture (`test/fixtures/rule_mapping.gleam`).
2. refuse every path with a component that is a link. Needs the same capability the guard does not have.
3. let the tool resolve. The tool is JavaScript and can. It already resolves the roots it writes into
   `ctx`, so the honest move is to hand the guard the fact it is missing: `scanSymlinkPaths` in
   `lib/symlink-scan.mjs` lists the links under the roots, the tool writes them as `ctx.links`, and
   `under_link` in the guard refuses an effect whose path is one of them or sits under one.

The decision is (3), and it is a narrowing rather than a fix: the guard never follows a link, it
refuses the path that touches one. A workspace with no links is unaffected; a workspace with one gets
a refusal where it used to get an effect landing elsewhere.

**What it costs.** A call now walks its roots before it runs. On this package (3728 files) that is
under 20 ms; the walk is capped at 20000 entries so a root the operator points at a huge tree does not
make every call pay for a full scan. The cap is the honest weakness: a link below the cap is not in the
list, and the guard cannot refuse what it was not told about. The cap is named in
`docs/world/entities/host.refuses-symlink-paths.md` rather than hidden.

**Why the refusal says "denied by the host".** The same wording as the shield over `host/` and
`policies/`: a path the guard itself refuses is not openable by a policy grant, so a program reading
the answer knows asking the operator for a wider root will not help. `under_link` applies to the five
path effects; reads of the guard and the policies remain allowed, because reading the rules is how a
program learns what it may ask.

**Trigger to replace this with a real resolution:** a `stat`-like effect or a `realpath` builtin
appears in `guides/eyg-surface.tsv`. Then the guard can decide the resolved path as well as the asked
one, the link list becomes unnecessary, and the cap disappears with it.
