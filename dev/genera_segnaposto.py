"""Genera la foto SEGNAPOSTO del pannello (img/pannello-segnaposto.webp) e le
coordinate delle sue prese (dev/prese-segnaposto.json, usate dalla demo ?mock).

Uso:  python dev/genera_segnaposto.py
Richiede Pillow (pip install pillow). Il risultato è deterministico (seed fisso).
"""
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

RADICE = Path(__file__).resolve().parent.parent
L, H = 1200, 1600          # formato verticale 3:4
KICK = 170                 # altezza del kickboard in basso
random.seed(42)

img = Image.new("RGB", (L, H), (214, 184, 140))

# Venatura del compensato: rumore orizzontale sfumato
rumore = Image.effect_noise((L // 4, H // 4), 24).resize((L, H), Image.BICUBIC)
rumore = rumore.filter(ImageFilter.GaussianBlur(3))
venatura = Image.merge("RGB", [rumore.point(lambda v, k=k: int(v * k)) for k in (0.95, 0.8, 0.6)])
img = Image.blend(img, venatura, 0.18)
d = ImageDraw.Draw(img, "RGBA")

# Kickboard
d.rectangle([0, H - KICK, L, H], fill=(150, 118, 80, 255))
d.line([0, H - KICK, L, H - KICK], fill=(90, 65, 40, 255), width=6)

# Giunzioni dei pannelli di compensato
for x in (400, 800):
    d.line([x, 0, x, H - KICK], fill=(120, 95, 60, 200), width=3)
for y in (400, 800, 1200):
    d.line([0, y, L, y], fill=(120, 95, 60, 200), width=3)

# Fori dei T-nut
for gy in range(25, H - KICK, 50):
    for gx in range(25, L, 50):
        d.ellipse([gx - 4, gy - 4, gx + 4, gy + 4], fill=(60, 45, 30, 210))

COLORI = [
    (220, 40, 50), (30, 110, 220), (40, 170, 80), (250, 200, 30), (245, 120, 20),
    (140, 60, 190), (240, 90, 160), (25, 25, 30), (245, 245, 240), (20, 170, 170),
]


def presa(cx, cy, r, colore):
    """Disegna una presa: poligono irregolare ruotato, con ombra, luce e foro della vite."""
    lati = random.randint(5, 9)
    ang0 = random.uniform(0, math.tau)
    allung = random.uniform(0.6, 1.0)
    punti = []
    for i in range(lati):
        a = ang0 + i * math.tau / lati
        rr = r * random.uniform(0.75, 1.15)
        punti.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * allung))
    d.polygon([(x + 6, y + 8) for x, y in punti], fill=(40, 25, 15, 90))           # ombra
    scuro = tuple(int(c * 0.6) for c in colore)
    d.polygon(punti, fill=colore + (255,), outline=scuro + (255,), width=3)
    luce = tuple(min(255, int(c + (255 - c) * 0.45)) for c in colore)
    d.ellipse([cx - r * 0.45, cy - r * 0.5 * allung, cx + r * 0.05, cy - r * 0.1 * allung], fill=luce + (120,))
    d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=(30, 30, 30, 230))


prese = []
# Prese sul pannello: griglia 9x13 con variazioni casuali
for riga in range(13):
    for col in range(9):
        if random.random() < 0.22:
            continue
        cx = 70 + col * 132 + random.uniform(-35, 35)
        cy = 60 + riga * 102 + random.uniform(-25, 25)
        if cy > H - KICK - 40:
            continue
        r = random.choice([18, 22, 26, 30, 36, 44])
        presa(cx, cy, r, random.choice(COLORI))
        prese.append((cx, cy))
# Appoggi piccoli sul kickboard: disegnati ma non mappati (i piedini della base valgono sempre)
for col in range(8):
    cx = 90 + col * 145 + random.uniform(-25, 25)
    cy = H - KICK / 2 + random.uniform(-25, 25)
    presa(cx, cy, random.choice([14, 16, 18]), random.choice(COLORI))

# Scritta
try:
    font = ImageFont.load_default(size=40)
    piccolo = ImageFont.load_default(size=26)
except TypeError:  # Pillow vecchio
    font = piccolo = ImageFont.load_default()
d.rounded_rectangle([330, 1395, 870, 1500], radius=14, fill=(20, 20, 25, 170))
d.text((L / 2, 1428), "FOTO SEGNAPOSTO", font=font, fill=(255, 255, 255, 235), anchor="mm")
d.text((L / 2, 1472), "sostituiscila con la foto vera (vedi README)", font=piccolo, fill=(230, 230, 230, 220), anchor="mm")

uscita = RADICE / "img" / "pannello-segnaposto.webp"
uscita.parent.mkdir(exist_ok=True)
img.save(uscita, "WEBP", quality=80, method=6)

dati = [
    {"id": f"p{str(i).zfill(4)}", "x": round(x / L * 100, 2), "y": round(y / H * 100, 2)}
    for i, (x, y) in enumerate(prese)
]
(RADICE / "dev" / "prese-segnaposto.json").write_text(json.dumps(dati, indent=0), encoding="utf-8")
print(f"{uscita.name}: {uscita.stat().st_size // 1024} KB, {len(dati)} prese")
