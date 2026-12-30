"""Reconstruct the video inputs from the embedded soundtrack or the optional PCM pack."""
import os, subprocess as sp, json
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
base=Path("work")
Path("outputs").mkdir(exist_ok=True)
(base/"film").mkdir(exist_ok=True)
sp.run(["ffmpeg","-v","error","-y","-i","work/fire.mp4","-q:v","2","work/film/%d.jpg"],check=True)
for name in (base/"snd").glob("*.mp3"):
    dst=name.with_suffix(".wav")
    if not dst.exists():
        sp.run(["ffmpeg","-v","error","-i",str(name),"-ar","48000","-ac","2","-c:a","pcm_s16le",str(dst)],check=True)
sp.run([os.sys.executable,"work/mix.py"],check=True)

