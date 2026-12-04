# CENA public edition: local verification receipt

The original base validation below records revision `21ac849` at 20:16. The current application is validated separately in the [ce8e619 addendum](#validation-addendum-ce8e619-photo-tool-memory); the base results and outputs remain preserved.

**Result: PASS.** This receipt records a new local run on the public release package on **4 December 2026 at 20:16 Europe/Lisbon (UTC)**. It is separate from earlier development reports.

## Source and application identity

The package was recovered from source revision `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`. The two application HTML files are byte-identical to that revision. Their Git blob identities were checked against the source tree, and their SHA-256 values were checked again after the test run.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `index.html` | 858765 | `db244e49fbdb050ed9412635c3ef9ae6cbbbe2ce6dcaf88316c3984ec70e89d0` |
| `between.html` | 35966 | `437345273cb736a265abc5e0ed92e7dd3646b790ed7e57f5a3aa9e0fa85d817d` |

The recovered distribution contains 40 source files matching their original Git blobs and four explicitly identified editorial adaptations. [source-files-21ac849.json](source-files-21ac849.json) records those comparisons. Newly authored public documentation is separate from that source inventory.

No application-code change was made for this distribution. Existing reproducibility tests invoke the supplied generators; the application hashes still matched after the suite.

## Environment and commands

- Node.js: `v24.22.3`
- V8: `13.6.233.17-node.63`
- Platform: Linux, x64
- No external package installation or build setup was used.

Both commands ran from the public package root:

```sh
node --test test*.cjs
node tools/stage-inspector.cjs --counterproof
```

The test glob selected all **24** root test files, including `test.cjs`.

| Check | Observed result |
| --- | --- |
| Node test runner | Exit 0; **775 tests, 775 passed, 0 failed** |
| Cancelled, skipped, todo | 0, 0, 0 |
| Runner duration | 3828.079617 ms |
| Inspector baseline | `base valid: true, base clean: true` |
| Inspector counterproofs | **20 of 20 detected**; exit 0 |

The new unabridged console outputs are [node-tests.txt](node-tests.txt) and [inspector-counterproof.txt](inspector-counterproof.txt). The runner output is ordinary console text, not a TAP claim.

## Distribution adaptations

1. **One editorial test input:** `test.confluence.cjs` now reads the public `README.md` for its existing heading check, rather than a private historical README. The assertion is unchanged, and an inline comment identifies this distribution adaptation. No functional assertion was removed.
2. **Two steering reference paragraphs:** `.kiro/steering/cena-rules.md` and `.kiro/steering/cena-workflow.md` point to the self-contained public documentation instead of an internal handoff. Their working rules and commands were retained.
3. **One specification note:** `.kiro/specs/cena/ADDENDUM.md` identifies historical references that are not distributed and points to the public entry documents. The original specification bodies remain unchanged.

The public README and other presentation documents are newly prepared for this edition. They are not represented as a reproduction of private development history.

## Included and excluded material

Included: the two application HTML files; all root `test*.cjs` files; the synthetic examples and their generators; the Inspector CLI and stdio MCP implementation; line-ending helpers and configuration; and the selected Kiro steering/specification files.

Excluded: private development history, the original `docs/history/` documents, all earlier `review/` reports and screenshots, historical logs and transcripts, Git history and metadata, Android work, and personal photographs, video or raw media. The only `review/` content in this edition is this new release receipt and its supporting outputs.

The older `tools/README.md` was not copied because the public README and TESTING document cover the tools, and that older document contains superseded counts and internal handoff references.

## Scope and limits

This run proves the observed outcomes of the supplied Node suite and the Inspector on this package. The suite includes pure logic, static-source assertions, controlled browser/DOM/media stubs, CLI/stdio tests, generator reproducibility and a CRLF temporary-copy simulation. It is not a new browser session, decoded-media measurement, human listening test, physical touch test, Safari/iPad test or real Windows run.

No public repository deployment, Pages activation, contest submission or destination readback is established by this receipt. Those are separate actions and proofs.

## Static hosting marker

After the checks above, `.nojekyll` was added at the root for static GitHub Pages delivery. It is empty and does not change application code or test behavior.

## Validation addendum: ce8e619 (photo tool memory)

**Result: PASS.** A new local regression run completed on **4 December 2026 at 20:24 Europe/Lisbon (UTC)** after the public README had been updated and closed for this run.

### Exact code change and cut

The application source is now `ce8e619230fb2945406034516b82848350f61bc5`, whose direct parent is `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`. Inspection of the actual diff confirmed **three added lines and two removed lines in `index.html`**. The resulting HTML was also compared with the base plus exactly those replacements, and its Git blob matched the candidate.

The change remembers the active Photo tool in `clipPhotoTool`, updates that value when a tool is selected, and restores the valid selected tool when the editor is rendered again. The initial/fallback tool remains Light. No tests, media payloads, project format or other application file changed in this update.

Only `index.html` was imported from this candidate. Its private visual-review scripts and screenshots were not copied. The public documentation was updated separately.

### Post-run application identity

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `index.html` | 858844 | `2b4886ae374f8c9db9a8d567bff120891d610f7507af45262be2b4fbd344c04b` |
| `between.html` | 35966 | `437345273cb736a265abc5e0ed92e7dd3646b790ed7e57f5a3aa9e0fa85d817d` |

The new index has Git blob `5421d3adb5c000ab98e5301e1101e80c0442e490`. The current inventory is [source-files.json](source-files.json); the unchanged [base inventory](source-files-21ac849.json) preserves the earlier comparison. There are again 40 exact source files and the same four declared editorial distribution adaptations. No additional application-code difference was found.

### Commands and observed results

The same commands ran from the final local package root, using Node.js `v24.22.3`, V8 `13.6.233.17-node.63`, Linux x64:

```sh
node --test test*.cjs
node tools/stage-inspector.cjs --counterproof
```

| Check | Observed result |
| --- | --- |
| Node test runner | Exit 0; **775 tests, 775 passed, 0 failed** |
| Cancelled, skipped, todo | 0, 0, 0 |
| Runner duration | 3128.665732 ms |
| Inspector baseline | `base valid: true, base clean: true` |
| Inspector counterproofs | **20 of 20 detected**; exit 0 |

New unabridged outputs: [node-tests-ce8e619.txt](node-tests-ce8e619.txt) and [inspector-counterproof-ce8e619.txt](inspector-counterproof-ce8e619.txt). The earlier outputs have not been overwritten.

This addendum proves the exact source transfer, diff inspection and automated regression results. It does not claim a new browser session or independent visual/touch verification of the Photo controls. It also does not establish that this revised cut has been published, deployed or submitted; destination verification remains separate.

