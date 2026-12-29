# Cómo contribuir

El sitio publica el modelo 3D de Casa Vilela, sus planos 2D y un archivo de documentos con clave.

## Modelo 3D

1. Creá `models/vNN/` (por ejemplo `models/v42/`). No reemplaces una versión vieja.
2. Poné ahí el HTML de entrada (`index.html` u otro nombre) y los assets de esa versión.
3. Escribí `model.json` con `version`, `date`, `author`, `notes`, `entry`, `assets` y `layers`.
4. Actualizá `models/index.json`: agregá la versión y, si corresponde, `latest`.
5. Respetá el contrato de [`models/LAYER_CONTRACT.md`](models/LAYER_CONTRACT.md).

El visor carga `latest` por defecto y tiene un selector para ver versiones anteriores.

## Planos 2D

Subí el archivo a `planos/vN/` y sumá una entrada en `planos/index.json`: eso crea el tab. Los pasos y un ejemplo están en el [README](README.md#agregar-o-actualizar-un-plano).

## Documentos

Van encriptados en `docs/`. Para sumar uno hace falta la clave: ver [Documentos con clave](README.md#documentos-con-clave). Nunca subas `content/` ni `manifest.json`.

## Privacidad

No incluir emails, teléfonos, CUIT/DNI/CBU, direcciones con número, datos de pago, comprobantes ni chats crudos. Modelos y planos van sin nombres de la familia.

## Validación

```bash
python3 scripts/validate_repo.py
bash scripts/armar_sitio.sh
python3 -m http.server 8080 --directory _site
```

El workflow de PR corre los dos primeros: registros de modelos y planos, archivos referenciados, tamaños, privacidad y que no quede ningún documento en claro.

## Git

- Trabajá en una rama.
- Abrí un pull request contra `main`.
- No pushees a `main` directo.
- El deploy a GitHub Pages sale solo de `main`.
