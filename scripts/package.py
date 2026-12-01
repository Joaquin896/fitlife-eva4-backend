"""Genera build/fitlife-release.zip: el código versionado (git archive HEAD) más el
frontend compilado (frontend/dist). Ese paquete se sube a AWS CloudShell y se
publica con infra/aws/provision.sh o infra/aws/redeploy.sh.

    python scripts/package.py            # compila el frontend y empaqueta
    python scripts/package.py --no-build # usa el frontend/dist existente
"""

import argparse
import io
import subprocess
import sys
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "build" / "fitlife-release.zip"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--no-build", action="store_true", help="no ejecutar npm run build")
    args = parser.parse_args()

    if subprocess.run(["git", "status", "--porcelain"], cwd=RAIZ, capture_output=True, text=True).stdout.strip():
        print("Aviso: hay cambios sin commit; el paquete usa el último commit (HEAD).")

    dist = RAIZ / "frontend" / "dist"
    if not args.no_build:
        npm = "npm.cmd" if sys.platform == "win32" else "npm"
        subprocess.run([npm, "run", "build"], cwd=RAIZ / "frontend", check=True)
    if not (dist / "index.html").exists():
        print("No existe frontend/dist/index.html")
        return 1

    archivo_git = ["git", "archive", "--format=zip", "HEAD"]
    codigo = subprocess.run(archivo_git, cwd=RAIZ, capture_output=True, check=True).stdout
    SALIDA.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(codigo)) as origen, zipfile.ZipFile(SALIDA, "w", zipfile.ZIP_DEFLATED) as destino:
        for item in origen.infolist():
            if item.filename.startswith(("evidencias/", "docs/")):
                continue
            item.external_attr = (0o755 if item.filename.endswith(".sh") else 0o644) << 16
            destino.writestr(item, origen.read(item))
        for archivo in dist.rglob("*"):
            if archivo.is_file():
                destino.write(archivo, f"frontend/dist/{archivo.relative_to(dist).as_posix()}")

    print(f"Paquete listo: {SALIDA.relative_to(RAIZ)} ({SALIDA.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
