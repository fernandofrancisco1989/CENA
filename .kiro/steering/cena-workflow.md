---
inclusion: always
---

# CENA workflow

Revisable by the artist. Public distribution adaptation from source revision `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`: the original internal handoff is not distributed. Use `README.md`, `TESTING.md` and `PROVENANCE.md` for the public edition, with the artist's latest instruction taking precedence. Run from the repository root.

## Tests

```
node --test test*.cjs
```

```
node tools/stage-inspector.cjs --counterproof
```

`test*.cjs` finds every test file (`test.cjs` and all `test.<name>.cjs`, 23 files at the time of writing, 765 tests). Do not list files by hand: that list had gone stale and omitted `test.firstgesture.cjs`, `test.toolbar.cjs` and `test.sound2.cjs`; `test.*.cjs` alone would skip `test.cjs`.

Both must pass before a commit. If a test fails, check it against the base state before calling it pre-existing.

## Generators

- `node examples/build_between.cjs` regenerates `between.html`. Only needed when the Seam engine code in `index.html` changes.
- Do not install packages. The project has no build step.

## Commits

Concise message with a type prefix (`feat:`, `fix:`, `docs:`, `chore:`), ending with `(Kiro)`.
