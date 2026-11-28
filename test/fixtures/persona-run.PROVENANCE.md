# persona-run.jsonl - the eleven answer shapes the tally must tell apart

`persona-run.jsonl` is written by hand, not recorded from a session: it is the eleven `eyg`
answers `bin/agent/persona-run.mjs` has to bucket correctly, in the shape the tool actually
prints - status line, then what the program printed, then the guard's refusal record.

Captured 2026-11-28 from the archived persona transcripts under `.ai-work/personas/` (untracked),
which is where the two mistakes it guards against came from: a call that printed this package's
skill page contains the words "timed out after", and a call whose program prints a note about
refusals contains "denied by policy". Neither is the tool saying it.

Read it as data, not as a fixture to run: nothing here is EYG source, and the test that uses it
(`test/persona-tally.test.mjs`) only counts it.
