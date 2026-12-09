# Run a persona from any launcher

A persona is a directory that holds a role as files: `persona.md`, the prompt a
fresh session is given, and - when the role needs a boundary - `policy.eyg`,
the policy the session's calls run under. The package ships personas under
`personas/`, and a project may ship its own under the project's `personas/`
directory. Applying a persona is handing the prompt to a session. Whether the
policy binds too depends on the launcher that starts the session: this guide
walks the three launchers and names, for each, what the persona carries into
it.

The steps are:

1. [What a persona is](#what-a-persona-is)
2. [The shell launcher: headless pi](#the-shell-launcher-headless-pi)
3. [The pi launcher: subagents and extensions](#the-pi-launcher-subagents-and-extensions)
4. [Another harness](#another-harness)
5. [The designed situations](#the-designed-situations)

## What a persona is

The prompt half is one markdown file, and any launcher can hand it to a fresh
session: pi itself takes it with `--append-system-prompt`, which accepts text
or a file path, and `bin/agent/persona-run.mjs` passes the file's contents as
the prompt argument, not a path.

The policy half binds through one seam: `EYG_PERSONA`, in the pi process's
environment, naming a persona name or an absolute path to a persona directory.
A name resolves against this package's `personas/` directory first and the
session's project second; the slot reads `policy.eyg` from the first directory
that holds one. The value names the persona, never the policy's content, and a
value that names no policy refuses the call rather than falling through to a
wider slot. The persona's policy is one of the slots the tool reads, between
the spawner and the project key: it replaces the slots below it, it does not
merge with them. `guides/how-to-write-a-policy.md` carries the table, and
`docs/world/decisions/ADR-007-cascading-policy-composition.md` carries the
decision and the rationale.

The boundary the policy half can bind is this package's, and only this
package's: the guard that decides effects ships with the package
(`host/guard.eyg`), so a persona binds its policy inside a pi session that
loads the package, and is a prompt everywhere else. That one sentence is the
enforcement boundary the rest of this guide applies.

The package ships one persona whose directory holds a policy module - the
crypto persona - and the shell-launcher section below runs the script on the
example. Read its `policy.eyg` next to `policies/deny-all.eyg`, the shape the
module follows row for row: the boundary narrows `Env` to the one variable the
role's task names, and refuses every file effect, `fetch`, `standard_in` and
`create_key`.

## The shell launcher: headless pi

The shell reaches every harness, because every harness can start a process.
Start pi in a project that loads this package - `guides/first-session.md`
covers the project and the trust a project needs - with the persona in the
environment and the prompt on the argv:

```sh
EYG_PERSONA=<persona name or absolute directory> \
pi --print --no-context-files --tools eyg \
   --append-system-prompt <the persona's persona.md> "<task>"
```

A name resolves against the project's copy of the package, so the project must
load this package for the name form to resolve; an absolute directory always
resolves.

Or the script, which adds the wall cap, the transcript and the tally on top of
the same argv:

```sh
node bin/agent/persona-run.mjs --persona personas/2026-12-04-crypto/persona.md --project <absolute dir>   # doc-check:ignore
```

The script sets `EYG_PERSONA` from `--persona` when the persona's directory
holds a `policy.eyg`, and prints the directory on its banner; a persona
without one stays prompt-only, and the banner says so, because naming a
persona directory with no policy would refuse every call in the pass. The
pass's record names the policy that bound it (`persona_policy`).

To see the binding from inside the session, ask the `eyg` tool for its
configuration: an `action: "config"` call prints the policy slots, and the
persona row names the directory the slot resolved.

## The pi launcher: subagents and extensions

A session that already runs under a persona passes the policy to its children
for free: `eyg_subagent` starts pi in the same working directory and the child
inherits the parent's environment, so `EYG_PERSONA` reaches the child and the
child's calls run under the persona's policy. `guides/how-to-spawn-a-subagent.md`
carries what a child is given and what a child can never get, and names the
inheritance: the child's calls run under the persona's policy, in the slot
below a spawner's word.

The spawner still outranks the persona for a child: a spawner that names
`EYG_SUBAGENT_POLICY` decides over the child's policy, because the spawner
slot sits above the persona slot and composes by replace - the deny-wins rule
the six-slot table states. The child's prompt half travels the other way: the
child sees the project's files, so the task can name the persona file.

A custom extension that spawns pi itself does the same two things by hand:
pass `EYG_PERSONA` in the child's environment and the persona's prompt with
`--append-system-prompt`. The policy binding travels through the environment
alone - no file written for it, no quoting, no shell.

## Another harness

A persona's prompt half is harness-agnostic markdown: hand `persona.md` to
whatever subagent mechanism the harness has. Tau carries a role system of its
own - named aliases for model and behavior settings, plus a sub-task-role
catalog in the harness's docs - so a persona maps to one of those prompts.

The policy half travels only when the harness can start a pi process that
loads this package: set `EYG_PERSONA` on that process and the shell-launcher
case applies inside the harness. A subagent in a harness that never spawns pi
gets the persona's prompt and none of this package's checks: the effects of
that subagent are not policy-decided, because the guard ships with this
package and is not there.

## The designed situations

- **Prompt-only**: a stable role's behavior with no boundary - an experiment
  in a harness that cannot carry the package, or a persona whose directory
  holds no `policy.eyg`. Everything the session does is decided by the policy
  the session already had; the persona changes what the session is, not what
  it may do.
- **Enforced**: the role's boundary on every call - the launcher names the
  persona, the persona slot reads `policy.eyg`, and `action: "config"` prints
  the slot that chose the policy, so the session's own answer shows the
  boundary the session runs under.
- The one-line rule for both: a persona applied outside a pi process that
  loads this package is prompt-only, because the guard ships with this
  package.