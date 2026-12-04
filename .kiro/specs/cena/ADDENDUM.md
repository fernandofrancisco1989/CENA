# Addendum: how these specs were made

These three files (`requirements.md`, `design.md`, `tasks.md`) were maintained as plain files by Kiro during the work. The Kiro spec approval workflow (requirements, then design, then tasks, each approved in the IDE) was not run. The session ran in Autonomous mode.

The specs are living documents. Their bodies were not rewritten for the final round and may lag the code. When they disagree with the code or with the tests, the code and the tests are the reference.

The product was called Stage Frankenstein until the final round, when it became CENA. The specs keep the earlier name and wording. They lived in `frankenstein-web/.kiro/specs/stage-frankenstein/` and were moved here with `git mv`, so history follows.

## Public distribution note

The original specifications are retained as development evidence. References in their bodies to former file layouts, manual test sheets and review directories describe earlier work; those private historical files are not included in this edition. The self-contained public entry points are `README.md`, `KIRO_USAGE.md`, `TESTING.md` and `PROVENANCE.md`. The release test receipt is `review/release/RESULTS.md`. This distribution note and the two steering reference paragraphs are editorial adaptations; they do not change the application.
