#!/usr/bin/env bash
# Arma en _site/ lo que se publica. Lista explícita: lo que no está acá no sale.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf _site
mkdir _site
cp -a index.html plano-electrico.html documentos.html css js models planos docs .nojekyll _site/
python3 scripts/validate_repo.py --sitio _site
