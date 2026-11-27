# PH05 — Production CLI and local editor

[Implementation roadmap](../../implementation-plan.md)

| Task | Depends on | Acceptance | Status |
|---|---|---|---|
| [PH05-T01 — Open and scrub a pilot in the local frontend](local-preview/plan.md) | PH01 toolchain, PH02 review export | Play the existing pilot and navigate its scenes and captions in a local browser. | Complete |
| [PH05-T02 — Edit and save pilot subtitles](subtitle-editing/plan.md) | PH05-T01 | Edit subtitle text and timing, save and reopen the revision, and reject stale writes. | Complete |
| [PH05-T03 — Export a saved subtitle revision](saved-export/plan.md) | PH05-T02 | Render the saved captions to a new MP4 and WebVTT and verify the revision and frame boundaries. | Complete via CLI |
| [PH05-T04 — Export a saved revision from the browser](browser-export/plan.md) | PH05-T03 | Export the exact saved revision and expose MP4 and WebVTT downloads in the editor. | Complete |
| [PH05-T05 — Trim scenes in the local editor](scene-trimming/plan.md) | PH05-T04 | Set frame-accurate scene in and out points, save and reopen the edit, and verify matching preview and export. | Complete for the Database Index pilot |
| [PH05-T06 — Change scene playback speed](scene-playback-rate/plan.md) | PH05-T05 | Save a scene speed and verify that preview, MP4, and WebVTT follow the retimed timeline. | On hold |
| [PH05-T07 — Animate picture position and scale](picture-keyframes/plan.md) | PH05-T05 | Save two framing keyframes, reopen them, and verify the pan or zoom in preview and export. | Complete for the Database Index pilot |
| [PH05-T08 — Edit and render the native Hook scene](native-source-editing/plan.md) | PH05-T05 | Edit the Hook's Manim source, render only that scene, and verify the same successful artifact in preview and export. | Complete for the Database Index pilot |
| [PH05-T09 — Validate the saved project before export](export-validation/plan.md) | PH05-T05 | Show actionable input errors in the editor before starting caption capture or video encoding. | Complete for the Database Index pilot |
| [PH05-T10 — Migrate the local editor to React](react-editor/plan.md) | PH05-T09 | Build the React editor and verify the existing browser workflow through the local server. | Complete |
| [PH05-T11 — Replace the Hook narration](hook-audio-replacement/plan.md) | PH05-T05, PH05-T08, PH05-T10 | Save and reopen a replacement take, verify matching preview and MP4 audio, and preserve the next scene's start frame. | Complete for the Database Index pilot |
| [PH05-T12 — Start a project from an existing script](existing-script-intake/plan.md) | PH03-T03 | Preserve supplied narration, review a proposed scene breakdown, and revise one scene independently. | Complete |

## Run the local editor

Use Node 24, as verified for the pilot. From the repository root, run:

```powershell
npm ci
npm run build
node scripts/preview-editor.mjs
```

Open `http://127.0.0.1:4173`. Rebuild after changing frontend source.

To enable **Native Hook → Render and save Hook**, start Docker and build the local worker from the repository root.

```powershell
docker build -f scripts/hook-worker.Dockerfile -t video-studio-hook:local .
```

Open the **Hook** scene in the timeline. The worker renders without network access or a workspace mount. The Docker image uses Liberation Sans and Liberation Mono in place of the Windows fonts when rendering edits.

## End-to-end flow

1. Open the pilot in the [React editor](react-editor/plan.md) to play, scrub, and step through frames. Complete.
2. Introduce the revision-checked project contract with [subtitle editing](subtitle-editing/plan.md). Complete. Other timeline, layer, audio, and native source edits follow.
3. [Validate the saved pilot project and media](export-validation/plan.md), then export the revision through the [CLI](saved-export/plan.md) or [editor](browser-export/plan.md). Complete for the Database Index pilot. Selective rendering and pre-production for topics, articles, and documents are planned.
4. [Trim scenes](scene-trimming/plan.md) by saving the first retained source frame and the first excluded source frame. The preview and export close the resulting gaps, and the MP4 and WebVTT use the edited timeline. Complete for the Database Index pilot.
5. [Animate picture position and scale](picture-keyframes/plan.md) using the existing pilot video as the picture layer. Preview and export evaluate the saved keyframes at source frames, so trims preserve framing on retained footage. Complete for the Database Index pilot.
6. [Edit and render the native Hook scene](native-source-editing/plan.md) and replace its picture in the saved timeline after a successful render. Preview and export use the same saved replacement, and Restore original Hook selects the original picture. Complete for the Database Index pilot.
7. [Replace the Hook narration](hook-audio-replacement/plan.md) with a local PCM WAV of up to five seconds. Preview and export use the saved take within the existing scene boundaries. Restore original narration independently of the Hook picture. Complete for the Database Index pilot.

## Start a draft from an existing script

Ask Codex to draft a scene proposal for your UTF-8 narration script using the [scene format](existing-script-intake/plan.md#scene-proposal-format). Run from the repository root and choose a new destination directory under an existing parent.

```powershell
python -m scripts.script_intake init narration.txt proposal.json draft
python -m scripts.script_intake review draft
```

To revise a scene's visual intent, edit its `visual_intent` in `draft/storyboard.json` and rerun `python -m scripts.script_intake validate draft`.
