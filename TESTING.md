# Testing and limits

## Source revision

Application source: `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`.

Kiro reported **775 passing Node tests** and **20 detected Inspector counterproofs** after the final video repair. That is a workshop result, not a new execution implied by this document.

An independent run on the assembled public distribution at **20:16 Europe/Lisbon on 4 December 2026** passed **775 of 775 tests across all 24 test files**, with no failures, cancellations, skipped tests or todo items. The Inspector accepted its clean baseline and detected **20 of 20 counterproofs**. Both commands exited 0 on Node.js v24.22.3, Linux x64.

The new full outputs, environment, source comparisons and application hashes are in [review/release/RESULTS.md](review/release/RESULTS.md). This is a separate package execution, not a restatement of the Kiro report.

## Run locally

Use Node.js 18 or later from the repository root:

```sh
node --test test*.cjs
node tools/stage-inspector.cjs --counterproof
```

No package installation is required. Use `test*.cjs`, which includes `test.cjs`.

The tests exercise the real application's pure functions and selected handlers, with controlled DOM, clock and media substitutes where needed. Inspector counterproofs deliberately damage a synthetic valid project and check that the validator detects the defects.

## Distribution adaptations

The application HTML files are byte-identical to the pinned source. Their hashes were verified again after the suite; the release record contains the values and comparison method.

One editorial check in `test.confluence.cjs` reads this distribution's public README instead of a private historical README, retaining the same assertion. Public documentation and steering references are adapted to the distribution layout. Therefore, the test and documentation trees are not claimed to be byte-identical to the private source.

## Final video evidence

Kiro's browser record at the source cut reports a synthetic near-budget video in headless Chromium:

- A normal clip download completed with truthful status and did not add an actor.
- An oversized **Add as new** attempt retried once at 854 pixels and 24 fps, then added one smaller derivative.
- The busy state cleared and no console errors were captured.

That browser download happened to be below the 8 MiB cap; it is not a browser demonstration of an above-cap download. The source record did not verify playback decoding of the final derivative.

## Limits

- Headless Chromium and controlled Node tests do not certify every iPad, Safari, codec or physical touch combination.
- The artist supplied iPad feedback during development. This is separate from a complete, repeatable browser compatibility matrix for this source cut.
- A measured nonzero audio signal is not human listening. Check the actual recorded file before presenting its sound.
- Save success, downloaded bytes and a successful reopen are separate observations.
- A Living Seed must carry its dependencies or declare them missing. A syntactically valid nonempty data URI is not proof of decodable media.
- An approved test count is evidence for its cases, not a guarantee of total quality.
