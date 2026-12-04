"""Capture public partner websites and render ten-second Partner Journal films."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "site/assets/partners"
CHROME = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
PIZZA = "https://petervpizza.co.za"
BUDDY = "https://promoafrica.com/brandbuddy.co.za"
SHOTS = {
    "peter-v-pizzeria": [
        (PIZZA + "/", None),
        (PIZZA + "/menu/?category=pizza", "#menu-category-heading"),
        (PIZZA + "/contact/", "#contact-options"),
    ],
    "brandbuddy-promotions": [
        (BUDDY + "/", None),
        (BUDDY + "/catalogue/corporate-gifts/drinkware", None),
        (BUDDY + "/", ".branding-stage img[src*=embroidery]"),
    ],
}


def ffmpeg(*args):
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *map(str, args)], check=True)


def capture(page, url, focus, path):
    response = page.goto(url, wait_until="domcontentloaded", timeout=45000)
    if not response or not response.ok:
        raise RuntimeError(f"Could not capture {url}")
    page.locator("body").wait_for()
    if url == BUDDY + "/" and not focus:
        page.wait_for_function("""() => {
            const banner = document.querySelector('.bg-img-hero .slick-current img');
            return banner?.complete && banner.naturalWidth > 0;
        }""", timeout=25000)
    if url.startswith(PIZZA):
        close = page.get_by_role("button", name="Close cookie popup without accepting analytics")
        if url == PIZZA + "/":
            close.click(timeout=8000)
        elif close.is_visible():
            close.click()
    if focus:
        page.locator(focus).first.evaluate(
            "(element) => element.scrollIntoView({ block: 'center', behavior: 'instant' })",
            timeout=12000,
        )
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(1250)
    page.screenshot(path=path, animations="disabled")


def share_card(landing, logo, destination):
    with Image.open(landing) as original, Image.open(logo) as original_logo:
        card = Image.new("RGB", (1200, 630), "#101c39")
        image = original.convert("RGB")
        image.thumbnail((1172, 564), Image.Resampling.LANCZOS)
        card.paste(image, ((1200 - image.width) // 2, 10))
        mark = original_logo.convert("RGBA")
        mark.thumbnail((120, 29), Image.Resampling.LANCZOS)
        card.paste(mark, ((1200 - mark.width) // 2, 580), mark)
        card.save(destination, quality=91, optimize=True)


def main():
    with sync_playwright() as playwright, TemporaryDirectory(prefix="titanbyte-partners-") as folder:
        browser = playwright.chromium.launch(executable_path=str(CHROME) if CHROME.exists() else None)
        page = browser.new_page(viewport={"width": 1200, "height": 630}, reduced_motion="reduce")
        scratch = Path(folder)
        logo = scratch / "titanbyte.png"
        svg = (OUTPUT.parent / "logo-primary-dark.svg").read_text(encoding="utf-8")
        page.set_content('<body style="margin:0;width:230px">'+svg+'</body>')
        page.locator("svg").screenshot(path=logo, omit_background=True)
        for slug, shots in SHOTS.items():
            images = []
            for index, (url, focus) in enumerate(shots):
                path = scratch / f"{slug}-{index}.png"
                capture(page, url, focus, path)
                images.append(path)
                print(f"Captured {url} {focus or ''}", flush=True)
            share_card(images[0], logo, OUTPUT / f"{slug}-share.jpg")
            with Image.open(images[0]) as poster:
                poster.save(OUTPUT / f"{slug}-poster.webp", quality=87)
            inputs = [argument for image in images for argument in ("-i", image)]
            frames = (84, 84, 72)
            filters = [
                f"[{index}:v]scale=2400:-1,zoompan=z='1.001+on*0.00028':"
                f"x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d={length}:s=1200x630:fps=24,"
                f"format=yuv420p[shot{index}]"
                for index, length in enumerate(frames)
            ]
            filters.append("[shot0][shot1][shot2]concat=n=3:v=1:a=0[film]")
            ffmpeg(*inputs, "-filter_complex_threads", "1", "-filter_complex", ";".join(filters),
                   "-map", "[film]", "-c:v", "libx264", "-crf", "22", "-preset", "medium",
                   "-movflags", "+faststart", "-an", OUTPUT / f"{slug}-showcase.mp4")
        browser.close()


if __name__ == "__main__":
    main()
