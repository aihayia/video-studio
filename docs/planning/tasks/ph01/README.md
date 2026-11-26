# PH01 — Foundation and hybrid render PoC

[Implementation roadmap](../../implementation-plan.md)

| Task | Depends on | Acceptance | Status |
|---|---|---|---|
| [PH01-T01 — Audit the local render toolchain](toolchain-audit/plan.md) | — | Check whether the current shell can run the required tools and record the setup gaps. | Complete |
| [PH01-T02 — Set up and smoke-test the render toolchain](toolchain-setup/plan.md) | PH01-T01 | Render a short Manim scene and verify the output with FFmpeg and FFprobe. | Complete |
| [PH01-T03 — Define and verify render profiles](render-profiles/plan.md) | PH01-T02 | Match the five design presets and smoke-render the draft portrait profile. | Complete |
| [PH01-T04 — Add the Manim adapter and engine registry](manim-adapter-registry/plan.md) | PH01-T03 | Resolve Manim through the registry and return inspected render metadata or diagnostics. | Complete |
| [PH01-T05 — Add shared design tokens](design-tokens/plan.md) | PH01-T04 | Match design §7, parse in Python and JavaScript, and verify colors in a Manim render. | Complete |
| [PH01-T06 — Build the hybrid render fixture](hybrid-fixture/plan.md) | PH01-T05 | Compose native and live animation, verify seek and export, and demonstrate artifact reuse. | Complete |

## End-to-end flow

1. Audit and set up the local toolchain. Python, Manim, FFmpeg and FFprobe passed the [smoke test](toolchain-setup/plan.md), including transparent output.
2. Define the [render profiles](render-profiles/plan.md), resolve the [Manim adapter](manim-adapter-registry/plan.md) through the engine registry, and share [design tokens](design-tokens/plan.md) between Python and JavaScript. Complete.
3. Render a [12-second portrait composition](hybrid-fixture/plan.md) with transparent Manim output and live web animation. Complete.
4. Compare random seek, sequential playback and export. Alpha, layer order, transforms and artifact reuse passed the fixture checks. Chromium capture was selected for the local pilot.
