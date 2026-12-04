# How Kiro was used

CENA was developed through successive Kiro coding, integration and review rounds under Fernando Francisco's artistic direction. This document distinguishes implemented work from tool capabilities that were not demonstrated.

## Concrete contributions

| Area | Kiro contribution | Source revision references |
| --- | --- | --- |
| Core instrument | Gesture channels, takes, history, actors, timeline and workshops | `45ce7c7`, `ac2f6da`, `567aa39`, `e8547b0` |
| Creative tools | The Seam, Creative Centrifuge, drawing and clip outputs | `a02cae7`, `9440c8d`, `1545d10`, `f926a3c`, `cebc21c` |
| Reliability | Audio startup/recovery and honest partial saves | `ea8b770`, `2d75cdd`, `33cc2a9`, `b297ebb`, `4dff4b0` |
| Testing | Seeded property tests, including a defect where moving a take lost its sound relation | `ec5096b`, `dee0f58` |
| Inspection | Read-only Stage Inspector CLI and stdio MCP server | `1f985d4` |
| Integration | Reviewed and integrated contributions and independent counterproofs; rejected empty Living Seed payloads | `f81108a` |
| Final edition | CENA identity, welcome choices, English labels and Web distribution layout | `b9cb807`, `dc3bee8`, `524cc52`, `6590a87` |
| Video repair | Truthful completion status, download separate from embedding, one bounded smaller retry | `316c421` |
| Browser evidence | Measured the video retry with a synthetic source in headless Chromium | `21ac849` |
| Photo finish | Keeps the selected photo tool active when an edit rebuilds the editor; Color no longer falls back to Light | `ce8e619` |

These are identifiers from the development history, not commits in this distribution repository. The public code, tests and validation record can be inspected without access to that history. See [PROVENANCE.md](PROVENANCE.md) for other contributors.

## Workflow used

Kiro delegated planning, coding and semantic review to subagents. Review rounds could request changes before integration. This is Kiro checking its own work; independent counterproofs supplied a separate challenge.

Kiro ran Node tests and browser checks through its Playwright power. Tests found specific defects and drove repairs. Automated checks and synthetic browser recordings do not establish physical touch behavior or human listening.

## Steering, specs and MCP

The root `.kiro/` directory contains steering instructions and specs. The specs are authored files: the spec approval workflow was not executed. Steering was passed to agents as written guidance; automatic loading was not demonstrated.

The Inspector MCP server was exercised through a scripted Node client. Its use through Kiro as an MCP client was not demonstrated.

No claim is made for hooks, skills, custom agent configurations or hidden automatic collaboration. Tool availability and documents are not proof that a workflow ran.

## Final source cut

Application source: `ce8e619230fb2945406034516b82848350f61bc5`, directly descended from the video-repair cut `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`, 4 December 2026. Kiro reported 775 passing Node tests and 20 detected Inspector counterproofs for the video repair. Kiro's photo-finish record reports a before/after check in headless Chromium at 1180×820 and 820×1180: Color stayed selected after changing saturation. This is emulation, not a physical iPad test. Independent distribution executions are recorded separately in [TESTING.md](TESTING.md).
