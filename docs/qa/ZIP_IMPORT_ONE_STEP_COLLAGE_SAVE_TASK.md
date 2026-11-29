# TinixPoster — ZIP import → one-step Save As Collage (post-R9 improvement)

**User-approved follow-up, 2026-11-29.** Build this as a separate PR/branch. Do **not** mix with SUBJECT-alpha PR #89 or deploy to production.

## Goal / expected UX

For a **valid TinixPoster v1 material ZIP** (4 PNG + `layout.json`), in the Windows editor:
1. User imports ZIP through the existing Material Sheet dialog.
2. All layers and SUBJECT are applied to the canvas.
3. User clicks **Tệp → Lưu thành mẫu mới** ONCE.
4. The new record is saved as **Cắt dán** in the existing `collage_templates` store and appears in the Cắt dán library, rather than saved as an ordinary template.
5. Save returns ID/version and can be reopened with 6 placeholders, 27 decor layers and one SUBJECT using the original R9 fixture.

No `templates save-collage` CLI, manual data conversion, or second save required. **Do not auto-save on import without a user click.**

## Verified code path (GitHub main)

- `src/components/modules/layout/designBoard/comps/MaterialSheetDialog.vue`: `apply()` emits a payload with `archive: archiveImport.value` after a validated ZIP import.
- The parent editor component consumes that event; find the actual handler, do not assume all material imports are archives.
- `src/utils/tinix/template-save.ts`: `saveAsNewTemplate` calls `newKind()`, which checks `templateSource`, then `dPage.collage`. The former may be stale; the latter is not always stamped when ZIP is imported, causing `normal` classification.
- Existing `postCollage({layout})` talks to `POST /api/tinix/collage-templates`; no new catalog API is required.
- `src/utils/tinix/template-sanitize.ts`: sanitization must continue removing customer photos; each F01–F06 + SUBJECT must be a reusable placeholder. Existing `materialSession` is local-draft-only and is removed during sanitization.

## Implementation / safety constraints

1. When **successfully applying a verified archive ZIP**, explicitly persist a recognizable `collage` kind on the **current editor page** or a well-tested reactive origin marker. Hook into the actual successful `apply` operation; not a filename heuristic, not ZIP selection, and not all manually assembled material pages.
2. Ensure `saveAsNewTemplate()` routes that page to `postCollage` independent of stale template-origin information, without altering behavior when **overwriting** an existing collage/normal template. A standard new/normal design still saves as normal.
3. New page/open different design/reset/apply another normal template must reset or derive the classification correctly, avoiding stale state leaks across tabs. Existing `design-file.applyLayouts` resets `templateSource`; maintain correct behavior with Undo and draft recovery.
4. Save **only once** on a user click. Disable/reject duplicate submissions while busy, and return/show the actual catalog ID and version; do not create two identical records if a user double-clicks or a request retries. Do not overwrite existing catalog **#70**.
5. Preserve content and position of all layers. Sanitize user photos, originals, cutout/repair metadata and session state as today. Preserve the F slots, SUBJECT, and independent decor. Ensure no accidental catalog record after import cancellation / validation failure.
6. Prefer a narrow change + tests rather than a generic save-workflow rewrite. Do not change R9 source ZIPs, catalog #70 v1, Skills, backup/scheduled tasks, tunnel or production.

## Required tests / acceptance

- **Positive UI E2E**: import a *copy* of R9 TinixPoster ZIP via GUI, click Save As New once. Assert response `kind=collage`, new `id` and `version=1`, appears in Cắt dán catalog, reopen is visually consistent. Assert 6 frame placeholders, 27 decor and 1 independent SUBJECT.
- **Isolation**: Save as new should not update catalog #70 or previous normal/collage entry. Existing R9 #70 SHA-256 immutable; rollback any temporary test entries.
- **Negative**: invalid/missing/malformed ZIP does not activate collage mode or create a template; ordinary template save remains normal; cancel and double-click cause no duplicate.
- **Behavior after navigation**: import→save→open a normal page→save; import→Undo→save; reopen older collage and Save/Overwrite; draft recovery; reload page. The type must remain correct.
- **API/CI**: add tests in `scripts/tinix-selftest/` or relevant suite, run TypeScript/lint/build + Windows test + GitHub CI. Capture screenshots and catalog response.
- Output `ZIP_TO_COLLAGE_ONE_STEP_QA.json` (PASS/FAIL/BLOCKED), test log, screenshots, new catalog test ID and cleanup evidence.

## Delivery

Commit code + tests to branch `codex/material-zip-save-as-collage`, then open/update **Draft PR against main**, with risk assessment and repro evidence. Do not merge/deploy automatically. If the existing UI save menu cannot express one-step saving reliably, explain the constraint and propose the smallest UX change.

## Relationship to P2 / PR #89

PR #89 for transparent SUBJECT alpha has an independent 3-path Windows GUI gate. **No change in this branch should depend on PR #89 before it is merged.** Keep independent commits and PRs.

## Reference

R9 catalog template **#70, v1, category Sinh nhật**, verified on Windows per Codex report; use **copies**, never mutate this approved template to test the new flow.
