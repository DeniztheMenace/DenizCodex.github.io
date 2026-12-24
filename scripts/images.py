"""Creates card and share versions of entry covers and records image sizes.

Usage: python scripts/images.py   (needs: pip install pillow)
Safe to run again: existing card and share images are only remade when the cover changed.
"""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "data" / "media.json"
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}

old = json.loads(MEDIA.read_text("utf-8")) if MEDIA.exists() else {}
articles = json.loads((ROOT / "data" / "articles.json").read_text("utf-8"))
media = {}

for path in sorted((ROOT / "assets").iterdir()):
    key = f"assets/{path.name}"
    if path.suffix.lower() in IMAGE_TYPES:
        with Image.open(path) as image:
            width, height = ImageOps.exif_transpose(image).size
        media[key] = {"w": width, "h": height}
    elif key in old:
        media[key] = old[key]  # video sizes are entered by hand

for name in ("cards", "og"):
    (ROOT / "assets" / name).mkdir(exist_ok=True)

for article in articles:
    cover = article.get("image")
    if cover not in media:
        print(f"Cover not found for {article['id']}: {cover}")
        continue
    source = ROOT / cover
    digest = hashlib.sha256(source.read_bytes()).hexdigest()[:12]
    card = f"assets/cards/{source.stem}.webp"
    share = f"assets/og/{article['id']}.jpg"
    fresh = old.get(cover, {}).get("hash") == digest
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
        if not (fresh and (ROOT / card).exists()):
            small = image.copy()
            small.thumbnail((800, 1000), Image.LANCZOS)
            small.save(ROOT / card, quality=78, method=6)
        if not (fresh and (ROOT / share).exists()):
            ImageOps.fit(image, (1200, 630), Image.LANCZOS).save(
                ROOT / share, quality=82, optimize=True, progressive=True)
    media[cover].update(card=card, hash=digest)

MEDIA.write_text(json.dumps(media, indent=2, ensure_ascii=False) + "\n", "utf-8")
print(f"{len(media)} assets recorded")
