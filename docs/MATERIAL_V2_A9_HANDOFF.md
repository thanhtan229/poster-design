# Material v2 adapter for A9 · design proposal

Keep the existing v1 A9 commands, schemas and five-member handling for historical records. Select the v2 adapter explicitly by format tinix-material/2. No existing review, approval, source, or catalog entry is reclassified in place.

| A9 step | V2 adapter behavior |
| --- | --- |
| Readiness | Validate the existing source contract, canonical composition and all authoritative source hashes. Resolve typography sidecars and record which rasters are canonical. A missing source or unsupported profile blocks the handoff. |
| Prepare | Copy the verified source into a new sandbox. Run the designated Studio v2 exporter and member validator. Run the supported Tinix v2 import/readback check against that exact ZIP. Place the ZIP, manifest, binding and validation reports in the review directory. Keep 01_source_preview.png beside the ZIP. |
| Art Gate | Review the untouched source preview at 25% and native 100%. Bind G1/G2/G3 evidence and browser Draw comparison to the same candidate. Keep art, technical, owner, and catalog states distinct. |
| Owner approval | Use a versioned v2 decision binding with project/revision, source ledger SHA, exact preview SHA, raw review-lock SHA, ZIP SHA, package-member ledger SHA, and renderer/toolchain identity. Record reviewer and literal Owner decision, including timestamp and channel. An existing v1 art decision is source provenance only. |
| Verify and deliver | Verify source, candidate ZIP, every member, preview, renderer, validation and Owner event against the lock. Copy the already reviewed ZIP byte for byte into a new delivery directory. Check whole-ZIP and member SHA after copying. Archive the receipt beside the ZIP. |

The renderer ledger should bind the Studio functions, exporter, Pillow/NumPy/SciPy versions and candidate importer commit. The browser QA receipt records input ZIP SHA, geometry, frame and subject identities, group edit, Save/Reopen and Draw. Archive components are hash-bound separately from the preview and from the editor design.

Any change to source geometry, PNG bytes or preview requires a new lock. Use immutable directory names and atomic promotion. Avoid exporting or recompressing at delivery. For catalog migration, inventory v1 entries with their authoritative editable source first. Export and review v2 candidates beside each source. Keep v1 and original artifacts available until every required new package passes source, art and owner gates. Missing-source entries need an explicit decision, with flattened previews excluded as migration inputs. Application registration and removal of v1 are separate actions.
