"""Draw an original, silent football exercise for engineering and public illustration."""
import argparse
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw

WIDTH, HEIGHT = 960, 540
FPS, SECONDS = 24, 6


def draw_frame(time):
    image = Image.new("RGB", (WIDTH, HEIGHT), "#193d32")
    pen = ImageDraw.Draw(image)
    for stripe in range(10):
        left = 32 + 90 * stripe
        pen.rectangle((left, 28, left + 89, HEIGHT - 28), fill=("#205040", "#235443")[stripe % 2])
    chalk = "#a3b8a4"
    pen.rectangle((32, 28, 928, 512), outline=chalk, width=2)
    pen.line((480, 28, 480, 512), fill=chalk, width=2)
    pen.ellipse((412, 202, 548, 338), outline=chalk, width=2)
    pen.ellipse((478, 268, 482, 272), fill=chalk)
    for edge, sign in ((32, 1), (928, -1)):
        for depth, height in ((143, 124), (48, 58)):
            x = edge + depth * sign
            pen.line([(edge, 270-height), (x, 270-height), (x, 270+height), (edge, 270+height)], fill=chalk, width=2)
    phase = min(1.0, time / 4)
    support = (round(592 + 86 * phase), round(130 - 27 * phase))
    receiver = (round(475 + 18 * phase), round(255 - 16 * phase))
    home = [(165, 275), (320, 332), receiver, support, (744, 300)]
    away = [(833, 268), (686, 212), (round(565 - phase * 43), 219), (425, 365), (318, 188)]
    for positions, fill, rim in ((away, "#d68e69", "#663b30"), (home, "#cdf17e", "#485a31")):
        for x, y in positions:
            pen.ellipse((x-10, y-6, x+15, y+15), fill="#16372c")
            pen.ellipse((x-12, y-12, x+12, y+12), fill=fill, outline=rim, width=2)
    start, finish = ((320, 332), receiver) if time < 3 else (receiver, support)
    progress = min(1.0, max(0.0, (time if time < 3 else time - 3) / 2))
    x, y = (a + (b-a) * progress for a, b in zip(start, finish))
    pen.ellipse((x-5, y+8, x+5, y+18), fill="#ffffe9", outline="#1b302a")
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--poster", type=Path)
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if args.poster:
        args.poster.parent.mkdir(parents=True, exist_ok=True)
        draw_frame(2.5).save(args.poster)
    command = [args.ffmpeg, "-hide_banner", "-loglevel", "error", "-n", "-f", "rawvideo",
               "-pixel_format", "rgb24", "-video_size", f"{WIDTH}x{HEIGHT}", "-framerate", str(FPS),
               "-i", "pipe:0", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p",
               "-movflags", "+faststart", str(args.output)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as video:
        for frame in range(FPS * SECONDS):
            video.stdin.write(draw_frame(frame / FPS).tobytes())
        video.stdin.close()
        if video.wait():
            raise SystemExit("Fixture encoding failed")


if __name__ == "__main__":
    main()
