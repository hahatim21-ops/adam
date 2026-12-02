#!/usr/bin/env python
"""Turn the two source clips into web-ready files (re-runnable; sources are never modified).

assets/video/drive-source.mp4  (the jeep drives in)   -> public/video/drive.mp4, drive-bg.mp4, public/audio/drive.mp3
assets/video/adam-source.mp4   (Adam lifts binoculars) -> public/video/adam.mp4,  adam-bg.mp4,  public/audio/family.mp3
assets/video/safari-source.mp4 (the animals playing)   -> public/video/safari.mp4, safari-bg.mp4, public/audio/safari.mp3

The generator's sparkle logo (bottom right) is painted out with ffmpeg's removelogo and assets/video/logo-mask.png.
Run all clips, or name some:  python tools/prepare_video.py safari

Main videos: H.264, 720x1280, silent, fast-start. *-bg: tiny pre-blurred copies that fill the sides
on wide screens (no live CSS blur needed). Soundtracks are separate so the videos can stay muted,
which is what lets phones autoplay them smoothly.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "video"
VOUT = ROOT / "public" / "video"
AOUT = ROOT / "public" / "audio"
VOUT.mkdir(parents=True, exist_ok=True)
AOUT.mkdir(parents=True, exist_ok=True)

# name: (source, start, duration) in seconds of the source clip
CLIPS = {
    "drive": ("drive-source.mp4", 0.0, 6.0),
    "adam": ("adam-source.mp4", 0.5, 4.8),
    "safari": ("safari-source.mp4", 0.0, 10.0),
}
AUDIO = {"drive": "drive", "adam": "family", "safari": "safari"}
LOGO = "removelogo=assets/video/logo-mask.png"     # paints out the sparkle (mask is 720x1280)


def run(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)

only = sys.argv[1:]
for name, (src, ss, dur) in CLIPS.items():
    if only and name not in only:
        continue
    s = str(SRC / src)
    run("-ss", str(ss), "-t", str(dur), "-i", s, "-an",
        "-vf", f"scale=720:1280:flags=lanczos,{LOGO},format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-profile:v", "high", "-level", "4.0",
        "-g", "12", "-movflags", "+faststart", str(VOUT / f"{name}.mp4"))
    run("-ss", str(ss), "-t", str(dur), "-i", s, "-an",
        "-vf", f"scale=720:1280:flags=lanczos,{LOGO},scale=72:128:flags=area,gblur=sigma=4,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-g", "24", "-movflags", "+faststart", str(VOUT / f"{name}-bg.mp4"))
    audio_name = AUDIO[name]
    run("-ss", str(ss), "-t", str(dur), "-i", s, "-vn", "-ac", "1", "-b:a", "64k",
        "-af", f"afade=t=in:d=0.15,afade=t=out:st={dur - 0.5}:d=0.5", str(AOUT / f"{audio_name}.mp3"))
    print(name, "done")
