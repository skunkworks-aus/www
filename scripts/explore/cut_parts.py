"""Cut Skunkie into parts for explore.html.

Follows the real seams in assets/skunkie/skunkie-shrug@2x.webp, paints the sockets that were hidden behind
a neighbouring part, and packs everything into one sheet:
  assets/explore/parts.webp        colour
  assets/explore/parts-depth.webp  a soft height map, so parts have volume when they turn
Prints the PARTS table that explore.js needs. Run: python3 scripts/explore/cut_parts.py  (needs pillow numpy opencv-python)
"""
import json, os
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets')
art = np.array(Image.open(os.path.join(ROOT, 'skunkie/skunkie-shrug@2x.webp')).convert('RGBA')).astype(np.float32)
H, W = art.shape[:2]
# heal a scratch at the corner of his smile that is in the source render
scratch = np.zeros((H, W), np.uint8)
cv2.fillPoly(scratch, [np.array([(462, 372), (492, 366), (493, 384), (482, 408), (468, 408), (462, 392)])], 255)
dark = cv2.dilate((art[..., :3].mean(-1) < 178).astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
keep_out = np.zeros((H, W), np.uint8)
cv2.fillPoly(keep_out, [np.array([(495, 360), (560, 330), (560, 420), (478, 420), (484, 392)])], 255)
art[..., :3] = cv2.inpaint(art[..., :3].astype(np.uint8), cv2.bitwise_and(cv2.bitwise_and(scratch, dark), cv2.bitwise_not(keep_out)), 4, cv2.INPAINT_TELEA)
SS = 4


def curve(points, steps=12):
    """Catmull-Rom through the points."""
    p = np.array([points[0]] + list(points) + [points[-1]], float)
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for t in np.linspace(0, 1, steps, endpoint=False):
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


def area(*runs):
    """Antialiased mask of a polygon made from curves and straight runs."""
    pts = np.array([q for r in runs for q in r], float)
    m = np.zeros((H * SS, W * SS), np.uint8)
    cv2.fillPoly(m, [np.round(pts * SS).astype(np.int32)], 255)
    return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


CHIN = curve([(200, 462), (300, 452), (345, 449), (368, 446), (380, 448.5), (400, 451.5), (420, 450), (440, 445), (455, 436.5), (467, 423.5), (473, 415.5), (478, 415.5), (484, 424)])
SEAM_R = curve([(524, 440), (519, 449), (509, 455), (500, 465), (495, 480), (492.5, 500), (493.5, 520), (497, 540), (503, 555), (511, 566), (518.5, 573), (520.5, 590), (521, 610), (524, 640)])
SEAM_L = curve([(340, 455), (335, 464), (329, 476), (322.5, 495), (317.5, 515), (314.5, 535), (312.5, 560), (314.5, 580), (319.5, 600), (326.5, 610), (327, 640)])
WAIST = curve([(328, 690), (336.5, 698), (341, 708), (348.5, 725), (360, 744), (374, 757), (390, 761.5), (407, 758.5), (423, 748), (438, 734.5), (458, 717), (475, 705.5), (484, 697)])
TAIL = curve([(545, 780), (547.5, 796), (550.5, 815), (553, 830), (556.5, 860), (558, 892), (565, 903), (571, 919), (573.5, 935), (575, 946), (585.5, 964), (596, 988), (604.5, 1008), (613, 1026)])

masks = {
    'head': area(CHIN, [(700, 424), (700, 0), (0, 0), (0, 462)]),
    'torso': area([(340, 455)], CHIN[24:], [(500, 424), (524, 440)], SEAM_R, [(524, 690), (484, 702)], WAIST[::-1], SEAM_L[::-1]),
    'armL': area(SEAM_L, [(327, 700), (0, 700), (0, 454), (330, 454)]),
    'armR': area(SEAM_R, [(524, 700), (800, 700), (800, 440)]),
    'legs': area(WAIST, [(545, 697)], TAIL, [(613, 1030), (700, 1030), (700, 1280), (0, 1280), (0, 690)]),
    'tail': area(TAIL, [(800, 1026), (800, 700), (545, 700)]),
}


def layer(mask):
    out = art.copy()
    out[..., 3] *= mask
    return out


def over(top, under):
    a, b = top[..., 3:] / 255, under[..., 3:] / 255
    alpha = a + b * (1 - a)
    rgb = (top[..., :3] * a + under[..., :3] * b * (1 - a)) / np.maximum(alpha, 1e-4)
    return np.concatenate([rgb, alpha * 255], -1)


def socket(cx, cy, rx, ry, angle=0, ring=True, depth=0, direction=(0, 1)):
    """A dark joint with a lit ring: what you see when a part is lifted off."""
    img = np.zeros((H * 2, W * 2, 4), np.float32)
    c = (int(cx * 2), int(cy * 2))

    def ell(scale, colour, shift=(0, 0), thick=-1):
        layer = np.zeros((H * 2, W * 2), np.uint8)
        cv2.ellipse(layer, (c[0] + int(shift[0] * 2), c[1] + int(shift[1] * 2)), (int(rx * 2 * scale), int(ry * 2 * scale)), angle, 0, 360, 255, thick, cv2.LINE_AA)
        a = layer[..., None].astype(np.float32) / 255
        img[..., :3] = img[..., :3] * (1 - a) + np.array(colour, np.float32) * a
        img[..., 3:] = np.maximum(img[..., 3:], a * 255)
    for k in range(int(depth), 0, -1):  # the short tube behind the face
        shade = 20 + 22 * (1 - k / max(1, depth)) + (8 if k % 9 == 0 else 0)
        ell(1, (shade, shade, shade + 2), (direction[0] * k, direction[1] * k))
    ell(1, (62, 63, 67)); ell(.93, (30, 31, 34))
    if ring:
        ell(.74, (18, 190, 245), thick=max(3, int(min(rx, ry) * .28)))
        ell(.5, (16, 17, 20))
    return cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)


