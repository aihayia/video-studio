# PH05 — Production CLI and local editor

## Remaining MVP acceptance

The [v1.5 design](../../../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.5.md) §§10.10, 20, and 21 defines the remaining Scene-based Editor work. The browser draft workflow already saves approved scripts and scene breakdowns, synthesizes narration, previews individual layers, and exports a narrated draft MP4 with optional WebVTT. The Database Index pilot editor has its own project store.

Stage A starts with opening a saved browser draft in the Scene Manager. It imports the approved script and scene breakdown once, preserves scene IDs and order, and reopens the editor project without duplicating scenes or overwriting its edits. The interactive canvas, Visual Gallery, Inspector, coordinated timelines, and proposal-based AI editing follow the order in the implementation roadmap. PH05-T06 remains on hold.

The [first Stage A slice](open-draft-in-editor/plan.md) adds **Open Editor** to approved drafts with scenes. Select a scene from the timeline, edit its name in the Inspector, and use **Save project**. Opening it again retains saved edits. New editor scenes start with empty visual lists and a transparent canvas. Draft source and preview references are kept in scene metadata. The top scene strip has been removed to leave more space for the canvas.

[Implementation roadmap](../../implementation-plan.md)

The editor layout now follows [editor-layout.md](../../../../editor-layout.md): full-screen toolbar, resizable/collapsible library and Inspector, five library tabs, a central canvas toolbar and visual playback controls, contextual Inspector tabs with an expanded source editor, and a resizable Global Timeline with separate visual/audio lanes. The top scene list stays removed; scenes are available in the left Scenes tab and timeline. Existing Gallery placement, transforms, source editing, scene navigation and revision-checked saving remain connected. Future backend controls are disabled rather than producing mock results.

| Remaining editor integration | Acceptance | Status |
|---|---|---|
| Project-level visuals and tracks | Visuals span scene boundaries with absolute timing; scene deletion never silently deletes a spanning visual. Define migration from the current scene-owned instances. | Next backend task |
| Shared actions and project settings | Validated user/AI actions, Undo/Redo, project settings and scene operations persist without stale overwrites. | Planned |
| Canvas tools and native rendering | Manim alpha, backgrounds/media, resize/rotate, grouping, snapping and selective artifact reuse. | Planned |
| Clip editing and animation | Move/trim/split across tracks/scenes; source timing, playback rate, keyframes and schema-driven parameters. | Planned |
| Assets, templates and audio | Import/reuse, Save to Gallery, waveforms and mixing with project/scene audio anchors. | Planned |
| AI and source tools | Scoped proposals, references, Accept/Reject/Undo and native render progress through the existing providers. | Planned |
| Shared preview/export | One global frame evaluator and audio mix for preview and saved-revision export. | Planned |

The [editor integration plan](hybrid-layer-editor/plan.md) records dependencies and the remaining contract change. Empty audio lanes are layout placeholders; audio playback, global timing and export of these edits are not implemented yet.

The Scene Manager now includes a searchable SVG/HTML Gallery with seven project-authored templates. Add or drop a template onto the transparent canvas to create an independent instance. Canvas, Layers and per-visual timeline clips share selection with the Inspector. Position, dimensions, scale, rotation, opacity, stacking, visibility, lock, source and scene-local frame timing are saved with the revision-checked project. JavaScript and CSS animations seek through the existing sandboxed Web layer runtime. AI reference choices are saved separately and do not create visuals; consuming those references in an AI proposal, Manim instances and exporting the edited composition remain future slices.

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
| [PH05-T13 — Start a draft from an article](article-intake/plan.md) | PH05-T12 | Keep the source article alongside a drafted narration and review the scene breakdown. | Complete |
| [PH05-T14 — Start a draft from a Word document](document-intake/plan.md) | PH05-T13 | Extract reviewable body text and keep the original document with the narration draft. | Complete |
| [PH05-T15 — Start a draft from a programming topic](topic-intake/plan.md) | PH05-T12 | Research a topic, review the proposed narration and scenes, and keep the topic and research notes with the draft. | Complete |
| [PH05-T16 — Render one scene from a draft](selective-scene-render/plan.md) | PH05-T12, PH01 Manim adapter | Render a named storyboard scene using its local Manim source and inspect the resulting MP4. | Complete |
| [PH05-T17 — Assemble a storyboard preview](assemble-draft-preview/plan.md) | PH05-T16 | Join scene renders in storyboard order into a frame-accurate preview MP4. | Complete |
| [PH05-T18 — Add narration to a storyboard preview](narrated-draft-preview/plan.md) | PH05-T17 | Play a recorded take at each scene's start and preserve the assembled picture cuts. | Complete |
| [PH05-T19 — Add captions to a narrated preview](draft-preview-captions/plan.md) | PH05-T18 | Place captions on the assembled timeline and publish a matching MP4 and WebVTT. | Complete |
| [PH05-T20 — Review a draft in the local frontend](browser-draft-preview/plan.md) | PH05-T10, PH05-T19 | Play and seek a draft preview and toggle its caption track in the browser. | Complete |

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
3. [Validate the saved pilot project and media](export-validation/plan.md), then export the revision through the [CLI](saved-export/plan.md) or [editor](browser-export/plan.md). Complete for the Database Index pilot. For pre-production drafts, the CLI also supports [rendering a single scene](selective-scene-render/plan.md).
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

