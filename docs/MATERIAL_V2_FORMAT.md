# Tinix Material v2 · FAMILY-MEMORIES-001 scratch contract

The scratch editor has a dedicated importer for this file-based profile. The ZIP contains a root `manifest.json` with `"format": "tinix-material"` and `"version": 2`. Every other member is a flat, explicitly referenced PNG. The importer checks checksums before it passes assets to the editor.

| Manifest field | Contract |
| --- | --- |
| `page` | The Windows QA profile accepts 1800 × 1800 px and integer DPI. Other page sizes are unsupported. The decoder's safety ceiling is 2048 px per page side. |
| `sourceSha256` | Optional provenance binding to the locked comparison image. The separate source replay supplies the render comparison. |
| `layers[]` | Unique semantic layer ID and integer z-order. Records carry `role`, destination `box`, and `asset` with the exact PNG member name and SHA-256. The importer sorts in increasing z. |
| `box` | Top-left x/y and width/height in native page pixels. The PNG is already positioned and rotated by the locked source renderer, with transparent edges retained. Dimensions must match the box. |
| `frame` | F01–F04. The rim has its own asset. The nested `photo` contains a prepared preview PNG, native box and same-size aperture mask PNG for independent replacement. |
| `subject` | Exactly one SUBJECT with a prepared foreground PNG and a separate `replacementBox` for the editor replacement operation. `SUBJECT-neutral-contact` is an independent material immediately available below it in z-order. |
| `typography` | Only D01 and D02. Each has `ink.id`, a SHA-bound `ink.source` preserving native ink, and a SHA-bound prepared transparent placement in `asset`. `ink.target` uses the original center coordinates, pre-rotation width/height and clockwise angle. The editor uses one `w-group` per ID with its PNG as the child. Moving a group moves the entire ink silhouette, including accents. Text editing remains upstream. |
| `lockedInputs[]` | Optional archive records carrying original source byte identity. Each has its own ID, flat PNG member name and SHA-256. The source-type PNGs can remain RGB or RGBA. Frame and subject records also permit one optional `original` reference each. |

The profile accepts one full-page background, four frames, one subject, two typography groups, and independently addressable material layers. Renderable PNGs use non-interlaced RGBA8. A material or hollow frame must have one significant alpha region, using the Candidate importer threshold of alpha ≥4 and a minimum component area of 16 pixels with 8-neighbor connectivity. The typed D01/D02 ink assets accept disjoint components. The importer checks the prepared ink bounds against the declared rotated target. Source replay verifies the exact ink derivation independently.

The ZIP reader reuses Candidate decompression and CRC verification with the scratch profile's budgets. It rejects version mismatches, malformed layer and asset records, unresolved or extra members, incompatible role fields, duplicate orders, ID collisions, out-of-page bounds, SHA-256 mismatches, and invalid PNGs. Import processes assets sequentially and caps ZIP size, member size, metadata size and decoded pixel dimensions. The v1 importer continues to use its original four PNGs and `layout.json` contract. `tinix-design/2` remains the editor's local Save/Reopen format.

The dedicated **Nhập vật liệu v2** button is available when the build opts in with `VITE_ENABLE_MATERIAL_V2=true`. Standard v1 imports still go through **Nhập bộ vật liệu**. The locked family fixture stays outside the source checkout. A9 supports its existing v1 locking and export flow. The v2 QA build has no A9 integration.

The v2-only module directory contains the bounded ZIP reader, PNG scanline reader, and their CRC and deflate helpers from Candidate 03. The v1 importer continues to use its existing ZIP reader and atlas limits.