def cup():
    """Inside of the hip ring, where the waist sits."""
    m = area(WAIST[10:-8], [(478, 705)], curve([(478, 705), (445, 694), (408, 690), (370, 692), (338, 699)]))
    y = np.linspace(0, 1, H)[:, None]
    shade = 16 + 30 * np.clip((np.arange(H)[:, None] - 690) / 75, 0, 1)
    img = np.zeros((H, W, 4), np.float32)
    img[..., :3] = shade[..., None]
    img[..., 3] = m * 255
    return over(socket(408, 722, 42, 11, -2), img)


parts = {
    'tail': over(layer(masks['tail']), socket(561, 862, 15, 55, -5, ring=False, depth=9, direction=(1, 0))),
    'legs': over(layer(masks['legs']), cup()),
    'armL': over(layer(masks['armL']), socket(320, 528, 19, 57, 9)),
    'armR': layer(masks['armR']),
    'torso': over(over(layer(masks['torso']), socket(430, 416, 43, 15, -20, depth=34, direction=(-.25, 1))),
                  socket(510, 515, 19, 47, -6)),
    'head': layer(masks['head']),
}

SIZE, TALL = 1048, 960
sheet = np.zeros((TALL, SIZE, 4), np.float32)
depth = np.zeros((TALL, SIZE), np.float32)
table, shelves = {}, {}
x = y = shelf = 0
for name in ('legs', 'head', 'armL', 'armR', 'torso', 'tail'):
    img = parts[name]
    img[..., 3][img[..., 3] < 6] = 0
    # keep the main piece only: no stray pixels from a neighbour
    n, lab, stats, _ = cv2.connectedComponentsWithStats((img[..., 3] > 40).astype(np.uint8))
    keep = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    near = cv2.dilate((lab == keep).astype(np.uint8), np.ones((5, 5), np.uint8))
    img[..., 3] *= near
    ys, xs = np.where(img[..., 3] > 0)
    x0, x1, y0, y1 = xs.min() - 2, xs.max() + 3, ys.min() - 2, ys.max() + 3
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    w, h = x1 - x0, y1 - y0
    if x + w > SIZE:
        x, y, shelf = 0, y + shelf + 4, 0
    cut = img[y0:y1, x0:x1]
    solid = np.pad((cut[..., 3] > 128).astype(np.uint8), 1)
    d = cv2.distanceTransform(solid, cv2.DIST_L2, 5)[1:-1, 1:-1]
    d = np.sqrt(1 - (1 - np.clip(d / 70, 0, 1)) ** 2)
    if name == 'head':  # his nose comes forward
        gy, gx = np.mgrid[y0:y1, x0:x1]
        d = d * .62 + .38 * np.exp(-(((gx - 408) / 62) ** 2 + ((gy - 362) / 62) ** 2)) * (d > 0)
    d = cv2.GaussianBlur(d, (0, 0), 7)
    # fill colour outwards under transparent pixels, so smaller mip levels do not get dark edges
    rgb = cut[..., :3].copy(); a = cut[..., 3:] / 255
    num, den = rgb * a, a.copy()
    for s in (2, 6, 14):
        bn, bd = cv2.GaussianBlur(rgb * a, (0, 0), s), cv2.GaussianBlur(a, (0, 0), s)[..., None]
        num = np.where(den > .02, num, bn); den = np.where(den > .02, den, bd)
    cut = np.concatenate([np.clip(num / np.maximum(den, 1e-3), 0, 255), cut[..., 3:]], -1)
    sheet[y:y + h, x:x + w] = cut
    depth[y:y + h, x:x + w] = d * 255
    table[name] = [int(x), int(y), int(w), int(h), int(x0), int(y0)]
    x += w + 4
    shelf = max(shelf, h)
out = os.path.join(ROOT, 'explore')
Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(os.path.join(out, 'parts.webp'), quality=90, method=6, exact=True)
Image.fromarray(depth.astype(np.uint8)).resize((260, 240), Image.LANCZOS).save(os.path.join(out, 'parts-depth.webp'), quality=80, method=6)
print(json.dumps(table), y + shelf)
