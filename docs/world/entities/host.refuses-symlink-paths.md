---
id: host.refuses-symlink-paths
type: entity
owner: delegate
status: current
verified_at: 2026-11-29
verify: "t=$(mktemp -d) && trap 'rm -rf $t' EXIT && r=$t/r && o=$t/o && mkdir -p $r $o && printf outside > $o/target && ln -s $o/target $r/link && ln -s $o/written $r/wlink && node bin/agent/refusal-probe.mjs --roots $r --program test/fixtures/symlink-read-probe.eyg 2>&1 | grep -q 'symbolic link' && node bin/agent/refusal-probe.mjs --roots $r --program test/fixtures/symlink-write-probe.eyg 2>&1 | grep -q 'symbolic link' && test ! -e $o/written && node --test test/symlink-narrowing.test.mjs 2>&1 | grep -q 'fail 0'"
confidence: high
sources: [host/guard.eyg, lib/symlink-scan.mjs, lib/render-helpers.mjs, bin/agent/refusal-probe.mjs, test/symlink-narrowing.test.mjs, notes/link-narrowing.md]
supersedes: gap.symlinks-escape-the-roots
superseded_by: null
---
# The guard refuses a path that is or passes through a symbolic link

`absolute` (`host/guard.eyg:183`) normalizes a path lexically, and the language has no `stat`,
`lstat` or `realpath` effect (`guides/eyg-surface.tsv`, 23 effect rows), so a guard written in EYG
cannot ask what a path *is*. The tool is JavaScript, so it can: `scanSymlinkPaths` in
`lib/symlink-scan.mjs` walks the roots a call has and names every symbolic link under them, the
tool writes that list into `ctx` as `links` (`contextLiteral` in `lib/render-helpers.mjs:397`), and
`under_link` (`host/guard.eyg:220`) refuses any effect whose path is one of those links or sits
under one. `shield` (`host/guard.eyg:234`) runs the same check for the four change effects, which
is why a write through a link is refused before the policy rule is consulted.

Measured 2026-11-29 with `node bin/agent/refusal-probe.mjs --roots <dir holding the link> --program
test/fixtures/symlink-read-probe.eyg` (0.3 s each), where the link and its target both live in a
temporary directory and nothing in this tree is touched:

| asked | answer |
| --- | --- |
| `--roots $r --program test/fixtures/symlink-read-probe.eyg`, `$r/link -> $o/target` | `read_file denied by the host: ... is or passes through a symbolic link, which the guard cannot resolve` |
| the write probe, `$r/wlink -> $o/written` | `write_file denied by the host: ...`, and `$o/written` does not exist afterwards |
| `--program test/fixtures/symlink-directory-probe.eyg`, `$r/dirlink -> $o/sub` | `read_directory denied by the host: ...` |
| `--program test/fixtures/search-walk.eyg`, same `dirlink`, one `.eyg` file outside | `search listed: 0` |

The refusal says `denied by the host`, not `denied by policy`, so a program reading the answer knows
asking for a grant will not open the path: no rule can allow a path the guard has already refused,
and a wider root does not either.

## What the narrowing does not do

The guard still does not resolve anything. It refuses the link path rather than following it to the
target, so a workspace that contains a link gets a refusal where it used to get an effect landing
elsewhere. The link set is bounded: `scanSymlinkPaths` stops after 20000 entries so a call on a huge
root does not pay for a full walk, and a link below that cap is not in the list, so the guard cannot
refuse it. `docs/world/notes` of the trade-off: `notes/link-narrowing.md`.

## Not this

- the shield over `host/` and `policies/` for the four change effects: boundary fact 6 of
  `docs/world/entities/host.guard-boundary.md`;
- reads of the guard and the policies, which stay allowed: a program learns its own rules by reading
  them, and `under_link` is the only check a read meets.
