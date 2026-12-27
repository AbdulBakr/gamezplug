"""python3 pack.py <a clone of github.com/Kyron-k7/Coral> <a folder with @fontsource/barlow and @fontsource/yellowtail>

Makes the small pictures and fonts in src/assets from Coral's own: pip install pillow fonttools brotli first.
"""
import pathlib, shutil, sys
from PIL import Image
from fontTools import subset

repo, fonts = map(pathlib.Path, sys.argv[1:3])
out = pathlib.Path(__file__).resolve().parent.parent / "src/assets"
total = 0


def save(src, name, size, quality, alpha=False, alpha_quality=60, left=False):
    global total
    im = Image.open(repo / src)
    if left:
        im = im.crop((0, 0, im.width // 2, im.height))
    im = im.convert("RGBA" if alpha else "RGB").resize(size, Image.LANCZOS)
    im.save(out / f"{name}.webp", quality=quality, alpha_quality=alpha_quality, method=6)
    total += (out / f"{name}.webp").stat().st_size
    print(name, size, (out / f"{name}.webp").stat().st_size)


for n, q in (("day", 50), ("dusk", 50), ("night", 45)):
    save(f"tex/sky-{n}.jpg", f"sky-{n}", (1536, 400), q)
for n, s, q in (("asphalt", 320, 40), ("sand", 320, 24), ("grass", 320, 28), ("concrete", 192, 45), ("deck", 256, 45), ("plaster", 192, 45)):
    save(f"tex/{n}.jpg", n, (s, s), q)
for n, w, q in (("me", 1024, 42), ("polo", 384, 42), ("dressF", 384, 42), ("swimF1", 384, 55), ("swimF2", 256, 50), ("swimM1", 384, 55), ("swimM2", 256, 50)):
    save(f"people/{n}.webp", n, (w, w // 2), q, Image.open(repo / f"people/{n}.webp").mode == "RGBA")
save("people/me2.webp", "shirt", (384, 384), 30, True, left=True)  # the beach shirt; the head is the one in "me"
for n in ("polo", "dressF", "swimF", "swimM"):
    save(f"people/wear/{n}.webp", f"wear-{n}", (256, 256), 42)
for n, s, q in (("trunk", 192, 35), ("mud", 256, 30), ("soil", 256, 30), ("stone", 128, 35), ("branch", 64, 40), ("sstem", 64, 40), ("stwig", 64, 40), ("wisp", 128, 40)):
    save(f"scan/{n}.webp", n, (s, s), q)
for n, s in (("leaf", 160), ("sleaf", 160), ("broad", 160), ("grass", 160)):
    save(f"scan/{n}.webp", "blade" if n == "grass" else n, (s, s), 34, True, 30)

for family, weight in (("barlow", 600), ("yellowtail", 400)):
    src = fonts / family / "files" / f"{family}-latin-{weight}-normal.woff2"
    dst = out / f"{family}-{weight}.woff2"
    subset.main([str(src), "--unicodes=U+0020-007E,U+00A9,U+00B7", "--flavor=woff2", "--layout-features=kern,liga", f"--output-file={dst}"])
    shutil.copy(fonts / family / "LICENSE", out / f"{family}-LICENSE.txt")
    total += dst.stat().st_size
    print(family, dst.stat().st_size)
print("pictures and fonts", total)
