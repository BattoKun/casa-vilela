# Casa Vilela · modelo 3D, planos y documentos

Sitio estático en GitHub Pages: [https://battokun.github.io/casa-vilela/](https://battokun.github.io/casa-vilela/). En español, sin backend, analytics ni rastreadores.

| Parte | Dónde está | Quién la ve |
|---|---|---|
| Modelo 3D | `models/vNN/`, registrado en `models/index.json` | Cualquiera con el link |
| Planos 2D | `planos/vN/` o un HTML registrado en `planos/index.json` | Cualquiera con el link |
| Documentos | `docs/`, encriptados | Quien tenga la clave |

El modelo usa Three.js desde un CDN: hace falta internet.

## Tabs

El primero es **3D**. Los demás salen de `planos/index.json`, uno por entrada y en ese orden. Los controles del 3D (recorrido o dollhouse, plantas, ir a, mostrar u ocultar) son del propio modelo.

Los planos se mueven con los dedos, el mouse o el teclado (flechas, `+`, `-` y `0`).

Links directos:

- `#vista=3d&modelo=v21`
- `#vista=electrico`
- `#vista=electrico&version=v1&lamina=2`, para una versión anterior de un plano
- `#vista=calefaccion&version=v1`, para una versión anterior de un plano

Los links viejos con `#capa=` siguen abriendo el tab que corresponde.

## Agregar o actualizar un plano

1. Copiá el archivo a `planos/vN/nombre.svg`. SVG si se puede; si no, WebP o PNG de hasta 2400 px de lado largo. Máximo 1 MB.
2. Sumá una entrada en `planos/index.json`:

```json
{
  "id": "sanitario",
  "titulo": "Sanitario",
  "tipo": "sanitaria",
  "version": "v1",
  "fecha": "2027-01-15",
  "nota": "Lo valida un plomero matriculado.",
  "archivo": "planos/v1/sanitario.svg"
}
```

Si un plano tiene varias hojas, en lugar de `archivo` lleva `laminas`, una lista de `{ "titulo", "archivo" }`.

Un plano HTML interactivo se registra igual, con `"archivo": "nombre.html"` o `"archivo": "planos/vN/nombre.html"`. El visor lo muestra en un iframe dentro del tab. No lleva `laminas`. Máximo 1 MB.

Para una versión nueva no pises el archivo: subilo a `planos/v2/`, cambiá `version`, `fecha` y `archivo`, y pasá los datos anteriores a `anteriores`. Aparece un selector de versión en el tab.

```json
"anteriores": [{ "version": "v1", "fecha": "2027-01-15", "archivo": "planos/v1/sanitario.svg" }]
```

## Agregar un modelo 3D

Creá `models/vNN/` con el HTML y su `model.json`, y registralo en `models/index.json`. Detalle en [`models/LAYER_CONTRACT.md`](models/LAYER_CONTRACT.md).

## Documentos con clave

En el repo solo está la versión encriptada. El navegador la abre con la clave y recuerda la sesión hasta cerrar la pestaña (`sessionStorage`).

- Cada archivo va con AES-256-GCM y una llave al azar. Esa llave está en `docs/clave.json`, encriptada con la clave (PBKDF2-SHA256, 600.000 vueltas).
- Los nombres, títulos y descripciones también van encriptados, en `docs/indice.bin`. Lo que sí se ve es cuántos archivos hay y cuánto pesan.
- El repo es público: cualquiera puede bajar `docs/` y probar claves sin límite. Lo que protege es que la clave sea larga. El script pide 12 caracteres como mínimo; mejor una frase de cinco palabras o más.
- `content/` y `manifest.json` son la versión en claro. Están en `.gitignore`: no los subas nunca.

### Agregar o cambiar documentos

Hace falta Node 20 o más nuevo. El script pide la clave por teclado, o la lee de la variable `DOCS_PASSWORD`. No la escribas como argumento, porque queda en el historial de la terminal.

```bash
node scripts/documentos.mjs desencriptar   # docs/ -> content/ y manifest.json
# copiá el archivo a content/<rubro>/ y sumalo en manifest.json
node scripts/documentos.mjs encriptar      # content/ y manifest.json -> docs/
python3 scripts/validate_repo.py
```

Solo cambian los archivos nuevos o modificados, y `docs/indice.bin`. Subí únicamente `docs/`.

### Cambiar la clave

```bash
node scripts/documentos.mjs cambiar-clave            # cambia solo docs/clave.json
node scripts/documentos.mjs cambiar-clave --rotar    # si la clave se filtró: vuelve a encriptar todo
```

Una clave filtrada sigue abriendo las versiones viejas que quedan en el historial de git.

### El secret `DOCS_PASSWORD`

El build **no** necesita la clave: publica lo que ya está encriptado. No hace falta crear ningún secret.

Si más adelante quieren que GitHub Actions compruebe que la clave abre todo:

1. En el repo, **Settings → Secrets and variables → Actions → New repository secret**, con el nombre `DOCS_PASSWORD`.
2. Sumar este paso al workflow. En los PR desde un fork el secret no está disponible.

```yaml
- name: Probar la clave de Documentos
  env:
    DOCS_PASSWORD: ${{ secrets.DOCS_PASSWORD }}
  run: node scripts/documentos.mjs probar
```

## Probar en la compu

```bash
python3 scripts/validate_repo.py
bash scripts/armar_sitio.sh
python3 -m http.server 8080 --directory _site
```

Abrí `http://localhost:8080`. La clave funciona en `localhost` o con `https`, no con una IP de la red.

## Publicación

`.github/workflows/pages.yml` publica `_site/` solo desde `main`. `scripts/armar_sitio.sh` tiene la lista exacta de lo que sale. Si Pages no está habilitado: **Settings → Pages → Source = GitHub Actions**.

El check **Validate** corre en cada PR. Revisa los registros, los tamaños, que no haya emails, teléfonos, CUIT ni CBU, y que no quede ningún documento en claro.
