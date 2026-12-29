# Contrato del modelo 3D

El visor (`index.html`) muestra el modelo en el tab **3D**, dentro de un iframe que ocupa todo el espacio libre debajo de la barra. Las instalaciones se ven en los planos 2D (`planos/index.json`): el visor ya no superpone datos sobre el 3D.

## Qué tiene que cumplir el modelo

1. Funcionar solo, como página: `models/vNN/index.html` abierta directo.
2. Traer sus propios controles: recorrido o dollhouse, plantas, ir a un ambiente y mostrar u ocultar.
3. Dibujar en un `<canvas>` y exponer `window.__casa` o `window.CasaVilelaModel` cuando está listo. Con eso el visor saca el cartel de carga; si en 25 segundos no aparece, muestra un aviso de error.
4. Soportar que cambie el tamaño. Al pasar a un plano, el iframe se oculta y mide 0 × 0; al volver, tiene que redibujar bien.
5. No repetir la barra del sitio ni poner la dirección o nombres de la familia.

```js
window.CasaVilelaModel = {};
```

## `model.json`

Lleva `version`, `date`, `author`, `notes`, `entry`, `assets` y `layers`.

`layers` es descriptivo: dice qué trae el modelo en `general`, `electrica`, `calefaccion` y `otros`. En cada una, `mode` es:

- `native`: el modelo la dibuja en 3D. `toggle` o `toggles` dicen qué interruptores la manejan.
- `none`: no está en el 3D.
- `overlay` y `fallback`: solo quedan en modelos viejos, como v21. El visor los ignora.

No hace falta editar el visor para una versión nueva si se respeta este contrato y se actualiza `models/index.json`.
