#!/usr/bin/env python
"""Turn the two source clips into web-ready files (re-runnable; sources are never modified).

assets/video/drive-source.mp4  (the jeep drives in)   -> public/video/drive.mp4, drive-bg.mp4, public/audio/drive.mp3
assets/video/adam-source.mp4   (Adam lifts binoculars) -> public/video/adam.mp4,  adam-bg.mp4,  public/audio/family.mp3

Main videos: H.264, 720x1280, silent, fast-start. *-bg: tiny pre-blurred copies that fill the sides
on wide screens (no live CSS blur needed). Soundtracks are separate so the videos can stay muted,
which is what lets phones autoplay them smoothly.
"""
import subprocess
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
}

def run(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)

for name, (src, ss, dur) in CLIPS.items():
    s = str(SRC / src)
    run("-ss", str(ss), "-t", str(dur), "-i", s, "-an",
        "-vf", "scale=720:1280:flags=lanczos,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-profile:v", "high", "-level", "4.0",
        "-g", "12", "-movflags", "+faststart", str(VOUT / f"{name}.mp4"))
    run("-ss", str(ss), "-t", str(dur), "-i", s, "-an",
        "-vf", "scale=72:128:flags=area,gblur=sigma=4,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-g", "24", "-movflags", "+faststart", str(VOUT / f"{name}-bg.mp4"))
    audio_name = "drive" if name == "drive" else "family"
    run("-ss", str(ss), "-t", str(dur), "-i", s, "-vn", "-ac", "1", "-b:a", "64k",
        "-af", f"afade=t=in:d=0.15,afade=t=out:st={dur - 0.5}:d=0.5", str(AOUT / f"{audio_name}.mp3"))
    print(name, "done")
