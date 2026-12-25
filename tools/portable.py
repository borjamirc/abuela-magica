"""Build a double-clickable copy of the game with the local assets embedded."""
from pathlib import Path
import base64
import json
import re

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
html = re.sub(r'<link rel="(?:manifest|apple-touch-icon|icon)"[^>]+>', '', html)
files = {}
for folder in ("art/world", "art/pixel", "art/cast", "art/story", "levels"):
    for path in (root / folder).rglob("*"):
        key = path.relative_to(root).as_posix()
        if path.suffix == ".png":
            files[key] = "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()
        elif path.suffix == ".json":
            files[key] = json.loads(path.read_text(encoding="utf-8"))
        elif path.suffix == ".txt":
            files[key] = path.read_text(encoding="utf-8")

def inline(match):
    path = root / match[1]
    code = path.read_text(encoding="utf-8")
    if path.name == "scene-preload.js":
        # Text and JSON go straight to their Phaser caches. Images are data URLs.
        code = code.replace("  preload() {", """  preload() {
    const files = """ + json.dumps(files).replace("</", "<\\/") + """;
    const loader = this.load;
    for (const kind of ['json','text']) {
      loader[kind] = (key, path) => this.cache[kind].add(key, files[path]);
    }
    for (const kind of ['image','spritesheet']) {
      const add = loader[kind].bind(loader);
      loader[kind] = (key, path, ...args) => add(key, files[path], ...args);
    }""")
    return "<script>\n" + code + "\n</script>"

html = re.sub(r'<script src="(js/[^"]+)"></script>', inline, html)
out = root / "Abuela-Magica.html"
out.write_text(html, encoding="utf-8")
print(out, out.stat().st_size)
