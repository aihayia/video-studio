# PH01-T05 — Add shared design tokens

- **Phase** [PH01 — Foundation and hybrid render PoC](../README.md)
- **Authorization** The user asked to continue after the Manim adapter.

The renderer can use named profiles. This task gives native scenes and the future live web runtime one source for the colors, geometry defaults, and typography specified in [design §7](../../../../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.4.md#7-art-direction--design-system).

## 1. Goal and acceptance

Match the colors, geometry values, and typography in §§7.2–7.3. Verify that Python and JavaScript can read identical values, and use the theme in a Manim scene.

## 2. Approach and integration points

Store the values in JSON so both runtimes can use their built-in parsers. Native scenes can apply the colors and geometry values directly. The web runtime can use the color strings and interpret geometry in its own coordinate system.

## 3. Execution steps

1. Transcribe the design values to the shared theme.
2. Compare Python and Node's parsed data against the design.
3. Render a temporary themed scene through the Manim adapter and sample the output colors.

## 4. Files

`configs/themes/default.json` contains the shared theme. This plan and the phase index record verification.

## 5. Exceptions

Font entries describe the intended families and formula renderer. Font availability and web layout will be verified when the hybrid fixture uses them.

## 6. Verification

Parse the file with Python and Node.js. Render a draft portrait scene with the theme's background and primary colors, and inspect decoded RGB pixels at the center and corner.

## 7. Execution results

- Python and Node parsed identical theme data. Colors and geometry matched the Python example in design §7.2, and typography matched §7.3.
- The Manim adapter rendered a draft portrait scene driven by the theme. Both sampled colors were within one RGB value per channel of the configured colors after MP4 encoding.
- Font rendering and browser layout remain for the hybrid fixture.
- The daily branch script refused to switch because the working tree already contained changes. The task files remain uncommitted.
