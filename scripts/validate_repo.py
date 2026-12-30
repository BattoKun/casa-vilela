#!/usr/bin/env python3
"""Valida modelos, planos, documentos encriptados, tamaños y privacidad. Sale distinto de 0 si falla.

Con --sitio CARPETA revisa además que un sitio ya armado no tenga documentos en claro.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 20 * 1024 * 1024
MAX_PLANO = 1024 * 1024
MAX_LADO = 2400
LAYER_NAMES = ("general", "electrica", "calefaccion", "otros")
LAYER_MODES = {"native", "overlay", "fallback", "none"}
SKIP_DIRS = {".git", "_site", "node_modules"}
PLANO_EXT = {".svg", ".webp", ".png"}
PLANO_HTML = re.compile(r"(?:planos/v\d+/)?[a-z0-9-]+\.html")
# Extensiones que solo tienen sentido en Documentos: en el repo van encriptadas.
DOC_EXT = {".pdf", ".csv", ".xlsx", ".xls", ".docx", ".jpg", ".jpeg"}
TEXT_EXT = {
    ".md", ".json", ".csv", ".html", ".js", ".css", ".txt", ".yml", ".yaml", ".svg",
}
EMAIL_RE = re.compile(r"[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}", re.I)
CUIT_RE = re.compile(r"\b(?:20|23|24|27|30|33|34)-\d{8}-\d\b")
CBU_RE = re.compile(r"(?<!\d)\d{22}(?!\d)")
PHONE_RE = re.compile(r"\+54\s*9?\s*\d[\d\s\-]{7,}\d|\b011[\s\-]\d{4}[\s\-]?\d{4}\b")
errors: list[str] = []


def fail(msg: str) -> None:
    errors.append(msg)


def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"{path.relative_to(ROOT)}: JSON inválido ({exc})")
        return None


def check_registry() -> None:
    index_path = ROOT / "models" / "index.json"
    if not index_path.exists():
        fail("falta models/index.json")
        return
    index = load_json(index_path)
    if not isinstance(index, dict):
        return
    latest = index.get("latest")
    versions = index.get("versions")
    if not latest or not isinstance(versions, list) or not versions:
        fail("models/index.json necesita latest y versions[]")
        return
    ids = []
    for item in versions:
        if not isinstance(item, dict):
            fail("cada versión del registro debe ser un objeto")
            continue
        vid = item.get("id")
        path = item.get("path")
        date = item.get("date")
        if not vid or not path or not date:
            fail(f"versión incompleta en el registro: {item}")
            continue
        if not re.fullmatch(r"v\d+", str(vid)):
            fail(f"id de versión inválido: {vid} (usar vNN)")
        ids.append(vid)
        folder = ROOT / path
        if path != f"models/{vid}":
            fail(f"{vid}: path debe ser models/{vid}")
        model_json = folder / "model.json"
        if not model_json.exists():
            fail(f"falta {path}/model.json")
            continue
        meta = load_json(model_json)
        if not isinstance(meta, dict):
            continue
        for key in ("version", "date", "author", "notes", "entry", "layers"):
            if key not in meta:
                fail(f"{path}/model.json: falta {key}")
        if meta.get("version") != vid:
            fail(f"{path}/model.json: version debe ser {vid}")
        entry = folder / str(meta.get("entry") or "")
        if not entry.exists():
            fail(f"{path}: no existe entry {meta.get('entry')}")
        layers = meta.get("layers")
        if not isinstance(layers, dict):
            fail(f"{path}/model.json: layers debe ser objeto")
            continue
        for name in LAYER_NAMES:
            spec = layers.get(name)
            if not isinstance(spec, dict) or spec.get("mode") not in LAYER_MODES:
                fail(f"{path}/model.json: capa {name} necesita mode native|overlay|fallback|none")
        for asset in meta.get("assets") or []:
            if not (folder / asset).exists():
                fail(f"{path}: asset inexistente {asset}")
    if latest not in ids:
        fail(f"latest={latest} no está en versions")


def lado_mayor(path: Path) -> int:
    """Lado largo en píxeles de un PNG o WebP. 0 si no se pudo leer."""
    b = path.read_bytes()[:40]
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return max(int.from_bytes(b[16:20], "big"), int.from_bytes(b[20:24], "big"))
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        if b[12:16] == b"VP8 ":
            return max(int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF)
        if b[12:16] == b"VP8L":
            n = int.from_bytes(b[21:25], "little")
            return max((n & 0x3FFF) + 1, ((n >> 14) & 0x3FFF) + 1)
        if b[12:16] == b"VP8X":
            return max(int.from_bytes(b[24:27], "little"), int.from_bytes(b[27:30], "little")) + 1
    return 0


def check_planos() -> None:
    index = load_json(ROOT / "planos" / "index.json")
    if not isinstance(index, dict) or not isinstance(index.get("planos"), list):
        fail("planos/index.json necesita planos[]")
        return
    ids = set()
    for p in index["planos"]:
        pid = str(p.get("id") or "")
        if not re.fullmatch(r"[a-z0-9-]+", pid) or pid == "3d" or pid in ids:
            fail(f"planos/index.json: id inválido o repetido: {pid!r}")
        ids.add(pid)
        for key in ("titulo", "tipo"):
            if not p.get(key):
                fail(f"plano {pid}: falta {key}")
        for v in [p] + list(p.get("anteriores") or []):
            if not re.fullmatch(r"v\d+", str(v.get("version"))):
                fail(f"plano {pid}: version debe ser vN")
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(v.get("fecha"))):
                fail(f"plano {pid}: fecha debe ser AAAA-MM-DD")
            if str(v.get("archivo") or "").endswith(".html"):
                if v.get("laminas"):
                    fail(f"plano {pid}: un HTML no lleva laminas")
                hojas = [{"titulo": p.get("titulo"), "archivo": v.get("archivo")}]
            else:
                hojas = v.get("laminas") or [{"titulo": p.get("titulo"), "archivo": v.get("archivo")}]
            for h in hojas:
                rel = str(h.get("archivo") or "")
                path = ROOT / rel
                if not h.get("titulo"):
                    fail(f"plano {pid}: lámina sin titulo ({rel})")
                if rel.endswith(".html"):
                    if not PLANO_HTML.fullmatch(rel) or not path.is_file():
                        fail(f"plano {pid}: no existe el HTML {rel!r} (usar nombre.html o planos/vN/nombre.html)")
                        continue
                    if path.stat().st_size > MAX_PLANO:
                        fail(f"{rel}: supera 1 MB")
                    continue
                if not re.fullmatch(r"planos/v\d+/[a-z0-9-]+\.[a-z]+", rel) or not path.is_file():
                    fail(f"plano {pid}: no existe el archivo {rel!r} (usar planos/vN/nombre.svg)")
                    continue
                if path.suffix not in PLANO_EXT:
                    fail(f"{rel}: usar SVG, WebP o PNG")
                if path.stat().st_size > MAX_PLANO:
                    fail(f"{rel}: supera 1 MB")
                if path.suffix != ".svg" and not 0 < lado_mayor(path) <= MAX_LADO:
                    fail(f"{rel}: el lado largo debe medir hasta {MAX_LADO} px")


def check_docs_carpeta(docs: Path) -> None:
    """Cada archivo de docs/ tiene que parecer ruido: así se ve algo encriptado."""
    clave = load_json(docs / "clave.json") if (docs / "clave.json").exists() else None
    if not isinstance(clave, dict) or set(clave) != {"version", "kdf", "iteraciones", "sal", "llave"}:
        fail("docs/clave.json falta o tiene campos de más")
    elif clave["iteraciones"] < 600000:
        fail("docs/clave.json: menos de 600.000 iteraciones")
    if not (docs / "indice.bin").exists():
        fail("falta docs/indice.bin")
    for path in docs.rglob("*"):
        if path.is_dir() or path.name == "clave.json":
            continue
        if not re.fullmatch(r"(indice|[0-9a-f]{12})\.bin", path.name):
            fail(f"docs/{path.name}: nombre no esperado, ¿está encriptado?")
            continue
        data = path.read_bytes()
        n = len(data)
        # Chi cuadrado sobre los bytes: ronda 255 si es ruido y se dispara con texto, imágenes o PDF.
        esperado = n / 256
        chi = sum((data.count(i) - esperado) ** 2 for i in range(256)) / esperado if n else 1e9
        if n < 29 or chi > 400:
            fail(f"docs/{path.name}: no parece encriptado")


def check_sin_documentos_en_claro(base: Path, archivos: list[Path]) -> None:
    for path in archivos:
        rel = path.relative_to(base)
        if rel.parts[0] == "content" or rel.as_posix() == "manifest.json":
            fail(f"{rel}: documento en claro. Va encriptado en docs/")
        elif path.suffix.lower() in DOC_EXT:
            fail(f"{rel}: {path.suffix} suelto. Si es un documento, va encriptado en docs/")


def archivos_del_repo() -> list[Path]:
    """Lo que git publica. content/ y manifest.json pueden existir en la compu, ignorados."""
    try:
        out = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=ROOT, capture_output=True, check=True).stdout
        return [ROOT / f for f in out.decode().split("\0") if f and (ROOT / f).is_file()]
    except (OSError, subprocess.CalledProcessError):
        return [p for p in ROOT.rglob("*") if p.is_file() and not SKIP_DIRS & set(p.relative_to(ROOT).parts)]


def check_sizes_and_privacy() -> None:
    for path in archivos_del_repo():
        rel = path.relative_to(ROOT)
        size = path.stat().st_size
        if size > MAX_BYTES:
            fail(f"{rel}: {size} bytes supera el límite de 20 MB")
        if path.suffix.lower() not in TEXT_EXT and path.suffix.lower() != ".pdf":
            continue
        if path.suffix.lower() == ".pdf":
            data = path.read_bytes()
            text = data.decode("latin-1", errors="ignore")
        else:
            try:
                text = path.read_text(encoding="utf-8")
            except Exception:
                continue
        for label, rx in (
            ("email", EMAIL_RE),
            ("CUIT", CUIT_RE),
            ("CBU", CBU_RE),
            ("teléfono", PHONE_RE),
        ):
            match = rx.search(text)
            if match:
                fail(f"{rel}: posible {label} ({match.group(0)[:40]})")


def main() -> int:
    if len(sys.argv) == 3 and sys.argv[1] == "--sitio":
        sitio = Path(sys.argv[2]).resolve()
        check_sin_documentos_en_claro(sitio, [p for p in sitio.rglob("*") if p.is_file()])
        check_docs_carpeta(sitio / "docs")
    else:
        check_registry()
        check_planos()
        check_docs_carpeta(ROOT / "docs")
        check_sin_documentos_en_claro(ROOT, archivos_del_repo())
        check_sizes_and_privacy()
    if errors:
        print("Validación fallida:")
        for err in errors:
            print(" -", err)
        return 1
    print("Validación OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
