# AGENTS.md · instrucciones para una IA que contribuye

Este repo es el visor 3D, los planos 2D y el archivo encriptado de Casa Vilela. El repo y el sitio son públicos.

Leé también `README.md`, `CONTRIBUTING.md` y `models/LAYER_CONTRACT.md`.

## Dónde va cada cosa

- Modelo 3D nuevo: `models/vNN/` (`index.html` o el entry declarado, assets, `model.json`), registrado en `models/index.json` (`latest` + `versions`).
- Plano 2D: `planos/vN/`, registrado en `planos/index.json`. Cada entrada es un tab. No hace falta tocar código.
- Documentos: `docs/`, siempre encriptados con `scripts/documentos.mjs`. Ver "Documentos con clave" en `README.md`.
- No edites el visor (`index.html`, `js/visor.js`, `js/zoom.js`) para sumar un modelo o un plano.

## Tabs

`3D` es fijo. El resto sale de `planos/index.json`, en ese orden. Links: `#vista=<id>`, más `lamina`, `version` o `modelo`. No cambies el `id` de un plano publicado: rompe los links.

No dibujes instalaciones aproximadas sobre el 3D. Mandan los planos 2D.

## Nombre y versión

- Modelos: `models/v42`, `models/v43`, etc. Planos: `planos/v2`, etc. No pises una versión anterior.
- `model.json` lleva `version`, `date` (YYYY-MM-DD), `author`, `notes`, `entry`, `layers`.
- Cada plano lleva `id`, `titulo`, `tipo`, `version`, `fecha`, y `archivo` o `laminas`.

## Tamaño

- Modelos y documentos: ningún archivo mayor a ~20 MB. Texturas comprimidas (WebP/JPEG).
- Planos: hasta 1 MB por archivo. SVG si se puede; si no, WebP o PNG de hasta 2400 px de lado largo.

## Privacidad

No subas emails, teléfonos, CUIT/DNI/CBU, direcciones con número, datos de pago, comprobantes ni chats crudos. Tampoco nombres de la familia en modelos y planos. Si un dato sensible aparece, omitilo antes del commit.

En un SVG o PDF, tapar o recortar no alcanza: el dato sigue adentro del archivo. Hay que borrarlo.

## Documentos

- Nunca subas `content/` ni `manifest.json`. Están en `.gitignore`; no uses `git add -f`.
- La clave no va en el repo, commits, PR, issues ni logs, ni como argumento de un comando. Si no la tenés, pedísela al dueño.
- No crees el secret `DOCS_PASSWORD`: lo crea el dueño, si hace falta.
- No cites en un PR el contenido, los títulos ni los montos de los documentos.

## Flujo

1. Trabajá en una rama, nunca en `main`.
2. Corré `python3 scripts/validate_repo.py` y `bash scripts/armar_sitio.sh`.
3. Abrí un PR contra `main`. El check `Validate` tiene que pasar.
4. No pushees a `main` directo ni mergees sin el OK del dueño. El deploy de Pages sale solo de `main`.
