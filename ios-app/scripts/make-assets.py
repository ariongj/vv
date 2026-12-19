"""Draws the app icon and launch image from the platform's logo: the white V on the logo red.

Run from ios-app with Pillow installed: python3 scripts/make-assets.py
The App Store icon must be 1024 x 1024 with no transparency.
"""

from pathlib import Path

from PIL import Image

RED = (0xD7, 0x19, 0x20)
HERE = Path(__file__).resolve().parent.parent
LOGO = HERE.parent / "public" / "vv-logo.png"
ASSETS = HERE / "ios" / "App" / "App" / "Assets.xcassets"


def mark(size: int, share: float) -> Image.Image:
    """The logo red as an opaque square, with the V scaled to `share` of its side."""
    logo = Image.open(LOGO).convert("RGBA")
    logo = logo.crop(logo.getbbox())
    side = round(size * share)
    scale = side / max(logo.size)
    logo = logo.resize((round(logo.width * scale), round(logo.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), RED + (255,))
    canvas.alpha_composite(logo, ((size - logo.width) // 2, (size - logo.height) // 2))
    return canvas.convert("RGB")


mark(1024, 0.62).save(ASSETS / "AppIcon.appiconset" / "AppIcon-512@2x.png", optimize=True)
# The launch image fills the screen and is cropped at the sides, so the V stays small and centred.
splash = mark(2732, 0.2)
for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
    splash.save(ASSETS / "Splash.imageset" / name, optimize=True)
print("icon and launch image written")
