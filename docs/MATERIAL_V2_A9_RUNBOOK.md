# A9 Material v2 candidate

This branch adds the standalone Builder candidate entry point `scripts/a9-material-v2.py` on top of Universal Foundation. Run it in a separate candidate checkout. The installed Builder v1 and the installed Studio stay available for existing work. The v2 adapter uses the reviewed Foundation exporter and calls Studio's existing geometry and typography code read-only.

## Readiness and Prepare

1. Create a private source directory and a `stb-a9-v2-source/1` contract. It contains `project_id`, `revision`, relative `composition` and `reference` paths, a `typography` record, and `files`, keyed by relative path with `sha256` and provenance per file. Declare the canonical composition, all used assets, reference-only preview and relevant proof sources. The preview is used only for comparison.
2. For unchanged typography use `typography.mode: "adapter"`, set its relative `path` and list any additional evidence. For older sidecar assets superseded by a verified canonical catalog source, use `mode: "canonical-provenance"`. Supply the production provenance path, inherited sidecar in `evidence`, and `canonical_bindings` keyed by decoration code with exact `asset`, `target`, `z`, `sha256` and `authority`. The checker validates the historical sidecar separately. The canonical bytes and positions drive export. For pages with no type evidence use an explicit `mode: "none"`.
3. Bind a `stb-a9-v2-toolchain/1` JSON from the trusted checkout. Record `adapter_sha256`, `exporter_sha256`, `studio_root`, a `studio_sha256` mapping for `tinixposter_v1.py`, `atlas_lossless.py`, `tinix_import_preflight.py`, `check_adapter.py`, and `runtime` versions for `python`, `Pillow`, `numpy`, `scipy` and `cv2`. Include `importer_commit` and `import_receipt_sha256` from the verified browser runner. Store the toolchain in the private handoff. Direct all output to a fresh directory outside the source, review records and protected catalog roots.

   When Builder and Studio are delivered as separate Skill directories, set `studio_root` to the explicitly materialized Studio scripts directory and `exporter_path` to `export-material-v2.py` relative to that directory. A9 resolves and checks the exporter there before execution. For the application repository checkout, omitting this field keeps the co-located exporter behavior of earlier review locks.

```text
python scripts/a9-material-v2.py readiness --source-root SOURCE --source-contract SOURCE_CONTRACT --toolchain TOOLCHAIN
python scripts/a9-material-v2.py prepare --source-root SOURCE --source-contract SOURCE_CONTRACT --toolchain TOOLCHAIN --import-receipt BROWSER_QA_JSON --import-case CASE_KEY --out REVIEW
python scripts/a9-material-v2.py verify-lock --review-dir REVIEW
```

Prepare exports from a SHA-verified snapshot, compares the source render with the locked reference, checks exact ZIP and each member, and checks the browser receipt's ZIP SHA, geometry, slot and group identity and Draw SHA. The receipt is a keyed JSON such as Foundation BROWSER_QA.json. A prior receipt may be reused only for the exact same ZIP and reviewed importer. For a new ZIP, run the importer against a technical export first, then pass its receipt to A9. The adapter repeats the export deterministically and refuses a different SHA. Use optional `--native-box LEFT TOP RIGHT BOTTOM` for the reviewed crop and repeat `--protected-root PATH` to protect external roots.

## Art Gate, Owner decision and delivery

Create `stb-a9-v2-art-review/1` outside the review folder with `reviewer`, exact `binding` from `decision-binding.json`, and `gates` keyed G1/G2/G3. Each gate records `status`, `observation` and a hash map `evidence`. Mandatory paths are `evidence/preview-25.png`, `evidence/native-100.png` and `kit/source-binding.json` respectively. Use the rendered crop and scope to report what was actually inspected. A new preview, source, renderer, member set or ZIP needs a new lock.

After a real Owner decision on this review binding, the operator records `stb-a9-v2-owner-decision/1` with `decision: "ACCEPT_V2"`, `simulated: false`, the entire `binding`, `art_review_sha256`, the literal `owner_message`, and `owner_evidence` as relative `path` and `sha256` of a distinct event record beside the decision. The `provenance` fields are `event_id`, `channel`, `recorded_by`, timezone-bearing `recorded_at` and `owner_reference`. This preserves operator-attested evidence. The CLI checks byte bindings and does not independently authenticate Owner identity.

```text
python scripts/a9-material-v2.py verify --review-dir REVIEW --art-review ART --owner-decision DECISION
python scripts/a9-material-v2.py deliver --review-dir REVIEW --art-review ART --owner-decision DECISION --out NEW_DELIVERY
```

Delivery verifies sources, tools, locked artifacts, evidence, SHA of the whole ZIP and all members. It copies the ZIP byte for byte, reads it back, rechecks the lock and decisions, and publishes into a new directory. It does not call the exporter. Simulated records use a different schema and require `--test-only`, with a `_TEST_ONLY.zip` marker and a test-only receipt. A v1 decision and a simulated v2 decision are both rejected during real delivery.

## Integration and catalog

Review Foundation and this standalone adapter as a stacked change. Keep A9 v1 as the route for existing records. After an explicit approval to activate v2 in Builder, route v2 source contracts to this entry point. Keep the code review source-only. For catalog migration, map authoritative source and approval records, mark missing sources and unsupported profiles, prepare a new v2 lock per eligible source, and collect fresh approvals for the exact packages. Preserve v1 reads until all required conversions are verified and the Owner authorizes retirement.

The current page limit is 2048 px per edge. Keep the existing ZIP and decoder budgets. Rotated SUBJECT replacement boxes are unsupported. Glyph content remains upstream. Physical printing, low-memory operation and native File System Access still require acceptance.
