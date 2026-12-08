# Tinix Material v2

The dedicated importer accepts a ZIP with a root `manifest.json` declaring `"format": "tinix-material"` and `"version": 2`. Every other member is a flat, explicitly referenced PNG. The importer checks checksums before it passes assets to the editor. The locked Family Memories v2 manifest remains valid without modification.

| Manifest field | Contract |
| --- | --- |
| `page` | Integer width and height from 1 to 2048 px independently and integer DPI from 36 to 1200. No aspect-ratio or frame-count preset is required. |
| `sourceSha256` | Optional provenance binding to the locked comparison image. The separate source replay supplies the render comparison. |
| `layers[]` | Unique semantic layer ID and integer z-order. Records carry `role`, destination `box`, and `asset` with the exact PNG member name and SHA-256. The importer sorts in increasing z. |
| `box` | Top-left x/y and width/height in native page pixels. The PNG is already positioned and rotated by the locked source renderer, with transparent edges retained. Dimensions must match the box. |
| `frame` | The rim has its own asset. The nested `photo` contains a prepared preview PNG, native box, same-size alpha mask, and optional original PNG reference. The editor photo slot is independent of the rim. |
| `subject` | Optional single slot with a prepared foreground PNG and rectangular `replacementBox`. Legacy `borderMm` in 0–15 mm preserves the solid white replacement border and defaults to 0. |
| `subjectBorder` | Optional on the SUBJECT. Requires `style` (`none`, `solid` or `cotton`), `mm` (0–15, with 0 reserved for `none`) and `color` (#RRGGBB). If both width fields are present, they must agree. The preset applies when replacing the image. The sample uses its prepared PNG. |
| `subjectSampleOf` | Optional on material and typography. Its value is the ID of the SUBJECT whose prepared image owns this layer. A printed layer must be raised and share the SUBJECT print unit. A contact shadow can use `previewOnly: true`. Replacement hides these layers across editor, Draw and production. Undo restores their visibility with the prepared image. |
| `typography` | A unique `ink.id`, SHA-bound original `ink.source` and prepared RGBA placement. `ink.target` stores the authored center (which can be fractional), pre-rotation dimensions and clockwise angle. Each group maps to the existing `w-group` with one RGBA child, preserving all glyph islands. Authored text and independent font runs remain editable upstream. |
| `printRole` | Optional `base` or `raised`. The exporter preserves source studio cut-piece semantics as metadata. The print planner consumes this role. |
| `liveText` | Optional on typography. Import uses an editable text widget with plain text, a locally installed font identified by family and file SHA-256, editor type size/weight/line height/alignment/color, and layer rotation in degrees. `left`, `top`, `width`, `height` may be fractional; their enclosing integer rectangle is the layer box. The existing independent raster fallback remains required. |
| `liveText.fontStyle` | Optional CSS style, `normal`, `italic`, or `oblique <angle>deg`. Oblique uses a signed or unsigned decimal within −90° to +90° inclusive. Omission inherits editor `normal`. `liveText.rotate` rotates the entire text layer independently. |
| `printGroup` | Optional 1–80 character ASCII identifier (letters, digits, underscore, hyphen). Layers sharing the ID form a single print unit. Drawing order and independent editing are retained. Background and preview-only rows cannot join groups. |
| `cutOuterOnly` | Optional JSON boolean on printable layers. A raised physical unit uses outer-only contours if any of its roots declares `true`. Explicit `false` and omission leave the usual contour behavior unless another root of that unit enables it. |
| `mounted-photo`, `previewOnly` | A mounted photo has a lower-z `backingId` with an enclosing material box and an independent `photoMask` matching the photo box. The explicit `printGroup` places the photo, backing and other layers on the same physical piece. A material marked `previewOnly: true` remains in Draw and is excluded from the base and cut sheets. |
| `original`, `lockedInputs[]` | Optional exact source PNGs with SHA-256. Original photos can be RGB. The editor embeds only display and mask PNGs. The Studio source remains the place to edit original layers and re-export. |

The profile requires one full-page background at the lowest z and accepts any combination of frames, materials, and typography that fits the resource budget. At most one subject is supported. IDs, group IDs, generated widget IDs and z-order values must be unambiguous. Renderable PNGs use non-interlaced RGBA8. A material or frame must have one significant alpha region, using alpha ≥4 and a minimum component area of 16 pixels with 8-neighbor connectivity. Typography may have one or several alpha regions. The importer checks prepared ink bounds against the declared rotated target. Source replay separately verifies the render.

Budget limits remain 96 MiB for archive and expanded payload, 96 members, 24 MiB per PNG, 64 KiB each for ZIP directory and manifest, 4,194,304 pixels per image, and 50,331,648 pixels across PNGs. These are safety limits, not a minimum set of layers. The importer rejects malformed version, paths, geometry, CRC and SHA before opening the editor. The v1 importer continues to use its original four PNGs and `layout.json`. `tinix-design/2` remains the local Save/Reopen format.

The minimum TinixPoster application build for the three new fields is **2.0.1-material-v2-qa.1**. Earlier strict v2 readers reject the added keys. Older packages without the fields still read on the candidate.

The dedicated **Nhập vật liệu v2** button is available when the build opts in with `VITE_ENABLE_MATERIAL_V2=true`. Standard v1 imports retain their existing entry point. A9 retains its current v1 flow in this candidate.

The v2-only module directory contains the bounded ZIP reader, PNG scanline reader, and their CRC and deflate helpers from Candidate 03. The v1 importer continues to use its existing ZIP reader and atlas limits.

## Export from Studio

```text
python scripts/export-material-v2.py path/to/composition.json --studio-scripts path/to/studio/scripts --out new-review-dir --reference path/to/locked-preview.png --typography-adapter path/to/typography-adapter.json
```

The exporter copies optional `liveText`, `printGroup`, `cutOuterOnly`, `previewOnly`, `subjectBorder` and `subjectSampleOf` declarations from the corresponding Studio records into the manifest after validating them. Mark live text records as typography through the existing typography code options and supply an independent ink asset. The export preview and ZIP replay compare the prepared raster assets. The editor loads and renders the live font.

The exporter uses independent Studio assets, its source projection and aperture code, and never reads a flattened preview to build layers. Optional references are comparison-only. `--typography-adapter` binds canonical geometry and asset SHA. `--typography-provenance` reads explicit decoration codes from an earlier source record while keeping the authoritative canonical raster, and `--typography-code` tags an explicitly reviewed decoration. Output includes the material ZIP, separate source preview, manifest, validator receipt and source binding. The reference and source render must be pixel-identical when a reference is supplied. The validator verifies ZIP CRC, member hashes, resource bounds, and a replay from individual members.

Placement is baked once per individual RGBA, with a separate alpha mask and photo slot. Future replacement crops into the frozen mask and can fit within the native prepared box. The source geometry stays in the source binding. Authored raster cut pieces and text are movable/editable as their original semantic objects, while glyph and material internals remain upstream. A rotated SUBJECT replacement anchor is an explicit exporter limitation. See the A9 handoff proposal for same-byte delivery and migration gates.

## Prepare assets from a saved editor design

For a single-page editor project, build the frontend and extract `design.json` from the saved `.tinix.zip` into a scratch directory. Then run the sampler using the same Chromium as Windows QA.

```text
node scripts/tinix-sample-draw-layers.mjs path/to/design.json path/to/new-sampled-assets
```

The sampler runs the built Draw page locally at 1× on transparent backing. It keeps PNG bytes already at placement size. It captures scaled or clipped PNGs one layer at a time, and captures a mounted photo's mask separately so the photo can still be replaced in the editor. This profile supports embedded static fill/cover images with unchanged image transforms and untransformed parent groups. Text stays live in the Material manifest and follows the existing ink fallback contract.

The sampler supplies the placement boxes and SHA-256 values in `sampling.json`. Use these PNGs as prepared assets in the Material v2 package and retain the sampling receipt with QA evidence. Compare the resulting Draw and final SVG against the approved artifacts after import and Save/Reopen.