## Start a video in the browser

Build and start the local editor, then select **New video** or open `http://127.0.0.1:4173/new-video`. Paste a topic, article, or script. Choose a programming explainer, animated concept, or code walkthrough and create the draft.

Choose the **AI provider** and **Model** when creating a draft, or use **AI generation** to change the selection for an existing draft. The saved selection applies to research, narration scripts, scene planning, and visual source generation.

- **Gemini via Antigravity.** Install Antigravity CLI and run `agy` in a terminal to sign in with Google. Start Video Studio under the same user account. The model picker reads the Gemini models available to that account. Use **Refresh models** if availability changes.
- **Codex.** Install the Codex CLI and run `codex login` to sign in with ChatGPT. Start Video Studio under the same user account. Choose a model from the Codex catalog or leave the picker at **Codex default**. Drafts saved with the former OpenAI API option reopen with the Codex default.

Generation sends the relevant draft content to the selected provider. Script approval still happens in the browser.

Use **Research and suggest direction** to gather sources. Edit the direction, generate or enter a script, and click **Approve script**. **Generate scenes** uses the saved script verbatim. Each scene has editable timing and separate directions for the background, Manim, and live web layers. Save or regenerate a single scene from its card.

Drafts are stored under `.local-render/editor/video-drafts/`. Keep the draft URL to reopen it.

### Generate scene narration

After generating scenes, choose a **Narration voice** and generate an individual take or all missing takes. Preview or download each WAV from its scene card. When the measured take exceeds the scene estimate, edit the estimate before planning the picture render.

The picker offers English Kokoro-82M Heart, Vietnamese VieNeu-TTS v3 Turbo ONNX FP32 Hải Đăng, and Vietnamese ZeroTTS Mai Chi. Install only the engines you need. From the repository root on Windows, with Python 3.12 and FFmpeg available:

```powershell
npm install --prefix .local-render/narrator kokoro-js@1.2.1

py -3.12 -m venv .local-render/narrator/vieneu
& ./.local-render/narrator/vieneu/Scripts/python.exe -m pip install vieneu==3.8.5

py -3.12 -m venv .local-render/narrator/zerotts
& ./.local-render/narrator/zerotts/Scripts/python.exe -m pip install zerotts==0.1.5
```

The first take may download model weights. The Vietnamese adapters use the workspace model cache by default. Set `VIDEO_STUDIO_VIENEU_PYTHON` or `VIDEO_STUDIO_ZEROTTS_PYTHON` to an absolute interpreter path to use a different environment. ZeroTTS also accepts a downloaded model directory through `VIDEO_STUDIO_ZEROTTS_MODEL`.

The takes are stored under `.local-render/editor/video-drafts/<draft-id>/narration/<take-set>/`. For a matching CLI storyboard and rendered scenes, pass the current take folder to `scripts.assemble_draft_preview --narration-dir`.

### Generate and preview scene visuals

Open **Scene visuals** on a saved scene card. Generate or paste source for the background, Manim, and live web layers, then save and render the preview. The preview covers the scene estimate or the measured narration, whichever is longer.

Visual layers start transparent. Leave the background color and HTML blank for a scene with no background layer. The draft MP4 fills any uncovered pixels with its dark export backdrop.

Manim source uses a `DraftScene` class and runs in the local Docker worker at 360 × 640 and 15 fps. Rebuild the worker after this update. The web layers use the local Chrome configuration and accept self-contained HTML, CSS, SVG, and JavaScript. To animate a web layer, implement `window.drawFrame(frame, fps)`. Scene previews stay available after a failed render.

