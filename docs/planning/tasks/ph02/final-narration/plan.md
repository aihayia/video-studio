# PH02-T07 — Final narration and publication review

- **Phase** [PH02 — Database Index pilot](../README.md)
- **Status** Synthetic-voice 1080p review cut exported and technically verified. Listening, phone playback, and publication approval are pending.

The [1080p review cut](../production-review/plan.md) uses a local scratch voice. After being offered a choice of recording or synthetic voice, the user replied “nex.” This was taken as direction to try a locally synthesized replacement.

## 1. Goal and acceptance

Replace the scratch track with an authorized recording. Align captions and animation to that take, review playback on a phone, and export a verified 1080 × 1920 MP4 and matching WebVTT.

## 2. Narration brief

Read the six English lines below in a clear, conversational voice. If convenient, deliver one dry mono WAV per scene at 48 kHz with names `scene-01.wav` through `scene-06.wav`. Leave a little clean room tone before and after each line. The target lengths are guides based on the scratch read. Deliver a natural take if exact timings are difficult.

| Scene | Picture window | Scratch read | Approved line |
|---|---:|---:|---|
| 01 | 0–5 s | 4.019 s | How does a database find one order among millions? |
| 02 | 5–20 s | 12.872 s | Say we want the total for order forty-two. A sequential scan reads through the table and checks each row. It finds our order here, then keeps going to check for other matches. |
| 03 | 20–40 s | 15.862 s | A B-tree index stores ordered keys separately from these rows. Think of it as a tree of pages. The keys at the top tell us which page to try next. At the leaves, the entries point back to rows in the table. |
| 04 | 40–65 s | 20.022 s | Start at the root. Forty-two is between thirty-seven and sixty-five, so follow the middle branch. In that leaf, find forty-two and follow its row reference back to the table. That's where we read the total. The other branches can stay untouched for this lookup. |
| 05 | 65–85 s | 18.337 s | As a table grows, a full scan has more rows to check. For a single key, a B-tree typically adds levels much more slowly. This sketch shows growth. If a query returns many rows, the database may still choose a sequential scan. |
| 06 | 85–90 s | 4.614 s | Faster lookups can cost storage and extra work on writes. |

Say “B-tree” as “bee tree.” Scene 06 has the shortest timing margin. Put the emphasis on “storage” and “writes.”

For the synthetic take, use Kokoro-82M v1.0 with the `af_heart` English voice from `kokoro-js` 1.2.1. The upstream model, ONNX distribution, and npm package identify their licenses as Apache-2.0. The assets are cached locally, and the narration text is synthesized on this machine. [Upstream model](https://huggingface.co/hexgrad/Kokoro-82M) · [ONNX distribution](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) · [Kokoro JS](https://github.com/hexgrad/kokoro/tree/main/kokoro.js)

The cached ONNX model SHA-256 is `fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478`. The packaged `af_heart.bin` SHA-256 is `d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b`.

## 3. Execution steps

1. Generate the take from the approved text and record the model and voice provenance.
2. Check audio quality, measure the phrases, and align the visual beats and captions to the new timing.
3. Export the production cut and compare its frames, streams, and cues against the reviewed edit.
4. Review playback on a phone and record publication approval before publishing.

## 4. Files

Keep local voice recordings and final media under `.local-render/database-index/`. The final export and caption paths will be recorded here after verification.

## 5. Exceptions

A take that overruns its scene may need a new read or a picture timing adjustment. The scratch voice remains the reference for the existing review cut.

## 6. Verification

Compare the read to the approved storyboard, inspect speech and peaks, review all scene cuts and caption starts, then decode the full final MP4 with FFmpeg. On a phone, check the query, the tree keys, the `84.00` result and caption clearance in the intended player.

```powershell
npm install --prefix .local-render/narrator --no-audit --no-fund kokoro-js@1.2.1
node scripts/synthesize-pilot-narration.mjs
& ./.local-render/venv/Scripts/python.exe -B -m scripts.assemble_synthetic_narration
$ffmpeg = (Get-ChildItem .local-render/ffmpeg -Filter ffmpeg.exe -Recurse).FullName
& ./.local-render/venv/Scripts/python.exe -B -m scripts.assemble_synthetic_narration --fit-review --ffmpeg $ffmpeg
& ./.local-render/venv/Scripts/python.exe -B -m scripts.render_pilot_captions --profile production_portrait --synthetic --chrome 'C:/Program Files/Google/Chrome/Application/chrome.exe' --ffmpeg $ffmpeg
```

## 7. Execution results

- Generated all 30 phrases from the approved script. The 90-second `narration-synthetic.wav` is mono 48 kHz PCM with no clipping. `synthetic-cues.json` records the measured placement of all 30 nonoverlapping phrases. Both are under `.local-render/database-index/`.
- Fitted the 30 clips to the existing review cues using pitch-preserving tempo factors of 0.85–1.216. Every clip stays within its cue, and the longest scene-ending hold fell from 8.96 to 5.56 seconds. The fitted files are `narration-synthetic-synced.wav` and `synthetic-cues-synced.json`.
- Exported `database-index-synthetic-1080p-review.mp4` and `database-index-synthetic.vtt`. FFprobe confirmed 1080 × 1920, 30 fps, 2,700 frames, and 90 seconds of video and audio starting at zero. FFmpeg decoded the full file without errors. Video packet hashes and WebVTT bytes match the prior reviewed cut. All 30 decoded AAC phrase regions correlated with the fitted WAV above 0.999. Both Python tests passed.
- Speech quality and pronunciation still require a listening pass. Phone playback and publication approval remain pending. The changes are uncommitted because existing working-tree changes blocked the daily branch switch.
