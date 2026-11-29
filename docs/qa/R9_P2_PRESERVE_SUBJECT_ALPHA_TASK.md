# P2 – Preserve alpha of already-transparent SUBJECT PNG

**Context:** R9 GUI Windows QA passed 7/7 on isolated QA port 7193. Transparent SUBJECT input was unexpectedly re-segmented; BiRefNet missing, U²-Net fallback used. Visual output passed but original alpha pixels were not compared. No production release authorized.

**Root-cause candidate:** `src/utils/tinix/subject-fill.ts` function `cutout(url)` creates a JPEG-typed `File` from any image blob and unconditionally invokes BiRefNet or U²-Net. Preserve transparent images before segmentation.

**Implementation acceptance:**

1. Decode source pixels; detect **meaningful alpha in PNG** rather than trusting file name/MIME. For already-transparent PNG skip both segmenters entirely, retain RGBA pixels and alpha. Opaque PNG/JPEG take existing segmentation route.
2. `trimAlpha` may crop transparent padding, but pixels inside the retained bounding box must match original source RGBA exactly. Do not re-segment, threshold/feather, or recolor the mask. Existing sticker white border applied afterward as before.
3. Preserve `subjectFrame`, drag/drop, replace, auto-apply, Undo; no changes to unrelated photo slots F01–F06.
4. Tests: soft alpha hair, transparent internal holes, semitransparent boundaries, opaque PNG, JPEG, misdeclared MIME, missing BiRefNet, no segmentation invoked for pre-transparent sources, pixel identity after trim. Prefer isolated fixtures and Windows GUI smoke if available.
5. Commit code+tests to THIS branch and open PR against main. Document evidence and test results; do **not** merge or deploy without approval. R9 Master and TinixPoster ZIPs remain byte-unchanged.

**Parallel app catalog task:** User also approved registration of `Ngày vui của bé R9` into actual TinixPoster collage templates. That requires app UI/SQLite access; this branch should NOT change catalog or seed files. On Windows, first check for duplicate R9 then save a single new catalog entry via app's supported UI, obtain ID/version, read back and reopen; report success or blocker. Importing a source ZIP into a material draft does NOT automatically create a catalog entry. Preserve both source ZIP SHA-256. No production deployment.

### R9 hashes
- TinixPoster ZIP: `f0c834b32f8b01dd73627297537ad914d639ea5fbedc0c3b65b3e7034125f9ad`
- Master ZIP: `4dbf53c9d8fb274eaadcb880d6474d5da943875a8456b0bcfe8a23a29da94654`
- GUI evidence ZIP: `20d166f06b5b014a31d57b09b42ac0ed349f790e74769c7355ffe826411767f0`

GitHub Issues is disabled in this repository (410), so this is an issue-equivalent branch task file.
