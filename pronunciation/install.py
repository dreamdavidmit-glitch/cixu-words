"""Expand only the US reading recordings into a staged Pages directory."""
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent
target = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "dist"
book = json.loads((target / "vocab.js").read_text(encoding="utf-8-sig").split("=", 1)[1].strip().rstrip(";"))
expected = {item["id"] + ".mp3": item["word"] for lesson in book["lists"] for item in lesson["words"]}
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
if len(expected) != 3000 or expected != {k: v[0] for k, v in manifest.items()}:
    raise ValueError("Reading deck changed. Reconcile word IDs before installing.")
audio = {}
for pack in sorted(root.glob("us-*.zip")):
    with zipfile.ZipFile(pack) as archive:
        for entry in archive.infolist():
            key = entry.filename
            if (key not in expected or key in audio or not re.fullmatch(r"[0-9]+-[A-Z][0-9]+\.mp3", key)
                    or not 800 <= entry.file_size <= 64000):
                raise ValueError(f"Invalid or duplicate entry: {key}")
            data = archive.read(entry)
            if hashlib.sha256(data).hexdigest() != manifest[key][1]:
                raise ValueError(f"Unexpected recording: {key}")
            audio[key] = data
if audio.keys() != expected.keys():
    raise ValueError("Incomplete reading audio set")
folder = target / "audio"
folder.mkdir(exist_ok=True)
for key, data in audio.items():
    (folder / key).write_bytes(data)
print(f"Installed {len(audio)} US reading clips in {folder}")
