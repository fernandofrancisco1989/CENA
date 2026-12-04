# CENA

**Make a thing.**

CENA is an audiovisual instrument for composing with text, drawing, photography, video and sound. Arrange a scene in time, play it with pads and gestures, and transform its materials into something unexpected.

## Try it

**[Open CENA](https://fernandofrancisco1989.github.io/CENA/)** · [Public repository](https://github.com/fernandofrancisco1989/CENA)

Download this distribution and open `index.html` in a desktop browser. There is no build step or package installation.

1. Click **Start Instrument** to enable sound.
2. Choose **Start empty. Make a thing.**, or **Play a demo** for *The Dog Who Conducted the Moon*.
3. Add a material from the left rail. Select an object to edit it.
4. Use **Play**, **Stop sound** and **Undo** as you explore.

For a short guided visit, see [JURY.md](JURY.md).

## One stage, several languages

- **Text, drawing, photo, video and sound** share a composition and timeline.
- **Creative Centrifuge** builds seeded variations from materials you choose. Preview a result before applying it as a new layer.
- **Living Seed** captures a short passage of materials and relationships. Preview, replace a source, place it on the stage, or save the Seed as JSON.
- **The Seam** explores two clocks and recorded touches. It is also available in `between.html`.
- **Takes** preserve recorded gestures as editable layers.

The instrument runs locally in the browser. Its prompt tool prepares editable text; it does not call an AI generation service.

## Keep your work

**Save project** downloads `cena-project.json`; **Open project** restores a project from its file. Read the save result: media that cannot be included is reported as a partial save.

**Export experience** creates a standalone HTML player. **Export video + sound** records the stage and its generated sound in real time, using a format supported by the browser.

Individual video derivatives are silent. Downloading a derivative is separate from adding it to the project. Embedded clips have an 8 MiB limit; an oversized video intended for **Add as new** can receive one smaller rendering attempt. The original remains intact.

## Development and verification

Kiro led development and the final creative and technical integration under Fernando Francisco's artistic direction. Codex, Antigravity and independent reviewers also contributed. Read [KIRO_USAGE.md](KIRO_USAGE.md) and [PROVENANCE.md](PROVENANCE.md).

This distribution snapshot uses source revision `ce8e619230fb2945406034516b82848350f61bc5`, which adds photo-tool memory to the video-repair base `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`. The development history is not included. Validation results, deployment observations and limits are in [TESTING.md](TESTING.md).

The final release is not certified across all iPad or Safari versions. Browser recording formats vary. Exported HTML players do not replay Seam performances. Imported media remain subject to their own rights.

## Repository map

| Path | Purpose |
| --- | --- |
| `index.html` | Main instrument |
| `between.html` | Standalone Seam |
| `examples/` | Demonstration pieces and generators |
| `.kiro/` | Steering and specs, with an explicit workflow limitation |
| `test*.cjs`, `tools/` | Automated checks and Stage Inspector |
| `review/release/RESULTS.md` | Distribution validation record |

## License

CENA code is released under the [MIT License](LICENSE), copyright 2026 Fernando Francisco.
