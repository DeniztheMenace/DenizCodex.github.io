"""Creates card and share versions of entry covers, prepares the monthly photos
and records image sizes.

Usage: python scripts/images.py   (needs: pip install pillow)
Safe to run again: existing images are only remade when their source changed.

Monthly photos: save one as assets/MM-YY.jpeg (assets/12-26.jpeg is December 2026).
It gets an entry in data/months.json, where these can be filled in:
  place, caption   text below the photo
  focus, zoom      what the round thumbnail shows: [x, y] from 0 to 1, and 1 or higher
"""
import hashlib
import json
import re
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "data" / "media.json"
MONTHS = ROOT / "data" / "months.json"
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
MONTH_PHOTO = re.compile(r"(0[1-9]|1[0-2])-(\d\d)\.(?:jpe?g|png|webp)", re.IGNORECASE)

old = json.loads(MEDIA.read_text("utf-8")) if MEDIA.exists() else {}
articles = json.loads((ROOT / "data" / "articles.json").read_text("utf-8"))
media = {}
month_photos = {}

for path in sorted((ROOT / "assets").iterdir(), key=lambda path: path.name):
    key = f"assets/{path.name}"
    match = MONTH_PHOTO.fullmatch(path.name)
    if match:
        month_photos[f"20{match[2]}-{match[1]}"] = path
    elif path.suffix.lower() in IMAGE_TYPES:
        with Image.open(path) as image:
            width, height = ImageOps.exif_transpose(image).size
        media[key] = {"w": width, "h": height}
    elif key in old:
        media[key] = old[key]  # video sizes are entered by hand

for name in ("cards", "og", "months"):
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


def square(image, focus, zoom):
    """Cuts a square around the focus point, moved inwards where it would cross an edge."""
    side = round(min(image.size) / max(zoom, 1))
    left, top = (min(max(round(size * point - side / 2), 0), size - side)
                 for size, point in zip(image.size, focus))
    return image.crop((left, top, left + side, top + side))


months = json.loads(MONTHS.read_text("utf-8")) if MONTHS.exists() else []
new = [{"month": month, "place": "", "caption": ""}
       for month in month_photos if month not in {entry["month"] for entry in months}]
if new:
    months = sorted(months + new, key=lambda entry: entry["month"], reverse=True)
    lines = ",\n".join("  " + json.dumps(entry, ensure_ascii=False) for entry in months)
    MONTHS.write_text(f"[\n{lines}\n]\n", "utf-8")
    print("Months added: " + ", ".join(entry["month"] for entry in new))

for entry in months:
    photo = f"assets/months/{entry['month']}.webp"
    thumb = f"assets/months/{entry['month']}-thumb.webp"
    source = month_photos.get(entry["month"])
    if source is None:
        # The original may be removed once the smaller versions exist
        if photo in old and (ROOT / photo).exists():
            media[photo] = old[photo]
        else:
            print(f"Photo not found for {entry['month']}")
        continue
    focus, zoom = entry.get("focus", [0.5, 0.5]), entry.get("zoom", 1)
    digest = hashlib.sha256(source.read_bytes() + f"{focus}{zoom}".encode()).hexdigest()[:12]
    if old.get(photo, {}).get("hash") == digest and (ROOT / photo).exists() and (ROOT / thumb).exists():
        media[photo] = old[photo]
        continue
    with Image.open(source) as image:
        profile = image.info.get("icc_profile")
        image = ImageOps.exif_transpose(image).convert("RGB")
        square(image, focus, zoom).resize((216, 216), Image.LANCZOS).save(
            ROOT / thumb, quality=80, method=6, icc_profile=profile)
        image.thumbnail((1600, 1600), Image.LANCZOS)
        image.save(ROOT / photo, quality=80, method=6, icc_profile=profile)
        media[photo] = {"w": image.width, "h": image.height, "card": thumb, "hash": digest}

MEDIA.write_text(json.dumps(media, indent=2, ensure_ascii=False) + "\n", "utf-8")
print(f"{len(media)} assets recorded")
