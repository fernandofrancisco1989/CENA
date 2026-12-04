# CENA: submission text

This is prepared text, not a record that a submission has been sent.

- Application: https://fernandofrancisco1989.github.io/CENA/
- Public repository: https://github.com/fernandofrancisco1989/CENA
- Add the actual demonstration-video URL to the submission form after checking its playback and access.

## Project name

CENA

## Tagline

Make a thing. An audiovisual instrument for discovering what your materials can become.

## Inspiration

In Portuguese, *cena* can mean a theatrical scene, a film scene, or simply a thing whose shape is still emerging. We wanted to create that kind of space: an instrument where a drawing, a photograph, a rhythm and a gesture can meet.

The aim was to make experimentation inviting while protecting the artist's work. A surprise should come from the materials, not from losing a source, a cut or a saved project.

## What it does

CENA runs from one HTML file in a browser. Text, drawing, photographs, video and sound share a stage and timeline. You can play pads, record gestures, edit clips, save a project as JSON and export a standalone player or an audiovisual recording.

Creative Centrifuge builds seeded variations from selected material. Living Seed captures an editable passage of materials and relationships. The Seam plays with recorded touches and different clocks. A built-in piece, *The Dog Who Conducted the Moon*, offers a starting point.

The instrument works locally. Its video-prompt tool produces editable text; it does not contact an AI generator.

## How we built it with Kiro

Kiro led the software development and final integration under Fernando Francisco's artistic direction. It created core instrument behavior, the timeline and takes, The Seam, Inspector, creative tools, tests, and the CENA Web edition.

Planning, coding and semantic review were delegated to Kiro subagents. Seeded property tests found a real defect where moving a take lost its sound relationship. Independent counterproofs then challenged assumptions that the internal reviews had missed.

Codex contributed audio readiness and the five-workshop implementation. Antigravity contributed Centrifuge audiovisual preview, Living Seed and reliability repairs. Riana/Codex and Sindicato review work supplied independent challenges and coordination. The public provenance document preserves qualified attributions.

Steering and specs are included in `.kiro/`. The spec approval workflow was not executed; automatic steering loading was not demonstrated. Inspector's MCP server was tested through a scripted client, not through a demonstrated Kiro MCP connection.

## Challenges and accomplishments

The difficult work was preserving intent: keeping a loop after transformation, refusing a late result from another project, maintaining real lineage, and reporting partial saves honestly.

The final video repair separates downloading a rendered file from embedding it in the project, makes the completion state truthful, and allows one smaller retry for an oversized new clip.

The photo finish preserves the selected editing tool, so changing a Color setting does not send the artist back to Light.

Independent runs on both the video-repair distribution and the later photo-tool finish passed all 775 Node tests and detected all 20 Inspector counterproofs. The final package run completed at 20:24 Europe/Lisbon on 4 December 2026. `TESTING.md` links the separate outputs and scope. These checks do not replace physical use or listening.

## What we learned

An instrument includes its cancellations, errors and changes of mind. Independent tests matter because a repair can introduce a different failure. Clear attribution and explicit limits make cooperation more useful.

## What's next

Further physical browser testing, simpler discovery of creative relationships, and richer portable passages. The goal remains one instrument with more possibilities for the artist.

## Built with

HTML, CSS, vanilla JavaScript, Canvas, Web Audio, MediaRecorder, Node.js tests, Kiro, Codex, Antigravity and independent review with ChatGPT.

## Release and submission materials

The code is released under the MIT License. The current distribution source is `ce8e619230fb2945406034516b82848350f61bc5`, a small photo-tool finish over `21ac849dc37a6b86d98ecbac0efc577f5ea56fb3`. The initial public publication used the earlier cut; source validation and deployment observations are recorded separately. The private development history is not required to run it.

Supply a working application URL and a demonstration video shorter than three minutes. The official competition requirements are at https://kiroween.devpost.com/rules. Preparing these materials does not itself submit the project.
