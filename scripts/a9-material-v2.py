"""A9 readiness, review freeze and same-byte delivery for tinix-material/2."""

import argparse
from datetime import datetime
from hashlib import file_digest
from importlib.metadata import version
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import cv2
from PIL import Image

FORMAT = "tinix-material/2"
EXPORTER = Path(__file__).resolve().with_name("export-material-v2.py")
STUDIO = ("tinixposter_v1.py", "atlas_lossless.py", "tinix_import_preflight.py", "check_adapter.py")
ZIP_NAME = "TinixPoster_material_v2.zip"
GATES = {"G1": "evidence/preview-25.png", "G2": "evidence/native-100.png", "G3": "kit/source-binding.json"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(path):
    with path.open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")


def under(root, name):
    require(isinstance(name, str) and bool(name), "Path must be a relative filename")
    rel = PurePosixPath(name)
    require(chr(92) not in name and ":" not in name and
            not rel.is_absolute() and ".." not in rel.parts and rel.as_posix() == name, "Unsafe path: " + str(name))
    result = (root / rel).resolve()
    require(result.is_relative_to(root.resolve()) and result.is_file(), "Missing or unsafe file: " + name)
    return result


def assert_sha(path, expected):
    require(isinstance(expected, str) and re.fullmatch(r"[0-9a-f]{64}", expected) and
            sha(path) == expected, f"SHA-256 mismatch: {path.name}")


def run(args):
    result = subprocess.run([sys.executable, *map(str, args)], capture_output=True, text=True,
                            encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8",
                                                  "PYTHONDONTWRITEBYTECODE": "1"})
    require(result.returncode == 0, f"{Path(args[0]).name} failed: {(result.stderr or result.stdout).strip()}")
    return result.stdout


def check_toolchain(path):
    toolchain = read(path)
    require(toolchain["schema"] == "stb-a9-v2-toolchain/1", "Wrong toolchain schema")
    require(re.fullmatch(r"[0-9a-f]{40}", toolchain["importer_commit"]), "Missing importer commit")
    assert_sha(Path(__file__), toolchain["adapter_sha256"])
    studio = Path(toolchain["studio_root"]).resolve()
    exporter = under(studio, toolchain["exporter_path"]) if "exporter_path" in toolchain else EXPORTER
    assert_sha(exporter, toolchain["exporter_sha256"])
    require(set(toolchain["studio_sha256"]) == set(STUDIO), "Incomplete Studio renderer ledger")
    for name, digest in toolchain["studio_sha256"].items():
        assert_sha(under(studio, name), digest)
    wheels = ("Pillow", "numpy", "scipy")
    runtime = {"python": platform.python_version(), "cv2": cv2.__version__, **{name: version(name) for name in wheels}}
    require(toolchain["runtime"] == runtime, "Renderer runtime differs from toolchain lock")
    return toolchain, studio, exporter


def source_ledger(root, contract):
    require(contract["schema"] == "stb-a9-v2-source/1", "Wrong source-contract schema")
    for key in ("project_id", "revision"):
        require(isinstance(contract[key], str) and contract[key].strip(), "Missing " + key)
    files = contract["files"]
    require(isinstance(files, dict) and files, "Missing source ledger")
    for name, record in files.items():
        require(isinstance(record.get("provenance"), str) and record["provenance"].strip(), "Missing provenance: " + name)
        assert_sha(under(root, name), record["sha256"])
    return files


def source_file(root, files, relative):
    require(relative in files, "Source file is not bound: " + relative)
    return under(root, relative)


