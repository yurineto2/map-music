#!/usr/bin/env python3
"""Gera os ícones do Map Music: grade de acordes simples e elegante.

Inspirado no ícone da aba Dicionário de Acordes (grade 2x2 com dois
pontos na diagonal), sobre o fundo escuro com verde-menta dos painéis.
Requer Pillow. Uso: python3 scripts/generate-icons.py
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

SS = 4  # supersampling
SIZE = 512
BG_TOP = (9, 24, 19)      # verde bem escuro
BG_BOTTOM = (6, 6, 12)    # #06060c, fundo do app
MINT = (46, 230, 168)     # verde-menta
MINT_DEEP = (10, 158, 110)
CREAM = (234, 255, 245)
BORDER = (29, 92, 70)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def background(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    cx, cy = size * 0.5, size * 0.42
    maxd = size * 0.75
    for y in range(size):
        base = lerp(BG_TOP, BG_BOTTOM, y / size)
        for x in range(size):
            d = math.hypot(x - cx, y - cy) / maxd
            glow = max(0.0, 1.0 - d) ** 2 * 0.16
            px[x, y] = tuple(min(255, round(base[i] + MINT_DEEP[i] * glow)) for i in range(3))
    return img


def draw_icon(scale=1.0):
    s = SIZE * SS
    img = background(s)
    d = ImageDraw.Draw(img, "RGBA")
    # moldura fina, como os painéis do app
    inset = 34 * SS
    d.rounded_rectangle([inset, inset, s - inset, s - inset], radius=92 * SS,
                        outline=BORDER + (255,), width=3 * SS)
    c = s / 2
    half = 140 * SS * scale       # grade de 256px no centro
    off = 84 * SS * scale         # linhas internas a ±80 do centro
    w = 20 * SS * scale
    # linhas da grade de acordes (2 verticais + 2 horizontais)
    for dx in (-off, off):
        d.line([c + dx, c - half, c + dx, c + half], fill=MINT + (255,), width=round(w))
    for dy in (-off, off):
        d.line([c - half, c + dy, c + half, c + dy], fill=MINT + (255,), width=round(w))
    # pontos na diagonal, como no ícone da aba
    r = 27 * SS * scale
    for dx, dy in ((-off, -off), (off, off)):
        d.ellipse([c + dx - r, c + dy - r, c + dx + r, c + dy + r], fill=CREAM + (255,))
    return img.resize((SIZE, SIZE), Image.LANCZOS)


def main():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
    os.makedirs(root, exist_ok=True)
    icon = draw_icon(1.0)
    maskable = draw_icon(0.78)  # margem segura p/ máscaras circulares
    icon.save(os.path.join(root, "icon-512.png"), optimize=True)
    icon.resize((192, 192), Image.LANCZOS).save(os.path.join(root, "icon-192.png"), optimize=True)
    icon.resize((192, 192), Image.LANCZOS).save(os.path.join(root, "apple-touch-icon.png"), optimize=True)
    maskable.save(os.path.join(root, "icon-maskable-512.png"), optimize=True)
    print("ícones gerados em", os.path.normpath(root))


if __name__ == "__main__":
    main()
