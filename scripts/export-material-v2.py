"""Export a Studio composition and independent assets as tinix-material/2."""

import argparse
from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path
import re
import sys
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

from PIL import Image
import numpy as np
from scipy.ndimage import label

MIB = 1024 ** 2
LAYER_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}\Z")
CONNECTIVITY = np.ones((3, 3), dtype=bool)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return sha256(data).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def json_blob(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


class Package:
    def __init__(self):
        self.members = {}
        self.pixels = 0

    def png(self, name, image):
        stream = BytesIO()
        image.save(stream, format="PNG")
        return self.add(name, stream.getvalue())

    def add(self, name, data):
        require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,78}\.png", name), f"Invalid member name {name}")
        require(name not in self.members, f"Duplicate member {name}")
        require(len(data) <= 24 * MIB, f"{name}: exceeds 24 MiB")
        with Image.open(BytesIO(data)) as im:
            require(im.format == "PNG" and not im.is_animated, f"{name}: expected static PNG")
            pixels = im.width * im.height
            require(pixels <= 4 * MIB, f"{name}: exceeds per-image pixel budget")
        self.pixels += pixels
        require(self.pixels <= 48 * MIB, "Package exceeds sum of PNG pixel budgets")
        self.members[name] = data
        return {"path": name, "sha256": digest(data)}

    def write(self, output, manifest):
        header = json_blob(manifest)
        require(len(header) <= 64 * 1024 and len(self.members) + 1 <= 96, "ZIP metadata budget exceeded")
        require(sum(map(len, self.members.values())) + len(header) <= 96 * MIB, "Expanded ZIP budget exceeded")
        members = {"manifest.json": header, **self.members}
        with ZipFile(output, "x") as archive:
            for name, data in members.items():
                info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                archive.writestr(info, data, compress_type=ZIP_DEFLATED if name == "manifest.json" else ZIP_STORED)
        require(output.stat().st_size <= 96 * MIB, "ZIP exceeds ingestion budget")
        return {name: digest(blob) for name, blob in members.items()}


def rect(x, y, width, height):
    return {"x": x, "y": y, "width": width, "height": height}


def positioned(image, target, size, transform):
    raster = transform(image, target)
    x = round(target["x"] - raster.width / 2)
    y = round(target["y"] - raster.height / 2)
    left, top = max(0, x), max(0, y)
    right, bottom = min(size[0], x + raster.width), min(size[1], y + raster.height)
    require(right > left and bottom > top, "Placement has no visible area on page")
    return raster.crop((left - x, top - y, right - x, bottom - y)), rect(left, top, right-left, bottom-top)