def inspect_source(root, contract, studio):
    files = source_ledger(root, contract)
    comp = source_file(root, files, contract["composition"])
    reference = source_file(root, files, contract["reference"])
    cfg = read(comp)
    width, height = (cfg["page"][key] for key in ("width", "height"))
    dpi = cfg["print"]["dpi"]
    require(all(type(value) is int and 1 <= value <= 2048 for value in (width, height)),
            "Unsupported page: current side ceiling is 2048 px")
    require(type(dpi) is int and 36 <= dpi <= 1200, "Unsupported DPI")
    with Image.open(reference) as image:
        require(image.size == (width, height), "Reference and composition dimensions differ")
    decorations = {entry["code"]: entry for entry in cfg.get("decorations", [])}
    rows = [*cfg["frames"], *cfg.get("decorations", [])]
    subject = cfg.get("subject")
    if subject:
        require(subject["target"]["angle"] == 0, "Rotated SUBJECT replacement box is unsupported")
        rows.append(subject)
    keys = [row["z"] for row in rows]
    require(all(type(z) is int for z in keys) and len(keys) == len(set(keys)), "Invalid layer z-order")

    def asset(name):
        path = under(comp.parent, name)
        return source_file(root, files, path.relative_to(root).as_posix())

    asset(cfg["background"])
    for row in rows:
        asset(row["asset"])
    for frame in cfg["frames"]:
        asset(frame["photo"])
    typography = contract["typography"]
    mode = typography["mode"]
    evidence = [source_file(root, files, name) for name in typography.get("evidence", [])]
    codes = []
    exporter_args = []
    if mode == "adapter":
        sidecar = source_file(root, files, typography["path"])
        checked = json.loads(run([studio / "check_adapter.py", sidecar]))
        require(checked["status"] == "PASS_LOCAL_CONTRACT_ONLY", "Typography checker rejected sidecar")
        pieces = read(sidecar)["pieces"]
        for piece in pieces:
            code = piece["d_layer"]
            require(code in decorations, "Typography decoration missing: " + code)
            row = decorations[code]
            assert_sha(asset(row["asset"]), piece["asset_sha256"])
            require((row["target"], row["z"]) == (piece["target"], piece["z"]), "Typography geometry differs: " + code)
            codes.append(code)
        exporter_args = ["--typography-adapter", sidecar]
    elif mode == "canonical-provenance":
        provenance = source_file(root, files, typography["path"])
        proof = read(provenance)
        codes = list(proof["adapter_groups"].values())
        upstream = {}
        for item in evidence:
            if item.suffix == ".json":
                linked = read(item)
                if linked.get("schema") == "typography-source-adapter/1":
                    checked = json.loads(run([studio / "check_adapter.py", item]))
                    require(checked["status"] == "PASS_LOCAL_CONTRACT_ONLY", "Upstream typography sidecar rejected")
                    upstream.update({piece["d_layer"]: piece for piece in linked["pieces"]})
        require(set(codes) == set(upstream), "Upstream typography sidecar does not bind the canonical group inventory")
        canonical = typography["canonical_bindings"]
        require(set(canonical) == set(codes), "Incomplete authoritative typography binding")
        for code in codes:
            row, binding = decorations[code], canonical[code]
            assert_sha(asset(row["asset"]), binding["sha256"])
            require((row["asset"], row["target"], row["z"]) == (binding["asset"], binding["target"], binding["z"])
                    and binding["authority"].strip(),
                    "Canonical typography binding differs: " + code)
        exporter_args = ["--typography-provenance", provenance]
    else:
        require(mode == "none" and "path" not in typography, "Unsupported typography mode")
    require(len(codes) == len(set(codes)), "Duplicate typography group")
    for item in evidence:
        if item.suffix == ".json":
            exporter_args.extend(["--provenance", item])
    facts = {"page": {"width": width, "height": height, "dpi": dpi},
             "frames": [row["code"] for row in sorted(cfg["frames"], key=lambda row: row["z"])],
             "subject": bool(subject), "typography_groups": sorted(codes), "typography_mode": mode,
             "canonical_sha256": sha(comp), "locked_reference_sha256": sha(reference)}
    return facts, comp, reference, exporter_args


def copy_source(root, contract, destination):
    destination.mkdir()
    for name, entry in source_ledger(root, contract).items():
        out = destination / name
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(under(root, name), out)
        assert_sha(out, entry["sha256"])


