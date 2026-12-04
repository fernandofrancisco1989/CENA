---
inclusion: always
---

# CENA rules

Public distribution adaptation from the steering at source revision `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`: the original pointed to an internal handoff that is not distributed. The working rules below are retained. For the public edition, use `README.md`, `TESTING.md` and `PROVENANCE.md` alongside the artist's latest instructions. This summary is revisable by the artist; the artist's latest instruction wins. Say so when you change a rule here.

## Rules for the web instrument (CENA, formerly Stage Frankenstein; the repository root)

- `draftSceneText` stays separate from the built scene text. Reject invalid draft types before changing any state.
- Open is validate-before-mutate: validate the whole project first (`loadProjectObject`, then `applyProject`). If validation fails, nothing changes.
- New project fields are optional, validated only when present, and come with a versioned migration. The Dog piece in `examples/` and older projects must still open.
- Exactly one `new Ctor(` in each HTML file. One AudioContext per page. `createAudioStarter` stays unchanged.
- The app and its exports are offline single files. No external URLs. No audio before a click on Start Instrument.
- Global Stop Sound and Undo are always reachable, in every mode.
- Originals stay recoverable.
- No silent or irreversible change to the artist's work. Tell the artist and offer a way back.
- Preserve the Round 8 visual language: graphite, icon top bar and rail, three family timeline, contextual quick edit, workshops bound to the selected actor, Stagehand is non-AI. Since 04.12 the Stagehand has no visible entry (button hidden and disabled); `renderStagehand` and its confirm path stay in code only as retired, unreachable, not a working feature.
- Generated files (`between.html`, the block between `PIECE_BEGIN` and `PIECE_END`) are rebuilt with their generators, never edited by hand.

## Process rules

- This branch is Web only. The Android study (`app/`) lives on `main` and the other branches, not on this branch. Do not recreate it here and do not touch it on those branches.
- Commit messages end with `(Kiro)`.
- Do not push, publish, merge to main, submit an entry, adopt a licence, change account permissions or incur charges.
- Do not claim audible, iPad, Safari or real touch verification. Say which checks ran and which the environment cannot run.