```powershell
docker build -f scripts/hook-worker.Dockerfile -t video-studio-hook:local .
```

### Export the draft MP4

Generate narration and render a current preview for each scene. Select **Export draft MP4** to join the scenes in storyboard order at 360 × 640 and 15 fps. The draft page lists any scenes that still need narration or a current preview. When export finishes, play or download it from the same page. An earlier export remains playable if a new attempt fails or the draft changes during export.

To include captions, open **Scene captions** and add cues or choose **Start from narration**. Edit or split the text and adjust the times in milliseconds relative to that scene. Save the cues before exporting. A captioned export includes a **Download captions** link and a toggleable track in the video player.

## Start a draft from an article

Give Codex a local UTF-8 article and ask it to draft narration and a scene proposal. Review the adapted narration, then initialize the draft with both files.

```powershell
python -m scripts.script_intake init narration.txt proposal.json draft --article article.txt
python -m scripts.script_intake review draft
```

The original article is saved as `draft/source-article.txt`. Scene offsets refer to `draft/narration.txt`.

## Start a draft from a Word document

Read the main body text of a local `.docx` before preparing narration.

```powershell
python -m scripts.script_intake extract-document source.docx
```

After reviewing Codex's adapted narration and scene proposal, initialize and review the draft.

```powershell
python -m scripts.script_intake init narration.txt proposal.json draft --document source.docx
python -m scripts.script_intake review draft
```

The draft keeps the original document as `source-document.docx` and its body text as `source-document.txt`. Scene offsets refer to the reviewed narration.

## Start a draft from a programming topic

Give Codex a programming question. Ask it to research the claims, check a worked example, and prepare `notes.md`, narration, and a scene proposal for review.

```powershell
python -m scripts.script_intake init narration.txt proposal.json draft --topic "How does a hash table resolve collisions?" --research-notes notes.md
python -m scripts.script_intake review draft
```

The draft keeps the topic as `source-topic.txt` and the UTF-8 research notes as `research-notes.md`.

## Render one scene from a draft

Use a scene ID from the draft's `storyboard.json`, a trusted local Manim source file, and its scene class.

```powershell
python -m scripts.render_draft_scene draft opening opening.py Opening
```

The default output is `draft/renders/draft_portrait/scene-opening.mp4`. Use `--profile preview_portrait` or `--profile production_portrait` for a larger render. If FFprobe is outside your PATH, pass `--ffprobe` with the executable path or set `VIDEO_STUDIO_FFPROBE`. The command reports the MP4 path, dimensions, frame rate, and actual duration.

## Assemble a storyboard preview

Render each scene using the same portrait profile, then assemble the picture preview in storyboard order.

```powershell
python -m scripts.assemble_draft_preview draft
```

The default output is `draft/renders/draft_portrait/storyboard-preview.mp4`. The command reports the frame count, duration, and each scene's first output frame. Use `--profile` to select another portrait profile. Use `--ffmpeg` and `--ffprobe` or their `VIDEO_STUDIO_FFMPEG` and `VIDEO_STUDIO_FFPROBE` environment variables if the tools are outside PATH.

## Add narration to a storyboard preview

Place one PCM WAV per scene in a take directory. Name each file `scene-<id>.wav` using its storyboard scene ID.

```powershell
python -m scripts.assemble_draft_preview draft --narration-dir takes
```

The output is `draft/renders/draft_portrait/storyboard-preview-narrated.mp4` by default. Short takes are padded with silence to the next cut. A take longer than its rendered scene is rejected.

## Add captions to a narrated preview

Save a UTF-8 JSON file keyed by storyboard scene ID. Use integer milliseconds relative to that scene's start. For a scene named `opening`, an example is:

```json
{
  "opening": [
    {"start_ms": 0, "end_ms": 900, "text": "Here is the first example."}
  ]
}
```

```powershell
python -m scripts.assemble_draft_preview draft --narration-dir takes --captions cues.json
```

The command reports the narrated MP4 and `captions.vtt` paths in a new preview folder under the selected portrait profile.

## Review the assembled draft in your browser

Pass the folder reported by the assembler to the local editor server.

```powershell
npm run build
node scripts/preview-editor.mjs --draft-preview "<bundle-directory>"
```

Open `http://127.0.0.1:4173/draft-preview` and use the video controls to play, seek, and toggle captions. The server identifies any required file missing from the selected bundle on startup.