def member_readback(archive, expected, manifest_path):
    with ZipFile(archive) as packed:
        entries = packed.infolist()
        require(len(entries) == len(expected) <= 96 and packed.testzip() is None, "Invalid ZIP member count or CRC")
        require({item.filename for item in entries} == set(expected), "ZIP member set differs")
        for item in entries:
            require(item.filename == "manifest.json" or re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,78}\.png", item.filename),
                    "Unexpected ZIP member name")
            with packed.open(item) as stream:
                require(file_digest(stream, "sha256").hexdigest() == expected[item.filename],
                        "ZIP member SHA differs: " + item.filename)
        require(packed.read("manifest.json") == manifest_path.read_bytes(), "External manifest differs from ZIP")


def receipt_check(record, facts, manifest, archive_sha):
    require(record["sha256"] == archive_sha and record["geometry"] == facts["page"], "Browser receipt bound to a different ZIP or page")
    slots = [code + "-photo" for code in facts["frames"]] + (["SUBJECT"] if facts["subject"] else [])
    require(sorted(record["slots"]) == sorted(slots) and sorted(record["groups"]) == facts["typography_groups"],
            "Browser receipt slot/group identities differ")
    require(record["preparedPngGeometryAndZ"] == "PASS" and re.fullmatch(r"[0-9a-f]{64}", record["lockedDraw"]),
            "Browser receipt lacks geometry/hash verification")
    require(manifest["format"] == "tinix-material" and manifest["version"] == 2 and manifest["page"] == facts["page"],
            "Exported manifest disagrees with readiness")
    require(manifest["sourceSha256"] == facts["canonical_sha256"], "Exported manifest source SHA differs")


def fresh_target(path, *protected):
    out = path.resolve()
    require(out.parent.is_dir() and not out.exists(), "Use a new destination under an existing parent")
    require(not any(out.is_relative_to(parent.resolve()) for parent in protected), "Destination overlaps protected input")
    return out


