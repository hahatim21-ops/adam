#!/usr/bin/env python
"""
Asset pipeline for Adam's Wild ONE invitation.

Reads the source paintings from ./assets (1A, 2A, 3A, 4A; any case, .png/.PNG) and,
if present, 1A-bg.png (clean background plate) and 1B.png (Adam with binoculars up).
The source files are never modified.

Writes:
  public/img/*.webp            optimised images at 2752 px and 1600 px widths
  public/img/og.jpg            1200x630 Open Graph image cropped from 4A
  src/generated/manifest.json  sprite boxes (source-pixel coordinates) for the site
  tools/debug/*.png            overlays for checking masks by eye

Shared coordinates live in src/geometry.json.

    python tools/prepare_assets.py            # everything
    python tools/prepare_assets.py jeep party # only some steps
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
OUT = ROOT / "public" / "img"
GEN = ROOT / "src" / "generated"
DBG = ROOT / "tools" / "debug"
CACHE = ROOT / "tools" / ".cache"
GEO = json.loads((ROOT / "src" / "geometry.json").read_text())
W, H = GEO["size"]
WIDTHS = (2752, 1600)          # full / mobile
for d in (OUT, GEN, DBG, CACHE):
    d.mkdir(parents=True, exist_ok=True)

MANIFEST_PATH = GEN / "manifest.json"
manifest = json.loads(MANIFEST_PATH.read_text()) if MANIFEST_PATH.exists() else {}


# ----------------------------------------------------------------- helpers
def find(stem):
    """Case-insensitive lookup in ./assets (1A.PNG, 1a.png, ...)."""
    for p in sorted(SRC.iterdir()):
        if p.stem.lower() == stem.lower() and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
            return p
    return None


def load(stem):
    p = find(stem)
    if p is None:
        return None
    im = Image.open(p).convert("RGB")
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255.0
    if stem in ("3A", "4A") and "giraffeFix" in GEO["savanna"]:
        a = fix_giraffe(a, GEO["savanna"]["giraffeFix"])
    return a


def fix_giraffe(a, fx):
    """The left giraffe was painted with two necks (one up, one grazing). Remove the upright
    neck and head (and its party hat): paint the sky back in, then redraw the shoulder."""
    H, W = a.shape[:2]
    m = dilate(poly(fx["remove"], (H, W)), 5)
    x0, y0, x1, y1 = bbox(dilate(m, 30))
    # Behind the neck is plain sky and distant plain, so fill each row with the background colour
    # found at that height nearby (only light, sky-like pixels count — not giraffe or branches).
    hsv = cv2.cvtColor(a, cv2.COLOR_RGB2HSV)
    bgmask = (hsv[..., 2] > 0.8) & (hsv[..., 1] < 0.42) & (dilate(m, 14) == 0)
    sx0, sx1 = max(0, x0 - 140), min(W, x1 + 220)
    rows = np.zeros((y1 - y0, 3), np.float32)
    last = None
    for i, y in enumerate(range(y0, y1)):
        sel = a[y, sx0:sx1][bgmask[y, sx0:sx1]]
        last = np.median(sel, 0) if len(sel) > 8 else (last if last is not None else a[y, sx0])
        rows[i] = last
    rows = cv2.GaussianBlur(rows[:, None, :], (0, 0), sigmaX=0.1, sigmaY=3)[:, 0, :]
    filled = np.repeat(rows[:, None, :], x1 - x0, 1)
    # paper grain borrowed from the real sky, so the patch isn't airbrushed-smooth
    sk = a[y0:y1, sx1 - 120:sx1] - cv2.GaussianBlur(a[y0:y1, sx1 - 120:sx1], (0, 0), 2)
    filled += np.tile(sk, (1, (x1 - x0) // 120 + 1, 1))[:, :x1 - x0] * 0.9
    soft = feather(m[y0:y1, x0:x1], 5)[..., None]
    out = a.copy()
    out[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - soft) + np.clip(filled, 0, 1) * soft
    line = np.zeros((H, W), np.float32)
    cv2.polylines(line, [np.array(fx["back"], np.int32)], False, 1.0, 2, cv2.LINE_AA)
    line = feather(line, 0.8)[..., None] * 0.6
    return out * (1 - line) + np.array([0.36, 0.25, 0.17], np.float32) * line


def to_img(a):
    a = np.clip(a * 255.0 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a, "RGBA" if a.ndim == 3 and a.shape[2] == 4 else "RGB")


def save_webp(arr, name, widths=WIDTHS, q=82, base_w=W):
    """Save at each target width. Sprites are scaled by the same factor as the full painting."""
    im = to_img(arr)
    for tw in widths:
        k = tw / base_w
        out = im if k == 1 else im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        kw = dict(quality=q, method=6)
        if out.mode == "RGBA":
            kw["alpha_quality"] = 90
        out.save(OUT / f"{name}-{tw}.webp", "WEBP", **kw)


def poly(points, shape=(H, W)):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(points, np.int32)], 1)
    return m


def disc(cx, cy, r, shape=(H, W), soft=1.5):
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]].astype(np.float32)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    return np.clip((r - d) / soft + 0.5, 0, 1)


def feather(m, sigma):
    m = m.astype(np.float32)
    return np.clip(cv2.GaussianBlur(m, (0, 0), sigma), 0, 1) if sigma > 0 else m


def dilate(m, px):
    if px <= 0:
        return m
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))
    return cv2.dilate(m.astype(np.uint8), k)


def close(m, px):
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))
    return cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, k)


def fill_holes(m, max_area):
    """Fill enclosed holes smaller than max_area (keeps real gaps between people)."""
    m = m.astype(np.uint8)
    inv = (1 - m).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(inv, 8)
    out = m.copy()
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        touches = x == 0 or y == 0 or x + w >= m.shape[1] or y + h >= m.shape[0]
        if not touches and area < max_area:
            out[lab == i] = 1
    return out


def drop_specks(m, min_area):
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
    out = np.zeros_like(m, np.uint8)
    for i in range(1, n):
        if stats[i, 4] >= min_area:
            out[lab == i] = 1
    return out


def bbox(m, pad=0, shape=None):
    hh, ww = shape or m.shape[:2]
    ys, xs = np.nonzero(m > 0.01)
    x0, x1 = max(0, xs.min() - pad), min(ww, xs.max() + 1 + pad)
    y0, y1 = max(0, ys.min() - pad), min(hh, ys.max() + 1 + pad)
    return [int(x0), int(y0), int(x1), int(y1)]


def sprite(rgb, alpha, name, pad=2, q=86):
    """Crop rgb*alpha to its bounding box, save, and record its box in the manifest."""
    x0, y0, x1, y1 = bbox(alpha, pad)
    rgba = np.dstack([rgb[y0:y1, x0:x1], alpha[y0:y1, x0:x1]])
    save_webp(rgba, name, q=q)
    manifest.setdefault("sprites", {})[name] = [x0, y0, x1, y1]
    return [x0, y0, x1, y1]


def overlay(rgb, mask, name, color=(1, 0, 0), scale=0.5):
    o = rgb.copy()
    m = mask[..., None].astype(np.float32)
    o = o * (1 - 0.55 * m) + np.array(color, np.float32) * 0.55 * m
    im = to_img(o)
    im.resize((int(W * scale), int(H * scale))).save(DBG / f"{name}.png")


def lab(rgb):
    return cv2.cvtColor(rgb.astype(np.float32), cv2.COLOR_RGB2LAB)


def align(img, ref, valid, name):
    """Line an AI-edited copy up with the original painting. Edits often come back slightly
    shifted, scaled or recoloured, so register them (affine, on the parts that should be
    unchanged) and match the colours before borrowing any pixels."""
    s = 4
    small = lambda a: cv2.cvtColor(cv2.resize(a, (W // s, H // s), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
    m = cv2.resize(valid.astype(np.uint8), (W // s, H // s), interpolation=cv2.INTER_NEAREST)
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        cc, warp = cv2.findTransformECC(small(ref), small(img), warp, cv2.MOTION_AFFINE,
                                        (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-7), m, 5)
        warp[:, 2] *= s
        out = cv2.warpAffine(img, warp, (W, H), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
        print(f"  {name}: aligned (match {cc:.3f}, shift {warp[0, 2]:+.1f},{warp[1, 2]:+.1f} px, scale {warp[0, 0]:.4f})")
    except cv2.error:
        print(f"  {name}: couldn't align automatically, using it as is")
        out = img
    v = valid.astype(bool)
    for c in range(3):                                  # match colour levels to the original
        mo, so = out[..., c][v].mean(), out[..., c][v].std() + 1e-6
        mr, sr = ref[..., c][v].mean(), ref[..., c][v].std()
        out[..., c] = (out[..., c] - mo) * (sr / so) + mr
    return np.clip(out, 0, 1)


# ----------------------------------------------------------------- steps
def step_base():
    """The four paintings, plus tiny blurred copies used to fill spare screen space."""
    for stem in ("1A", "2A", "3A", "4A"):
        a = load(stem)
        save_webp(a, stem)
        tiny = cv2.resize(a, (96, 54), interpolation=cv2.INTER_AREA)
        tiny = cv2.GaussianBlur(tiny, (0, 0), 2.2)
        to_img(tiny).save(OUT / f"{stem}-tiny.webp", "WEBP", quality=70)
    # 2A pre-blurred for the binocular focus pull (no live CSS blur on mobile)
    a2 = load("2A")
    b = cv2.resize(a2, (1600, round(1600 * H / W)), interpolation=cv2.INTER_AREA)
    b = cv2.GaussianBlur(b, (0, 0), 9)
    to_img(b).save(OUT / "2A-blur-1600.webp", "WEBP", quality=78)
    # 3A pre-blurred: the focus pull when the binocular lenses open on the savanna
    a3 = load("3A")
    b3 = cv2.GaussianBlur(cv2.resize(a3, (1376, 768), interpolation=cv2.INTER_AREA), (0, 0), 6)
    to_img(b3).save(OUT / "3A-blur.webp", "WEBP", quality=78)
    # Open Graph image: whole party scene at 1200x630
    a4 = load("4A")
    ch = round(W * 630 / 1200)
    y0 = max(0, min(H - ch, 40))
    og = to_img(a4[y0:y0 + ch]).resize((1200, 630), Image.LANCZOS)
    og.save(OUT.parent / "og.jpg", "JPEG", quality=86, optimize=True, progressive=True)
    print("base: done")


def jeep_mask(a1):
    """Soft alpha of the jeep + family. rembg (isnet) is cached because it is slow."""
    cache = CACHE / "jeep_isnet.png"
    cache2 = CACHE / "jeep_u2net.png"
    if not cache.exists() or not cache2.exists():
        from rembg import new_session, remove
        im = to_img(a1)
        remove(im, session=new_session("isnet-general-use"), only_mask=True).save(cache)
        remove(im, session=new_session("u2net"), only_mask=True).save(cache2)
    m1 = np.asarray(Image.open(cache)).astype(np.float32) / 255
    m2 = np.asarray(Image.open(cache2)).astype(np.float32) / 255
    hard = ((m1 > 0.33) | ((m2 > 0.75) & (m1 > 0.06))).astype(np.uint8)
    hard = drop_specks(hard, 20000)
    hard = close(hard, 3)
    hard = fill_holes(hard, 9000)
    # the wheels are part of the jeep even where rembg was unsure
    for wv in GEO["jeep"]["wheels"].values():
        hard = np.maximum(hard, (disc(wv["cx"], wv["cy"], wv["r"] + 3) > 0.5).astype(np.uint8))
    return hard


def make_plate(a1, hole):
    """Clean background plate for 1A when 1A-bg.png isn't supplied.

    The scene is built from horizontal bands (sky, hills, grass, road), so each row of
    the hole is filled by blending between the colours just left and right of it.
    That keeps the horizon and road running straight through without the smears or
    repeated shapes that generic inpainting gives. A fine paper grain and a faint
    watercolour wash are added on top so it doesn't look airbrushed."""
    hole = hole.astype(bool)
    src = cv2.GaussianBlur(a1, (0, 0), sigmaX=6, sigmaY=14)   # boundary colours, averaged over a few px/rows
    fill = a1.copy()
    for y in range(H):
        row = hole[y]
        if not row.any():
            continue
        xs = np.flatnonzero(np.diff(np.concatenate([[0], row.astype(np.int8), [0]])))
        for s0, s1 in zip(xs[0::2], xs[1::2]):        # each run of hole pixels [s0, s1)
            l = max(0, s0 - 18)
            r = min(W - 1, s1 + 17)
            cl, cr = src[y, l], src[y, r]
            t = np.linspace(0, 1, s1 - s0)[:, None]
            t = t * t * (3 - 2 * t)                    # smooth, no hard midpoint
            fill[y, s0:s1] = cl * (1 - t) + cr * t
    # soften row-to-row differences inside the hole only
    sm = cv2.GaussianBlur(fill, (0, 0), 9)
    hf = feather(hole.astype(np.float32), 3)[..., None]
    fill = fill * (1 - hf) + sm * hf
    # Brush texture: high-pass detail from clean parts of the painting's right edge,
    # laid down band by band (sky / grass / road) in randomly flipped, offset tiles.
    rng = np.random.default_rng(7)
    hp = a1 - cv2.GaussianBlur(a1, (0, 0), 4)

    def quilt(x0, y0, x1, y1):
        tile = hp[y0:y1, x0:x1]
        th, tw = tile.shape[:2]
        acc = np.zeros((H, W, 3), np.float32)
        wsum = np.zeros((H, W, 1), np.float32)
        win = np.outer(np.hanning(th + 2)[1:-1], np.hanning(tw + 2)[1:-1]).astype(np.float32)[..., None]
        step_y, step_x = th // 2, tw // 2
        for gy0 in range(-step_y, H, step_y):
            for gx0 in range(-step_x, W, step_x):
                t = tile
                if rng.random() < 0.5:
                    t = t[:, ::-1]
                oy = gy0 + int(rng.integers(-step_y // 3, step_y // 3 + 1))
                ox = gx0 + int(rng.integers(-step_x // 3, step_x // 3 + 1))
                ya, yb = max(0, oy), min(H, oy + th)
                xa, xb = max(0, ox), min(W, ox + tw)
                if ya >= yb or xa >= xb:
                    continue
                acc[ya:yb, xa:xb] += t[ya - oy:yb - oy, xa - ox:xb - ox] * win[ya - oy:yb - oy, xa - ox:xb - ox]
                wsum[ya:yb, xa:xb] += win[ya - oy:yb - oy, xa - ox:xb - ox]
        return acc / np.maximum(wsum, 1e-3) * 1.35      # overlap averaging flattens contrast; restore some

    yy = np.arange(H, dtype=np.float32)[:, None, None]
    band = lambda a, b: np.clip((yy - a) / 60 + 0.5, 0, 1) * np.clip((b - yy) / 60 + 0.5, 0, 1)
    tex = (quilt(2300, 30, 2700, 330) * band(-100, 560) +
           quilt(2430, 800, 2740, 1010) * band(560, 1160) * 0.9 +
           quilt(2300, 1190, 2700, 1420) * band(1160, 1700))
    fill = np.clip(fill + tex, 0, 1)
    soft = feather(hole.astype(np.float32), 5)[..., None]
    return a1 * (1 - soft) + fill * soft


def step_jeep():
    a1 = load("1A")
    g = GEO["jeep"]
    hard = jeep_mask(a1)
    alpha = feather(hard, 0.9)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    leg = feather(poly(g["leg"]), 1.2)
    holes = np.zeros((H, W), np.float32)
    info = {}
    for name, wv in g["wheels"].items():
        cx, cy, r = wv["cx"], wv["cy"], wv["r"]
        hole = disc(cx, cy, r + 2)
        if name == "rear":
            hole = hole * (1 - leg)            # Mum's shin and boot stay on the body, in front of the tyre
        holes = np.maximum(holes, hole)

        # --- wheel sprite (square crop around the hub)
        S = int(r + 7)
        x0, y0 = cx - S, cy - S
        crop = a1[y0:y0 + 2 * S, x0:x0 + 2 * S].copy()
        a_s = disc(S, S, r + 4, shape=(2 * S, 2 * S), soft=2.0)
        if name == "rear":
            occ = dilate(poly(g["leg"])[y0:y0 + 2 * S, x0:x0 + 2 * S], 5).astype(np.float32)
            occ = feather(occ, 1.5)
            acc = np.zeros_like(crop)
            cnt = np.zeros((2 * S, 2 * S), np.float32)
            for ang in (72, 144, 216, 288, 36, 108, 180, 252, 324):
                M = cv2.getRotationMatrix2D((S, S), ang, 1.0)
                rot = cv2.warpAffine(crop, M, (2 * S, 2 * S), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
                rocc = cv2.warpAffine(occ, M, (2 * S, 2 * S), flags=cv2.INTER_LINEAR, borderValue=1.0)
                valid = np.clip(1 - rocc * 1.5, 0, 1) * occ
                acc += rot * valid[..., None]
                cnt += valid
            fill = acc / np.maximum(cnt, 1e-4)[..., None]
            have = np.clip(cnt * 4, 0, 1)[..., None]
            crop = crop * (1 - occ[..., None]) + (fill * have + crop * (1 - have)) * occ[..., None]
            # The boot hides the hub centre at every angle, so borrow the front wheel's hub
            fw = g["wheels"]["front"]
            k = r / fw["r"]
            Sf = int(S / k) + 2
            fcrop = a1[fw["cy"] - Sf:fw["cy"] + Sf, fw["cx"] - Sf:fw["cx"] + Sf]
            fcrop = cv2.resize(fcrop, (round(2 * Sf * k), round(2 * Sf * k)), interpolation=cv2.INTER_AREA)
            c = fcrop.shape[0] // 2
            fcrop = fcrop[c - S:c + S, c - S:c + S]
            hub = disc(S, S, r * 0.5, shape=(2 * S, 2 * S), soft=10)[..., None]
            crop = crop * (1 - hub) + fcrop * hub
        rgba = np.dstack([crop, a_s])
        save_webp(rgba, f"wheel-{name}", q=88)
        info[name] = {"box": [x0, y0, x0 + 2 * S, y0 + 2 * S], "cx": cx, "cy": cy, "r": r}

    body_alpha = alpha * (1 - holes)
    box = sprite(a1, body_alpha, "jeep-body", pad=4)

    # --- background plate
    bg = load("1A-bg")
    sh = g["shadow"]
    shadow = ((xx - sh["cx"]) / sh["rx"]) ** 2 + ((yy - sh["cy"]) / sh["ry"]) ** 2 <= 1
    hole = np.maximum(dilate(hard, 22), shadow.astype(np.uint8))
    overlay(a1, hole, "jeep_hole", (1, 0, 1))
    if bg is None:
        bg = make_plate(a1, hole)
        manifest["plateGenerated"] = True
    else:
        # take only what was behind the jeep from 1A-bg; keep the original painting everywhere else
        bg = align(bg, a1, 1 - dilate(hard, 70), "1A-bg")
        soft = feather(hole.astype(np.float32), 6)[..., None]
        bg = a1 * (1 - soft) + bg * soft
        manifest["plateGenerated"] = False
    save_webp(bg, "1A-plate")

    manifest["jeep"] = {"body": box, "wheels": info}
    overlay(a1, body_alpha, "jeep_body_alpha", (0, 1, 0))
    to_img(bg).resize((W // 2, H // 2)).save(DBG / "plate.png")
    print("jeep: done (plate %s)" % ("generated" if manifest["plateGenerated"] else "from 1A-bg"))


def step_adam():
    """Adam's binoculars (+ gripping hand) as a sprite, and a patch for the spot they leave."""
    a1 = load("1A")
    g = GEO["adam"]
    region = poly(g["bino"])
    hsv = cv2.cvtColor(a1, cv2.COLOR_RGB2HSV)            # H 0..360, S/V 0..1
    v, s, h = hsv[..., 2], hsv[..., 1], hsv[..., 0]
    r_, g_, b_ = a1[..., 0], a1[..., 1], a1[..., 2]
    # binocular body: dark, low-saturation grey-green (the khaki shirt is warmer and lighter)
    dark = (v < 0.5) & (s < 0.42)
    bluish = (b_ > r_ + 0.03) & (v < 0.85)
    hand = poly(g["hand"]).astype(bool)
    skin = hand & (r_ > 0.7) & (r_ > b_ + 0.12)
    m = region & (dark | bluish | skin)
    m = close(m, 4)
    m = fill_holes(m, 3000)
    m = drop_specks(m, 300)
    alpha = feather(dilate(m, 1), 1.0)
    box = sprite(a1, alpha, "adam-bino", pad=3, q=90)

    b1 = load("1B")
    patch_mask = dilate(m, 9)
    x0, y0, x1, y1 = bbox(patch_mask, 24)
    local = (a1[y0:y1, x0:x1] * 255).astype(np.uint8)
    pm = patch_mask[y0:y1, x0:x1]
    fixed = cv2.inpaint(local, pm, 11, cv2.INPAINT_TELEA).astype(np.float32) / 255
    patched = a1.copy()
    patched[y0:y1, x0:x1] = fixed
    # Behind the binoculars is the right half of Adam's shirt. Rebuild it by mirroring
    # the left half across the button line, then redraw the outline along its edge.
    ax = g["torsoAxis"]
    xs = np.clip(2 * ax - np.arange(W), 0, W - 1)
    mirrored = a1[:, xs]
    torso = feather(poly(g["torsoR"]), 1.5)[..., None]
    patched = patched * (1 - torso) + mirrored * torso
    # the mirror also copies his other fist; paint shirt over it
    fist = poly(g["mirroredFist"])
    sx0, sy0, sx1, sy1 = g["shirtSample"]
    shirt = patched[sy0:sy1, sx0:sx1].reshape(-1, 3).mean(0)
    fx0, fy0, fx1, fy1 = bbox(dilate(fist, 24))
    loc = patched[fy0:fy1, fx0:fx1].copy()
    outside = (poly(g["torsoR"])[fy0:fy1, fx0:fx1] == 0)
    loc[outside] = shirt                                  # only shirt may flow into the hole
    filled = cv2.inpaint((loc * 255).astype(np.uint8), fist[fy0:fy1, fx0:fx1], 12, cv2.INPAINT_TELEA).astype(np.float32) / 255
    grain = np.random.default_rng(3).normal(0, 0.012, filled.shape).astype(np.float32)
    filled = cv2.GaussianBlur(filled, (0, 0), 2) + cv2.GaussianBlur(grain, (0, 0), 0.8)
    fm = feather(fist, 3)[fy0:fy1, fx0:fx1][..., None]
    patched[fy0:fy1, fx0:fx1] = patched[fy0:fy1, fx0:fx1] * (1 - fm) + filled * fm
    line = np.zeros((H, W), np.float32)
    cv2.polylines(line, [np.array(g["torsoEdge"], np.int32)], False, 1.0, 4, cv2.LINE_AA)
    line = feather(line, 0.8)[..., None] * 0.8
    patched = patched * (1 - line) + np.array([0.37, 0.29, 0.25], np.float32) * line
    pa = feather(dilate(m, 12), 4.0)
    pbox = sprite(patched, pa, "adam-patch", pad=2, q=88)
    manifest["adam"] = {"bino": box, "patch": pbox, "has1B": b1 is not None}

    if b1 is not None:
        # Adam with the binoculars up, from 1B — only his region, with a soft edge, so the
        # site can crossfade just Adam while Mum and Dad stay put.
        ax0, ay0, ax1, ay1 = g["box"]
        keep = np.ones((H, W), np.uint8)
        keep[max(0, ay0 - 90):ay1 + 90, max(0, ax0 - 90):ax1 + 90] = 0
        b1 = align(b1, a1, keep, "1B")
        region = np.zeros((H, W), np.float32)
        cv2.ellipse(region, ((ax0 + ax1) // 2, (ay0 + ay1) // 2), ((ax1 - ax0) // 2 + 10, (ay1 - ay0) // 2 + 20), 0, 0, 360, 1.0, -1)
        region = feather(region, 16)
        manifest["adam"]["lift1B"] = sprite(b1, region, "adam-1b", pad=2, q=88)
        overlay(a1, region, "adam_1b_region", (0, 1, 1))
    overlay(a1, alpha, "adam_bino", (0, 0, 1), scale=1.0)
    print("adam: done")


def step_party():
    a3, a4 = load("3A"), load("4A")
    g = GEO["savanna"]
    l3 = lab(cv2.GaussianBlur(a3, (0, 0), 1.4))
    l4 = lab(cv2.GaussianBlur(a4, (0, 0), 1.4))
    dE = np.linalg.norm(l4 - l3, axis=2)
    dL = l3[..., 0] - l4[..., 0]                 # >0 where 4A is darker (painted text)
    hsv4 = cv2.cvtColor(a4, cv2.COLOR_RGB2HSV)
    hue, sat, val = hsv4[..., 0], hsv4[..., 1], hsv4[..., 2]
    golden = (hue > 18) & (hue < 52) & (sat > 0.25) & (val > 0.45)   # the grass/sky palette

    def boxmask(b):
        m = np.zeros((H, W), np.uint8)
        x0, y0, x1, y1 = b
        m[y0:y1, x0:x1] = 1
        return m

    union = np.zeros((H, W), np.float32)
    party = {}

    def element(id_, b, kind):
        inb = boxmask(b)
        if kind == "text":
            m = inb & (((dL > 9) & (dE > 14)) | (dE > 30))
            m = close(m, 2)
            m = drop_specks(m, 30)
            m = dilate(m, 2)
            alpha = feather(m, 0.9)
        else:
            colourful = ~golden
            strong = 28 if kind in ("bunting", "balloon") else 42   # orange flags/balloons sit in the golden range
            m = inb & (dE > 20) & (colourful | (dE > strong))
            m = close(m, 7 if kind != "bunting" else 5)
            m = fill_holes(m, 6000)
            m = drop_specks(m, 160 if kind != "balloon" else 60)
            m = dilate(m, 3)
            alpha = feather(m, 1.4)
        nonlocal union
        union = np.maximum(union, dilate(m, 8).astype(np.float32))
        party[id_] = {"box": sprite(a4, alpha, f"party-{id_}", pad=3, q=88), "kind": kind}
        return alpha

    dbg = np.zeros((H, W), np.float32)
    for k, b in g["text"].items():
        dbg = np.maximum(dbg, element(k, b, "text"))
    for e in g["bunting"]:
        dbg = np.maximum(dbg, element(e["id"], e["box"], "bunting"))
    for e in g["balloons"]:
        dbg = np.maximum(dbg, element(e["id"], e["box"], "balloon"))
    for e in g["hats"]:
        dbg = np.maximum(dbg, element(e["id"], e["box"], "hat"))
        party[e["id"]].update({"at": e["at"], "on": e["on"]})
    for e in g["gifts"]:
        dbg = np.maximum(dbg, element(e["id"], e["box"], "gift"))

    M = feather(union, 6)[..., None]
    noparty = a4 * (1 - M) + a3 * M
    save_webp(noparty, "4A-noparty")
    manifest["party"] = party
    overlay(a4, dbg, "party_masks", (0, 0.4, 1))
    to_img(noparty).resize((W // 2, H // 2)).save(DBG / "4A_noparty.png")
    print("party: done (%d pieces)" % len(party))


def step_portrait():
    """9:16 paintings for phones. P3 = the living savanna, P4 = the party invitation (a different
    composition). Cut P4's party pieces and text out by colour within their boxes, and paint
    them out of P4 to get a party-free base they can arrive on, one by one."""
    G = GEO["portrait"]
    PW, PH = G["size"]
    p3, p4 = load_portrait("P3", PW, PH), load_portrait("P4", PW, PH)
    if p3 is None or p4 is None:
        print("portrait: P3/P4 not found, skipped")
        return
    hsv = cv2.cvtColor(p4, cv2.COLOR_RGB2HSV)
    hue, sat, val = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    golden = (hue > 16) & (hue < 52) & (sat > 0.22) & (val > 0.42)
    mu = cv2.blur(val, (9, 9))
    smooth_ = np.sqrt(np.maximum(cv2.blur(val * val, (9, 9)) - mu * mu, 0))   # local texture (std of brightness)
    union = np.zeros((PH, PW), np.uint8)
    pieces = {}

    def boxm(b):
        m = np.zeros((PH, PW), np.uint8)
        m[b[1]:b[3], b[0]:b[2]] = 1
        return m

    def cut(id_, b, kind, ovals=None):
        nonlocal union
        inb = boxm(b)
        if ovals:
            # balloons: marked by hand as ovals (their colours overlap the sky and grass too much)
            m = np.zeros((PH, PW), np.uint8)
            for cx, cy, rx, ry in ovals:
                cv2.ellipse(m, (cx, cy), (rx, ry), 0, 0, 360, 1, -1)
                cv2.line(m, (cx, cy + ry), (cx, cy + ry + 6), 1, 4)          # the knot
            m = dilate(m, 2)
            alpha = feather(m, 1.2)
            union = np.maximum(union, m)
            # draw strings gathering below the cluster, so the balloons can float anywhere
            strings = np.zeros((PH, PW), np.float32)
            mx = sum(o[0] for o in ovals) / len(ovals)
            bottom = max(o[1] + o[3] for o in ovals) + 150
            for cx, cy, rx, ry in ovals:
                a, b = (cx, cy + ry + 6), (int(mx + (cx - mx) * 0.2), bottom)
                mid = (int((a[0] + b[0]) / 2 + (cx - mx) * 0.15 + 6), int((a[1] + b[1]) / 2))
                cv2.polylines(strings, [np.array([a, mid, b], np.int32)], False, 1.0, 2, cv2.LINE_AA)
            strings = np.clip(strings, 0, 1) * (1 - alpha) * 0.85
            colour = np.array([0.42, 0.33, 0.27], np.float32)
            rgb = p4 * alpha[..., None] + colour * strings[..., None]
            tot = np.clip(alpha + strings, 0, 1)
            rgb = rgb / np.maximum(tot, 1e-4)[..., None]
            x0, y0, x1, y1 = bbox(tot, 2)
            to_img(np.dstack([rgb[y0:y1, x0:x1], tot[y0:y1, x0:x1]])).save(OUT / f"pparty-{id_}.webp", "WEBP", quality=88, alpha_quality=90, method=6)
            pieces[id_] = {"box": [x0, y0, x1, y1], "kind": kind}
            return alpha
        if kind == "text":
            # dark brown lettering (and the olive leaf flourishes) on light sky
            m = inb & (((val < 0.62) & (sat > 0.18)) | (val < 0.45))
            m = close(m, 2)
            m = drop_specks(m, 12)
            m = dilate(m, 2)
            alpha = feather(m, 0.8)
        else:
            colourful = (~golden) & (sat > 0.2) & (val > 0.25)
            outline = val < 0.42
            if kind == "bunting":
                # orange flags share the sky's hue family but are far more saturated, and flat washes
                orange = (hue >= 4) & (hue <= 26) & (sat > 0.55) & (val > 0.6)
                m = inb & (colourful | orange)
            else:
                m = inb & (colourful | outline)
            m = close(m, 5 if kind != "bunting" else 3)
            m = fill_holes(m, 4000)
            m = drop_specks(m, 30 if kind != "gift" else 60)
            m = dilate(m, 2)
            alpha = feather(m, 1.1)
        union = np.maximum(union, m)
        x0, y0, x1, y1 = bbox(alpha, 2, (PH, PW))
        rgba = np.dstack([p4[y0:y1, x0:x1], alpha[y0:y1, x0:x1]])
        to_img(rgba).save(OUT / f"pparty-{id_}.webp", "WEBP", quality=88, alpha_quality=90, method=6)
        pieces[id_] = {"box": [x0, y0, x1, y1], "kind": kind}
        return alpha

    dbg = np.zeros((PH, PW), np.float32)
    for k, b in G["text"].items():
        dbg = np.maximum(dbg, cut(k, b, "text"))
    for e in G["bunting"]:
        dbg = np.maximum(dbg, cut(e["id"], e["box"], "bunting"))
    for e in G["balloons"]:
        dbg = np.maximum(dbg, cut(e["id"], e["box"], "balloon", e.get("ovals")))
    for e in G["hats"]:
        al = cut(e["id"], e["box"], "hat")
        dbg = np.maximum(dbg, al)
        pieces[e["id"]]["at"] = e["at"]
        # where the brim really is (the widest solid row near the bottom), so the hat can sit on a head
        x0, y0, x1, y1 = pieces[e["id"]]["box"]
        sub = al[y0:y1, x0:x1] > 0.5
        widths = sub.sum(1)
        rows = np.flatnonzero(widths >= 0.55 * widths.max())
        by = int(rows.max())
        bx = float(np.flatnonzero(sub[by]).mean())
        pieces[e["id"]]["brim"] = [round(x0 + bx, 1), y0 + by]
    for e in G["gifts"]:
        dbg = np.maximum(dbg, cut(e["id"], e["box"], "gift"))

    # the party-free base: paint everything out (it is only seen briefly, under the reveals)
    hole = dilate(union, 5)
    base = cv2.inpaint((p4 * 255).astype(np.uint8), hole, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255
    base = p4 * (1 - feather(hole, 2)[..., None]) + base * feather(hole, 2)[..., None]
    for name, img, q in (("P3", p3, 84), ("P4-noparty", base, 84)):
        to_img(img).save(OUT / f"{name}-{PW}.webp", "WEBP", quality=q, method=6)
    blur = cv2.GaussianBlur(cv2.resize(p3, (PW // 2, PH // 2), interpolation=cv2.INTER_AREA), (0, 0), 7)
    to_img(blur).save(OUT / "P3-blur.webp", "WEBP", quality=78)
    to_img(cv2.GaussianBlur(cv2.resize(p4, (54, 96), interpolation=cv2.INTER_AREA), (0, 0), 2)).save(OUT / "P4-tiny.webp", "WEBP", quality=70)
    manifest["portrait"] = {"size": [PW, PH], "party": pieces}
    o = p4.copy() * (1 - 0.55 * dbg[..., None]) + np.array([0, 0.4, 1], np.float32) * 0.55 * dbg[..., None]
    to_img(o).resize((PW // 2, PH // 2)).save(DBG / "portrait_masks.png")
    to_img(base).resize((PW // 2, PH // 2)).save(DBG / "portrait_noparty.png")
    print("portrait: done (%d pieces)" % len(pieces))


def step_phonefx():
    """Extra life for the phone painting (P3): the elephants become sprites so they can really
    walk (their spot is painted out behind them), and a small copy of a lioness becomes the cubs."""
    G = GEO["portrait"]
    PW, PH = G["size"]
    p3 = load_portrait("P3", PW, PH)
    from rembg import new_session, remove
    sess = None

    def cutmask(name, box):
        nonlocal sess
        cache = CACHE / f"p3_{name}_mask.png"
        if not cache.exists():
            sess = sess or new_session("isnet-general-use")
            remove(to_img(p3[box[1]:box[3], box[0]:box[2]]), session=sess, only_mask=True).save(cache)
        m = np.zeros((PH, PW), np.float32)
        m[box[1]:box[3], box[0]:box[2]] = np.asarray(Image.open(cache)).astype(np.float32) / 255
        return m

    fx = G["fx"]
    ele = cutmask("ele", fx["elephantsBox"])
    hard = drop_specks(fill_holes((ele > 0.4).astype(np.uint8), 3000), 400)
    alpha = feather(hard, 0.9)
    split = fx["babySplitX"]                     # the far-left baby walks on its own
    left = alpha.copy(); left[:, split:] = 0
    right = alpha.copy(); right[:, :split] = 0
    out = {}
    for name, a in (("eleBaby", left), ("eleFamily", right)):
        x0, y0, x1, y1 = bbox(a, 2)
        to_img(np.dstack([p3[y0:y1, x0:x1], a[y0:y1, x0:x1]])).save(OUT / f"pfx-{name}.webp", "WEBP", quality=88, alpha_quality=90, method=6)
        out[name] = [x0, y0, x1, y1]

    # paint the elephants out of the background, with grass grain so the gap isn't smooth
    # The elephants only walk a little way right, so only the strip behind them is ever seen.
    # Fill each row with the grass colour just right of the gap (the painting's left edge is
    # white paper, so don't sample there), smooth it, and lay real grass texture on top.
    hole = dilate(hard, 9).astype(bool)
    fill = p3.copy()
    for y in range(PH):
        row = hole[y]
        if not row.any():
            continue
        xs = np.flatnonzero(np.diff(np.concatenate([[0], row.astype(np.int8), [0]])))
        for s0, s1 in zip(xs[0::2], xs[1::2]):
            ref = p3[y, min(PW - 1, s1 + 4):min(PW, s1 + 60)]
            ok = ~hole[y, min(PW - 1, s1 + 4):min(PW, s1 + 60)]
            fill[y, s0:s1] = np.median(ref[ok], 0) if ok.sum() > 5 else p3[y, min(PW - 1, s1 + 4)]
    sm = cv2.GaussianBlur(fill, (0, 0), sigmaX=3, sigmaY=8)
    gx0, gy0, gx1, gy1 = fx["grainBox"]
    hp = p3[gy0:gy1, gx0:gx1] - cv2.GaussianBlur(p3[gy0:gy1, gx0:gx1], (0, 0), 3)
    grain = np.tile(np.concatenate([hp, hp[:, ::-1]], 1), (PH // hp.shape[0] + 1, PW // (2 * hp.shape[1]) + 1, 1))[:PH, :PW]
    fill = np.clip(sm + grain, 0, 1)
    soft = feather(hole.astype(np.float32), 4)[..., None]
    plate = p3 * (1 - soft) + fill * soft
    to_img(plate).save(OUT / f"P3-plate-{PW}.webp", "WEBP", quality=84, method=6)

    # cubs: the left lioness, small
    lm = cutmask("lionessL", fx["lionessBox"])
    la = feather(drop_specks((lm > 0.45).astype(np.uint8), 200), 0.8)
    x0, y0, x1, y1 = bbox(la, 2)
    to_img(np.dstack([p3[y0:y1, x0:x1], la[y0:y1, x0:x1]])).save(OUT / "pfx-cub.webp", "WEBP", quality=88, alpha_quality=90, method=6)
    out["cub"] = [x0, y0, x1, y1]
    manifest.setdefault("portrait", {})["fx"] = out
    to_img(plate).resize((PW // 2, PH // 2)).save(DBG / "p3_plate.png")
    print("phonefx: done")


def load_portrait(stem, PW, PH):
    p = find(stem)
    if p is None:
        return None
    im = Image.open(p).convert("RGB")
    if im.size != (PW, PH):
        im = im.resize((PW, PH), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255.0
    if stem == "P4" and "giraffeFix" in GEO["portrait"]:
        a = fix_giraffe(a, GEO["portrait"]["giraffeFix"])
    return a


STEPS = {"base": step_base, "jeep": step_jeep, "adam": step_adam, "party": step_party, "portrait": step_portrait, "phonefx": step_phonefx}

if __name__ == "__main__":
    for p in ("1A", "2A", "3A", "4A"):
        if find(p) is None:
            sys.exit(f"missing assets/{p}.png")
    chosen = sys.argv[1:] or list(STEPS)
    for name in chosen:
        STEPS[name]()
    manifest["size"] = [W, H]
    manifest["widths"] = list(WIDTHS)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=1))
    print("manifest ->", MANIFEST_PATH.relative_to(ROOT))
