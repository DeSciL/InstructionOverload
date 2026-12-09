"""Erstellt die JATOS-Exportdatei dist/instructionoverload.jzip zum Importieren in JATOS.

Aufruf (im Hauptordner des Repositorys):  python jatos/jzip_erstellen.py

Inhalt: jatos/study.jas (Studieneigenschaften mit fester UUID, damit JATOS beim
erneuten Import dieselbe Studie aktualisiert) und alle Dateien der Studie aus Git
(ohne tests/, jatos/, Markdown-Dateien und .nojekyll). Liegt js/sls_saetze.js
(Originalsätze, nicht in Git) im Ordner, kommt sie ebenfalls in die .jzip.
Die .jzip deshalb nie in Git oder öffentlich ablegen (dist/ ist in .gitignore).
"""
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JAS = ROOT / "jatos" / "study.jas"
AUSSCHLUSS_ORDNER = ("tests/", "jatos/")
AUSSCHLUSS_DATEIEN = {".gitignore", ".nojekyll", "CLAUDE.md", "AGENTS.md"}

dir_name = json.loads(JAS.read_text(encoding="utf-8"))["data"]["dirName"]

dateien = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split("\n")
dateien = [f for f in dateien if f and not f.startswith(AUSSCHLUSS_ORDNER)
           and f not in AUSSCHLUSS_DATEIEN and not f.endswith(".md")]
sls = ROOT / "js" / "sls_saetze.js"
if sls.exists():
    dateien.append("js/sls_saetze.js")

ziel = ROOT / "dist" / f"{dir_name}.jzip"
ziel.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(ziel, "w", zipfile.ZIP_DEFLATED) as z:
    z.write(JAS, "study.jas")
    for f in sorted(dateien):
        z.write(ROOT / f, f"{dir_name}/{f}")

print(f"{ziel} erstellt ({len(dateien)} Dateien).")
for f in sorted(dateien):
    print("  ", f)
if not sls.exists():
    print("HINWEIS: js/sls_saetze.js fehlt – die Studie verwendet die Beispielsätze. "
          "Originalsätze später in JATOS bei den Study Assets hochladen.", file=sys.stderr)
