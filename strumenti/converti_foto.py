"""Converte la foto del pannello in WebP leggero per Cat Climbing.

Uso:
    python strumenti/converti_foto.py foto.jpg
    python strumenti/converti_foto.py foto.jpg --lato 1800 --kb 280 -o img/pannello.webp

Richiede Pillow:  pip install pillow
Rispetta l'orientamento EXIF, ridimensiona il lato lungo e cerca la qualità più alta
che sta sotto il peso indicato. Poi: in config.js imposta FOTO_PANNELLO e, nell'app,
Mappa prese → Azzera → rimappa.
"""
import argparse
import io
from pathlib import Path

from PIL import Image, ImageOps


def main():
    ap = argparse.ArgumentParser(description="Converte la foto del pannello in WebP")
    ap.add_argument("foto", type=Path)
    ap.add_argument("--lato", type=int, default=1800, help="lato lungo massimo in pixel (default 1800)")
    ap.add_argument("--kb", type=int, default=280, help="peso massimo in KB (default 280)")
    ap.add_argument("-o", "--uscita", type=Path, default=Path("img/pannello.webp"))
    a = ap.parse_args()

    img = ImageOps.exif_transpose(Image.open(a.foto)).convert("RGB")
    img.thumbnail((a.lato, a.lato), Image.LANCZOS)

    limite = a.kb * 1024
    basso, alto = 35, 92
    migliore = None
    while basso <= alto:
        q = (basso + alto) // 2
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=q, method=6)
        if buf.tell() <= limite:
            migliore = (q, buf.getvalue())
            basso = q + 1
        else:
            alto = q - 1
    if migliore is None:  # anche alla qualità minima è troppo grande: si tiene la minima
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=35, method=6)
        migliore = (35, buf.getvalue())

    a.uscita.parent.mkdir(parents=True, exist_ok=True)
    a.uscita.write_bytes(migliore[1])
    print(f"{a.uscita}: {img.width}x{img.height} px, {len(migliore[1]) // 1024} KB, qualità {migliore[0]}")


if __name__ == "__main__":
    main()
