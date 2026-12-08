"""Render the Manim "How to play" clip and copy it to public/howto.mp4."""
import glob
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRIPT = os.path.join(ROOT, "tools", "manim", "howto.py")
MEDIA = os.path.join(ROOT, "assets", "manim_media")

subprocess.run([sys.executable, "-m", "manim", "render", "-qm", "--fps", "30", "--media_dir", MEDIA,
                SCRIPT, "HowToPlay"], check=True)
out = sorted(glob.glob(os.path.join(MEDIA, "videos", "howto", "*", "HowToPlay.mp4")), key=os.path.getmtime)[-1]
dst = os.path.join(ROOT, "public", "howto.mp4")
shutil.copyfile(out, dst)
print("copied", out, "->", dst, os.path.getsize(dst) // 1024, "KB")