def prepare(args):
    root = args.source_root.resolve()
    target = fresh_target(args.out, root, *(args.protected_root or []))
    contract = read(args.source_contract)
    tools, studio, exporter = check_toolchain(args.toolchain)
    with TemporaryDirectory(dir=target.parent, prefix=".a9-v2-") as temp:
        review = Path(temp) / "review"
        review.mkdir()
        copy_source(root, contract, review / "source")
        facts, comp, reference, flags = inspect_source(review / "source", contract, studio)
        kit = review / "kit"
        run([exporter, comp, "--studio-scripts", studio, "--out", kit, "--reference", reference, *flags])
        manifest = read(kit / "manifest.json")
        binding = read(kit / "source-binding.json")
        report = read(kit / "validate.json")
        archive_sha = sha(kit / ZIP_NAME)
        preview = kit / "01_source_preview.png"
        require(binding["archive_sha256"] == archive_sha and binding["source_preview_sha256"] == sha(preview)
                and binding["renderer"]["studio_sha256"] == tools["studio_sha256"]["tinixposter_v1.py"]
                and binding["renderer"]["exporter_sha256"] == tools["exporter_sha256"],
                "Exporter receipt binding differs")
        require(report["status"] == "PASS" and report["locked_preview_different_pixels"] == 0
                and report["source_vs_archive_different_pixels"] == 0 and report["frames"] == facts["frames"]
                and report["subject"] == facts["subject"] and report["typography_groups"] == facts["typography_groups"],
                "Invalid Studio validate receipt")
        member_readback(kit / ZIP_NAME, binding["members_sha256"], kit / "manifest.json")
        assert_sha(args.import_receipt, tools["import_receipt_sha256"])
        receipt = read(args.import_receipt)[args.import_case]
        receipt_check(receipt, facts, manifest, archive_sha)
        shutil.copyfile(args.source_contract, review / "source-contract.json")
        shutil.copyfile(args.toolchain, review / "toolchain.json")
        write(review / "member-ledger.json", binding["members_sha256"])
        write(review / "source-ledger.json", contract["files"])
        write(review / "import-receipt.json", receipt)
        write(review / "readiness.json", facts)
        (review / "evidence").mkdir()
        with Image.open(preview) as image:
            w, h = image.size
            image.resize((round(w/4), round(h/4)), Image.Resampling.LANCZOS).save(review / GATES["G1"])
            x, y, r, b = args.native_box or [w//4, h//4, w*3//4, h*3//4]
            require(0 <= x < r <= w and 0 <= y < b <= h, "Invalid native crop bounds")
            image.crop((x, y, r, b)).save(review / GATES["G2"])
        artifacts = {path.relative_to(review).as_posix(): sha(path) for path in review.rglob("*")
                     if path.is_file() and not path.is_relative_to(review / "source")}
        lock = {"schema": "stb-a9-v2-review-lock/1", "format": FORMAT, "project_id": contract["project_id"],
                "revision": contract["revision"], "source_root": str(root), "owner_status": "PENDING_OWNER",
                "native_box": [x,y,r,b], "artifacts": artifacts}
        write(review / "review-lock.json", lock)
        write(review / "decision-binding.json", decision_binding(review, lock))
        verify_lock(review)
        review.rename(target)
    print(str(target / "decision-binding.json"))


def decision_binding(review, lock):
    hashes = lock["artifacts"]
    return {"format": FORMAT, "project_id": lock["project_id"], "revision": lock["revision"],
            "source_sha256": hashes["source-ledger.json"], "canonical_sha256": read(review / "readiness.json")["canonical_sha256"],
            "preview_sha256": hashes["kit/01_source_preview.png"], "archive_sha256": hashes["kit/" + ZIP_NAME],
            "member_ledger_sha256": hashes["member-ledger.json"], "renderer_sha256": hashes["toolchain.json"],
            "review_lock_sha256": sha(review / "review-lock.json")}


def verify_lock(review):
    lock = read(review / "review-lock.json")
    require(lock["schema"] == "stb-a9-v2-review-lock/1" and lock["format"] == FORMAT, "Invalid review lock schema")
    for name, digest in lock["artifacts"].items():
        assert_sha(under(review, name), digest)
    contract = read(review / "source-contract.json")
    require((contract["project_id"], contract["revision"]) == (lock["project_id"], lock["revision"]),
            "Source project/revision differs from lock")
    require(read(review / "source-ledger.json") == contract["files"], "Source ledger differs")
    source_ledger(review / "source", contract)
    source_ledger(Path(lock["source_root"]), contract)
    check_toolchain(review / "toolchain.json")
    binding = decision_binding(review, lock)
    require(read(review / "decision-binding.json") == binding, "Decision binding differs")
    kit = review / "kit"
    ledger = read(review / "member-ledger.json")
    member_readback(kit / ZIP_NAME, ledger, kit / "manifest.json")
    return lock, binding, ledger


def approved(args, review):
    lock, binding, ledger = verify_lock(review)
    art = read(args.art_review)
    require(art["schema"] == "stb-a9-v2-art-review/1" and art["binding"] == binding and art["reviewer"].strip(),
            "Art review is not bound")
    require(set(art["gates"]) == set(GATES), "Missing Art Gate checks")
    for key, evidence in GATES.items():
        gate = art["gates"][key]
        require(gate["status"] == "PASS" and gate["observation"].strip(), "Art Gate blocked: " + key)
        require(gate["evidence"][evidence] == lock["artifacts"][evidence], "Gate evidence differs: " + key)
    owner = read(args.owner_decision)
    schema = "stb-a9-v2-test-owner-decision/1" if args.test_only else "stb-a9-v2-owner-decision/1"
    require(owner["schema"] == schema and owner["decision"] == "ACCEPT_V2" and owner["binding"] == binding,
            "Owner decision type or binding differs from this review")
    require(owner.get("simulated") is args.test_only, "Simulation mode differs")
    assert_sha(args.art_review, owner["art_review_sha256"])
    event = owner["provenance"]
    require(all(isinstance(event.get(k), str) and event[k].strip() for k in
                ("event_id", "channel", "recorded_by", "recorded_at", "owner_reference")), "Incomplete Owner provenance")
    stamp = datetime.fromisoformat(event["recorded_at"].replace("Z", "+00:00"))
    require(stamp.tzinfo is not None, "Owner timestamp requires timezone")
    evidence = under(args.owner_decision.parent.resolve(), owner["owner_evidence"]["path"])
    require(evidence not in [args.owner_decision.resolve(), args.art_review.resolve()], "Owner evidence must be distinct")
    assert_sha(evidence, owner["owner_evidence"]["sha256"])
    require(owner["owner_message"].strip() and owner["owner_message"] in evidence.read_text(encoding="utf-8-sig"),
            "Owner evidence lacks the literal decision")
    return binding, ledger


def deliver(args, review):
    binding, ledger = approved(args, review)
    lock = read(review / "review-lock.json")
    target = fresh_target(args.out, review, Path(lock["source_root"]), args.art_review.parent,
                          args.owner_decision.parent, *(args.protected_root or []))
    with TemporaryDirectory(dir=target.parent, prefix=".a9-v2-deliver-") as temp:
        result = Path(temp) / "delivery"
        result.mkdir()
        filename = "TinixPoster_material_v2_TEST_ONLY.zip" if args.test_only else ZIP_NAME
        copy = result / filename
        shutil.copyfile(review / "kit" / ZIP_NAME, copy)
        assert_sha(copy, binding["archive_sha256"])
        member_readback(copy, ledger, review / "kit/manifest.json")
        rechecked, _ = approved(args, review)
        require(rechecked == binding, "Review or decision changed during delivery")
        write(result / "delivery.json", {"schema": "stb-a9-v2-delivery/1", "format": FORMAT,
              "status": "TEST_ONLY_SAME_BYTES" if args.test_only else "DELIVERED_SAME_BYTES",
              "test_only": args.test_only, "binding": binding, "file": filename, "members_checked": len(ledger),
              "art_review_sha256": sha(args.art_review), "owner_decision_sha256": sha(args.owner_decision)})
        result.rename(target)
    print(str(target / "delivery.json"))


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    for name in ("readiness", "prepare"):
        cmd = sub.add_parser(name)
        for param in ("source-root", "source-contract", "toolchain"):
            cmd.add_argument("--" + param, type=Path, required=True)
        if name == "prepare":
            cmd.add_argument("--import-receipt", type=Path, required=True)
            cmd.add_argument("--import-case", required=True)
            cmd.add_argument("--native-box", type=int, nargs=4)
            cmd.add_argument("--out", type=Path, required=True)
            cmd.add_argument("--protected-root", type=Path, action="append")
    for name in ("verify-lock", "verify", "deliver"):
        cmd = sub.add_parser(name)
        cmd.add_argument("--review-dir", type=Path, required=True)
        if name != "verify-lock":
            cmd.add_argument("--art-review", type=Path, required=True)
            cmd.add_argument("--owner-decision", type=Path, required=True)
            cmd.add_argument("--test-only", action="store_true")
        if name == "deliver":
            cmd.add_argument("--out", type=Path, required=True)
            cmd.add_argument("--protected-root", type=Path, action="append")
    args = parser.parse_args()
    if args.cmd == "readiness":
        _, studio, _ = check_toolchain(args.toolchain)
        contract = read(args.source_contract)
        with TemporaryDirectory(prefix="a9-v2-readiness-") as temp:
            snapshot = Path(temp) / "source"
            copy_source(args.source_root.resolve(), contract, snapshot)
            facts, *_ = inspect_source(snapshot, contract, studio)
        print(json.dumps({"status": "READY", **facts}, indent=2))
    elif args.cmd == "prepare":
        prepare(args)
    elif args.cmd == "deliver":
        deliver(args, args.review_dir.resolve())
    else:
        result = verify_lock(args.review_dir.resolve())[1] if args.cmd == "verify-lock" else approved(args, args.review_dir.resolve())[0]
        status = {"verify-lock": "LOCK_VERIFIED", "verify": "TEST_ONLY_VERIFIED" if getattr(args, "test_only", False) else "VERIFIED"}
        print(json.dumps({"status": status[args.cmd], "binding": result}, indent=2))


if __name__ == "__main__":
    try:
        cli()
    except (KeyError, TypeError, ValueError, OSError) as error:
        sys.exit(f"A9 v2 refused: {error}")
