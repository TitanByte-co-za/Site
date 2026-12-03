"""Render TitanByte's five-second showcase films with Chromium and FFmpeg."""
import argparse
from base64 import b64decode
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "site" / "assets" / "showcase"
FILMS = ("overview", "web", "inventory")
FPS = 30


class LocalFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def capture(page, film, moment, filename):
    data = page.evaluate(
        "([film, moment]) => { window.__FILM.seek(moment, film);"
        " return document.querySelector('canvas').toDataURL('image/png').split(',')[1]; }",
        [film, moment],
    )
    filename.write_bytes(b64decode(data))


def ffmpeg(*arguments):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *map(str, arguments)], check=True)


def render(page, scratch, pilot):
    duration = page.evaluate("window.__FILM.T_END")
    for film in FILMS:
        if pilot:
            for label, moment in (("opening", .79), ("change", 1.62), ("solution", 2.81), ("end", 4.65)):
                capture(page, film, moment, pilot / f"{film}-{label}.png")
            continue
        for index in range(FPS * duration):
            capture(page, film, index / FPS, scratch / f"frame-{index:03d}.png")
        clip = scratch / f"{film}-motion.mp4"
        ffmpeg("-framerate", FPS, "-i", scratch / "frame-%03d.png", "-c:v", "libx264",
               "-preset", "medium", "-crf", 25, "-pix_fmt", "yuv420p", "-an",
               "-movflags", "+faststart", clip)
        frame = scratch / "poster.png"
        poster = scratch / f"{film}-motion.webp"
        capture(page, film, 2.81, frame)
        ffmpeg("-i", frame, "-c:v", "libwebp", "-quality", 85, poster)
        for asset in (clip, poster):
            shutil.copyfile(asset, OUTPUT / asset.name)
        print(f"{film}: {clip.stat().st_size} bytes", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot", type=Path, help="Write four review frames per film instead of exporting MP4s")
    args = parser.parse_args()
    if args.pilot:
        args.pilot.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    chrome = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    handler = partial(LocalFiles, directory=ROOT)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as playwright, TemporaryDirectory(prefix="titanbyte-motion-") as directory:
                browser = playwright.chromium.launch(executable_path=str(chrome) if chrome.exists() else None)
                page = browser.new_page(viewport={"width": 960, "height": 540})
                page.goto(f"http://127.0.0.1:{server.server_port}/scripts/showcase-film.html?render=1")
                page.wait_for_function("window.__FILM?.ready")
                render(page, Path(directory), args.pilot)
                browser.close()
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    main()