# [TINIX] Match the importer's optional print and live typography metadata.
def copy_editor_metadata(row, source):
    code = row["id"]
    preview = source.get("previewOnly", False)
    require("previewOnly" not in source or (preview is True and row["role"] == "material"),
            f"{code}: invalid previewOnly")
    if preview:
        row["previewOnly"] = True
    require(row.get("printRole", "base") in ("base", "raised"), f"{code}: invalid printRole")
    if "printGroup" in source:
        group = source["printGroup"]
        require(not preview and row["role"] != "background" and isinstance(group, str)
                and re.fullmatch(r"[A-Za-z0-9_-]{1,80}", group), f"{code}: invalid printGroup")
        row["printGroup"] = group
    if "cutOuterOnly" in source:
        flag = source["cutOuterOnly"]
        require(not preview and row["role"] != "background" and type(flag) is bool, f"{code}: invalid cutOuterOnly")
        row["cutOuterOnly"] = flag
    if "subjectSampleOf" in source:
        owner = source["subjectSampleOf"]
        require(row["role"] in ("material", "typography") and isinstance(owner, str)
                and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}", owner), f"{code}: invalid subjectSampleOf")
        row["subjectSampleOf"] = owner
    if "subjectBorder" in source:
        preset = source["subjectBorder"]
        require(row["role"] == "subject" and isinstance(preset, dict)
                and set(preset) == {"style", "mm", "color"}, f"{code}: invalid subjectBorder fields")
        style, mm, color = preset["style"], preset["mm"], preset["color"]
        require(style in ("none", "solid", "cotton") and type(mm) in (int, float)
                and 0 <= mm <= 15 and (style == "none") == (mm == 0)
                and isinstance(color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", color), f"{code}: invalid subjectBorder")
        require("borderMm" not in source or mm == source["borderMm"], f"{code}: conflicting border widths")
        row["subjectBorder"] = {**preset, "color": color.lower()}
    if "liveText" not in source:
        return

    text = source["liveText"]
    required = {"text", "family", "fontSha256", "left", "top", "width", "height",
                "fontSize", "fontWeight", "lineHeight", "rotate", "color", "textAlign"}
    require(row["role"] == "typography" and isinstance(text, dict) and required <= text.keys()
            and text.keys() <= required | {"fontStyle"}, f"{code}: invalid liveText fields")
    value = text["text"]
    require(isinstance(value, str) and value.strip() and len(value.encode("utf-16-le")) <= 4096
            and "<" not in value and ">" not in value, f"{code}: invalid plain live text")
    family = text["family"]
    require(isinstance(family, str) and 1 <= len(family) <= 80
            and all(char.isalnum() or char in " _-" for char in family), f"{code}: invalid font family")
    for key, pattern in (("fontSha256", r"[0-9a-f]{64}"), ("color", r"#[0-9a-fA-F]{6}")):
        require(isinstance(text[key], str) and re.fullmatch(pattern, text[key]), f"{code}: invalid {key}")
    require(text["textAlign"] in ("left", "center", "right"), f"{code}: invalid textAlign")
    for key, low, high in (("fontSize", 4, 512), ("fontWeight", 100, 900), ("lineHeight", .7, 3), ("rotate", -180, 180)):
        require(type(text[key]) in (int, float) and low <= text[key] <= high, f"{code}: invalid {key}")
    require(type(text["fontWeight"]) is int, f"{code}: fontWeight must be an integer")
    for axis, size in (("x", "width"), ("y", "height")):
        start = text["left" if axis == "x" else "top"]
        length = text[size]
        box = row["box"]
        require(type(start) in (int, float) and box[axis] <= start < box[axis] + 1
                and type(length) in (int, float) and 1 <= length <= box[size]
                and math.ceil(start + length) == box[axis] + box[size], f"{code}: invalid live text geometry")
    if "fontStyle" in text:
        style = text["fontStyle"]
        oblique = re.fullmatch(r"oblique ([+-]?(?:[0-9]{1,2}(?:\.[0-9]+)?|\.[0-9]+))deg", style) if isinstance(style, str) else None
        require(style in ("normal", "italic") or (oblique and len(style) <= 48 and abs(float(oblique[1])) <= 90),
                f"{code}: invalid fontStyle")
    row["liveText"] = text


def source_sprite(source, record, studio):
    with Image.open(source) as im:
        image = im.convert("RGBA")
    if crop := record.get("crop"):
        x, y, w, h = (crop[k] for k in ("x", "y", "width", "height"))
        image = image.crop((x, y, x+w, y+h))
    return studio.trim_nonzero(image, record["code"])


def check_components(image, name):
    islands, count = label(np.asarray(image.getchannel("A")) >= 4, CONNECTIVITY)
    sizes = np.bincount(islands.ravel(), minlength=count+1)[1:]
    require(np.count_nonzero(sizes >= 16) == 1, f"{name}: expected one significant physical piece")


def paint(canvas, image, box):
    canvas.alpha_composite(image, (box["x"], box["y"]))


def replay(archive, manifest, size):
    page = Image.new("RGBA", size)
    for row in manifest["layers"]:
        if photo := row.get("photo"):
            with Image.open(BytesIO(archive.read(photo["asset"]["path"]))) as im:
                paint(page, im, photo["box"])
        with Image.open(BytesIO(archive.read(row["asset"]["path"]))) as im:
            paint(page, im, row["box"])
    return page.convert("RGB")


def export(args, studio):
    comp = args.composition.resolve()
    root = comp.parent
    out = args.out.resolve()
    require(not out.is_relative_to(root), "Output must be outside canonical source")
    cfg = read(comp)
    size = tuple(cfg["page"][key] for key in ("width", "height"))
    dpi = cfg["print"]["dpi"]
    require(all(type(n) is int and 1 <= n <= 2048 for n in size), "Page exceeds current side budget")
    require(type(dpi) is int and 36 <= dpi <= 1200, "Invalid DPI")
    require(isinstance(cfg.get("frames"), list), "Studio composition requires a frames array")
    layer_paths = {}

    def source(relative):
        path = (root / relative).resolve()
        require(path.is_relative_to(root) and path.is_file(), f"Missing or external source: {relative}")
        layer_paths[path.relative_to(root).as_posix()] = digest(path.read_bytes())
        return path

    type_ids = set(args.typography_code)
    if args.typography_adapter:
        adapter = read(args.typography_adapter)
        require(adapter.get("schema") == "typography-source-adapter/1", "Invalid typography adapter")
        by_code = {x["code"]: x for x in cfg.get("decorations", [])}
        for piece in adapter["pieces"]:
            code = piece["d_layer"]
            require(code in by_code and piece["target"] == by_code[code]["target"] and piece["z"] == by_code[code]["z"],
                    f"{code}: typography adapter placement does not match canonical source")
            require(digest(source(by_code[code]["asset"]).read_bytes()) == piece["asset_sha256"],
                    f"{code}: typography asset hash differs")
            type_ids.add(code)
    if args.typography_provenance:
        type_ids.update(read(args.typography_provenance)["adapter_groups"].values())

    commands = [(x["z"], "frame", x) for x in cfg["frames"]]
    commands += [(x["z"], "typography" if x["code"] in type_ids else "material", x) for x in cfg.get("decorations", [])]
    if subject := cfg.get("subject"):
        commands.append((subject["z"], "subject", {"code": "SUBJECT", **subject}))
    commands.sort(key=lambda row: row[0])
    ids = [x[2]["code"] for x in commands]
    orders = [x[0] for x in commands]
    require(type_ids <= {x[2]["code"] for x in commands if x[1] == "typography"}, "Unknown typography code")
    require(len(ids) == len(set(ids)) and all(LAYER_ID.fullmatch(value) and value != "background" for value in ids), "Invalid or duplicate layer IDs")
    require(len(orders) == len(set(orders)) and all(type(z) is int and abs(z) < 2**53-1 for z in orders), "Expected unique integer z-orders")
    package = Package()
    bg_path = source(cfg["background"])
    with Image.open(bg_path) as bg:
        require(bg.size == size, "Background must match page")
        background = bg.convert("RGB").convert("RGBA")
    preview = background.copy()
    rows = [{"id": "background", "role": "background", "z": min(orders, default=0)-1,
             "box": rect(0, 0, *size), "asset": package.png("background.png", background)}]
    for z, role, record in commands:
        code = record["code"]
        target = record["target"]
        require(all(type(target[k]) is int and 1 <= target[k] <= cap for k, cap in zip(("width", "height"), size, strict=True)),
                f"{code}: invalid target size")
        require(all(isinstance(target[k], (float, int)) and math.isfinite(target[k]) for k in ("x", "y", "angle"))
                and -180 <= target["angle"] <= 180, f"{code}: invalid target")
        art_path = source(record["asset"])
        if role == "subject":
            require(target["angle"] == 0, "Rotated SUBJECT replacement anchors are not yet supported")
            with Image.open(art_path) as image:
                require(image.convert("RGBA").getchannel("A").getextrema()[0] == 0, "SUBJECT needs a cutout")
                sprite = studio.prep_subject(image, target, record.get("borderMm", 0.9), dpi)
        else:
            sprite = source_sprite(art_path, record, studio)
        image, box = positioned(sprite, target, size, studio.transformed)
        row = {"id": code, "role": role, "z": z, "box": box,
               "asset": package.png(f"{code}.png", image), "printRole": record.get("printRole", "raised")}
        copy_editor_metadata(row, record)
        if role in {"material", "frame"} and not row.get("previewOnly"):
            check_components(image, code)
        if role == "frame":
            photo_path = source(record["photo"])
            fill = studio.make_photo_layer(sprite, photo_path, code)
            photo, photo_box = positioned(fill, target, size, studio.transformed)
            require(photo_box == box, f"{code}: aperture position differs")
            alpha = photo.getchannel("A")
            mask = Image.new("RGBA", photo.size, "white")
            mask.putalpha(alpha.point(lambda value: 255 if value else 0))
            require(mask.getchannel("A").getextrema() == (0, 255), f"{code}: aperture is empty or fills the frame")
            row["photo"] = {"box": photo_box, "asset": package.png(f"{code}-photo.png", photo),
                            "mask": package.png(f"{code}-mask.png", mask),
                            "original": package.add(f"{code}-photo-original.png", photo_path.read_bytes())}
            studio.place(preview, fill, target)
        if role == "typography":
            row["ink"] = {"id": code, "source": package.add(f"{code}-ink-original.png", art_path.read_bytes()), "target": target}
        else:
            row["original"] = package.add(f"{code}-original.png", art_path.read_bytes())
        if role == "subject":
            row["replacementBox"] = box
            if "subjectBorder" not in row or "borderMm" in record:
                row["borderMm"] = record.get("borderMm", 0.9)
        studio.place(preview, sprite, target)
        rows.append(row)
    carrier = next((row for row in rows if row["role"] == "subject"), None)
    for row in rows:
        if owner := row.get("subjectSampleOf"):
            require(carrier and owner == carrier["id"], f'{row["id"]}: unknown sample subject')
            require(row.get("previewOnly") or (carrier["printRole"] == row["printRole"] == "raised"
                    and row.get("printGroup") == carrier.get("printGroup", owner)),
                    f'{row["id"]}: sample ink must print on its subject')
    manifest = {"format": "tinix-material", "version": 2,
                "page": rect(0, 0, *size), "layers": rows, "sourceSha256": digest(comp.read_bytes())}
    manifest["page"] = {"width": size[0], "height": size[1], "dpi": dpi}
    preview = preview.convert("RGB")
    if args.reference:
        with Image.open(args.reference) as ref:
            require(ref.size == size and np.array_equal(np.asarray(preview), np.asarray(ref.convert("RGB"))),
                    "Studio render differs from the supplied locked preview")
    out.mkdir(parents=True, exist_ok=False)
    archive_path = out / "TinixPoster_material_v2.zip"
    ledger = package.write(archive_path, manifest)
    with ZipFile(archive_path) as archive:
        require(archive.testzip() is None and archive.namelist() == list(ledger), "Archive readback failed")
        require(all(digest(archive.read(n)) == h for n, h in ledger.items()), "ZIP member SHA differs")
        back = replay(archive, json.loads(archive.read("manifest.json")), size)
    require(np.array_equal(np.asarray(preview), np.asarray(back)), "ZIP member replay differs from source")
    preview_file = out / "01_source_preview.png"
    preview.save(preview_file)
    (out / "manifest.json").write_bytes(json_blob(manifest))
    (out / "source-binding.json").write_bytes(json_blob({
        "composition": {"name": comp.name, "sha256": manifest["sourceSha256"]}, "inputs": layer_paths,
        "typography_codes": sorted(type_ids), "print": cfg["print"],
        "source_geometry": {row[2]["code"]: row[2]["target"] for row in commands},
        "provenance": {item.name: digest(item.read_bytes()) for item in (args.typography_adapter, args.typography_provenance, *args.provenance) if item},
        "renderer": {"studio_sha256": digest(Path(studio.__file__).read_bytes()), "exporter_sha256": digest(Path(__file__).read_bytes())},
        "members_sha256": ledger, "archive_sha256": digest(archive_path.read_bytes()),
        "source_preview_sha256": digest(preview_file.read_bytes()),
        "locked_preview_sha256": digest(args.reference.read_bytes()) if args.reference else None,
    }))
    (out / "validate.json").write_bytes(json_blob({
        "status": "PASS", "members": len(ledger), "png_pixels_total": package.pixels,
        "frames": [row["id"] for row in rows if row["role"] == "frame"], "subject": bool(subject),
        "typography_groups": sorted(type_ids), "source_vs_archive_different_pixels": 0,
        "locked_preview_different_pixels": 0 if args.reference else None,
    }))
    print(archive_path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("composition", type=Path)
    parser.add_argument("--studio-scripts", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--reference", type=Path)
    parser.add_argument("--typography-adapter", type=Path)
    parser.add_argument("--typography-provenance", type=Path)
    parser.add_argument("--typography-code", action="append", default=[])
    parser.add_argument("--provenance", type=Path, action="append", default=[])
    args = parser.parse_args()
    sys.path.insert(0, str(args.studio_scripts.resolve()))
    import tinixposter_v1 as studio
    export(args, studio)


if __name__ == "__main__":
    main()
