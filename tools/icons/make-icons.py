"""生成 PWA 图标：蓝色渐变底 + 三道人字纹（晋升/逐级向上）。
输出到 web/assets/。只跑一次，产物直接入库。"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "web", "assets")
OUT = os.path.abspath(OUT)

SS = 4  # 超采样倍数，先画大图再缩，边缘才干净


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, c0=(9, 84, 160), c1=(58, 146, 226)):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x / size * 0.45 + y / size * 0.55)
            px[x, y] = lerp(c0, c1, t)
    return img


def chevron(draw, cx, apex_y, half_w, drop, width, color=(255, 255, 255)):
    left = (cx - half_w, apex_y + drop)
    right = (cx + half_w, apex_y + drop)
    apex = (cx, apex_y)
    draw.line([left, apex, right], fill=color, width=width, joint="curve")
    r = width / 2
    for p in (left, right):
        draw.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=color)


def make(size, rounded=True, scale=1.0, cnt=3, pad_bg=None):
    W = size * SS
    base = gradient(W)
    if rounded:
        mask = Image.new("L", (W, W), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, W - 1], radius=int(W * 0.22), fill=255)
        img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
        img.paste(base, (0, 0), mask)
    elif pad_bg:
        img = base.convert("RGBA")
    else:
        img = base.convert("RGBA")

    d = ImageDraw.Draw(img)
    cx = W / 2
    # 人字纹，自下而上收窄，表示逐级晋升；小尺寸减到两道人字，否则糊成一团
    if cnt >= 3:
        width, half, drop, top = int(W * 0.086 * scale), int(W * 0.30 * scale), int(W * 0.185 * scale), int(W * 0.205 * scale)
        shrink, lift = int(W * 0.055 * scale), int(W * 0.012 * scale)
    else:
        width, half, drop, top = int(W * 0.115 * scale), int(W * 0.30 * scale), int(W * 0.235 * scale), int(W * 0.255 * scale)
        shrink, lift = int(W * 0.060 * scale), int(W * 0.020 * scale)
    for i in range(cnt):
        y = top + i * drop
        chevron(d, cx, y, half - i * shrink, drop - i * lift, width)

    return img.resize((size, size), Image.LANCZOS)


def save(img, name):
    p = os.path.join(OUT, name)
    img.save(p, optimize=True)
    print("%-28s %6d B" % (name, os.path.getsize(p)))


os.makedirs(OUT, exist_ok=True)
save(make(512), "icon-512.png")
save(make(192), "icon-192.png")
# iOS 不支持透明，主屏图标必须满底不透明；圆角由系统自己裁
save(make(180, rounded=False).convert("RGB"), "apple-touch-icon.png")  # 无 alpha 通道，iOS 最稳
save(make(32, cnt=2), "favicon-32.png")
# maskable：满底不透明 + 内容收到安全区（80%），桌面图标被裁成圆/方形都不切内容
save(make(512, rounded=False, scale=0.78), "icon-maskable-512.png")
print("输出目录:", OUT)
