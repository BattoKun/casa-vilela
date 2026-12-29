/* Zoom y paneo de una imagen: pellizco y arrastre con los dedos, rueda y arrastre con el mouse, teclado. */
(function (global) {
  function VilelaZoom(caja, img, opciones) {
    const max = (opciones && opciones.max) || 10;
    const dedos = new Map();
    let w = 0, h = 0;          // tamaño de la imagen a escala 1 (entra entera)
    let s = 1, x = 0, y = 0;   // escala y posición de la esquina superior izquierda
    let fija = 1;              // escala ya aplicada al tamaño real de la imagen, para que se vea nítida
    let reloj = 0;
    let gesto = null;
    let toque = null;

    function pintar() {
      img.style.transform = "translate(" + x + "px," + y + "px) scale(" + s / fija + ")";
      clearTimeout(reloj);
      reloj = setTimeout(fijar, 160);
    }
    // El tamaño real se cambia recién al terminar el gesto: redibujar un SVG en cada cuadro es lento en el celu.
    function fijar() {
      if (!w) return;
      const tope = 5000 / ((global.devicePixelRatio || 1) * Math.max(w, h));
      fija = Math.max(1, Math.min(s, tope));
      img.style.width = w * fija + "px";
      img.style.height = h * fija + "px";
      img.style.transform = "translate(" + x + "px," + y + "px) scale(" + s / fija + ")";
    }
    function acotar() {
      const W = caja.clientWidth, H = caja.clientHeight, iw = w * s, ih = h * s;
      // Con zoom se puede pasar un poco el borde, para sacar el plano de abajo de los botones.
      const mx = s > 1.05 ? 70 : 0, my = s > 1.05 ? 160 : 0;
      x = iw <= W ? (W - iw) / 2 : Math.min(0, Math.max(W - iw - mx, x));
      y = ih <= H ? (H - ih) / 2 : Math.min(0, Math.max(H - ih - my, y));
    }
    function escalar(nueva, cx, cy) {
      nueva = Math.min(max, Math.max(1, nueva));
      x = cx - (cx - x) * (nueva / s);
      y = cy - (cy - y) * (nueva / s);
      s = nueva;
      acotar();
      pintar();
    }
    function centro(factor) { escalar(s * factor, caja.clientWidth / 2, caja.clientHeight / 2); }
    function todo() {
      const nw = img.naturalWidth, nh = img.naturalHeight, W = caja.clientWidth, H = caja.clientHeight;
      if (!nw || !nh || !W || !H) return;
      const k = Math.min(W / nw, H / nh);
      w = nw * k; h = nh * k; s = 1;
      acotar();
      fijar();
    }
    function local(ev) {
      const r = caja.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }
    function arrancar() {
      const p = Array.from(dedos.values());
      if (!p.length) { gesto = null; return; }
      if (p.length === 1) { gesto = { x0: p[0].x - x, y0: p[0].y - y }; return; }
      const mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
      gesto = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, s0: s, ix: (mx - x) / s, iy: (my - y) / s };
    }
    caja.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      dedos.set(ev.pointerId, local(ev));
      try { caja.setPointerCapture(ev.pointerId); } catch (e) { /* sigue sin captura */ }
      if (dedos.size === 1) toque = { p: local(ev), t: Date.now(), previo: toque };
      else toque = null;
      arrancar();
    });
    caja.addEventListener("pointermove", function (ev) {
      if (!dedos.has(ev.pointerId) || !gesto) return;
      dedos.set(ev.pointerId, local(ev));
      const p = Array.from(dedos.values());
      if (p.length === 1) {
        x = p[0].x - gesto.x0; y = p[0].y - gesto.y0;
      } else {
        const mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
        s = Math.min(max, Math.max(1, gesto.s0 * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / gesto.d));
        x = mx - gesto.ix * s; y = my - gesto.iy * s;
      }
      acotar();
      pintar();
    });
    function soltar(ev) {
      if (!dedos.delete(ev.pointerId)) return;
      arrancar();
      if (ev.type !== "pointerup" || !toque) return;
      const p = local(ev), a = toque.previo;
      if (Math.hypot(p.x - toque.p.x, p.y - toque.p.y) > 10) { toque = null; return; }
      if (a && toque.t - a.t < 350 && Math.hypot(p.x - a.p.x, p.y - a.p.y) < 30) {
        if (s > 1.05) { s = 1; acotar(); pintar(); } else escalar(3, p.x, p.y);
        toque = null;
      } else {
        toque.previo = null;
      }
    }
    caja.addEventListener("pointerup", soltar);
    caja.addEventListener("pointercancel", soltar);
    caja.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      const p = local(ev);
      const paso = ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY;
      escalar(s * Math.exp(-Math.max(-120, Math.min(120, paso)) * (ev.ctrlKey ? 0.01 : 0.0025)), p.x, p.y);
    }, { passive: false });
    caja.addEventListener("keydown", function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const mov = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[ev.key];
      if (mov) { x += mov[0]; y += mov[1]; acotar(); pintar(); }
      else if (ev.key === "+" || ev.key === "=") centro(1.4);
      else if (ev.key === "-") centro(1 / 1.4);
      else if (ev.key === "0") todo();
      else return;
      ev.preventDefault();
    });
    img.addEventListener("load", todo);
    if (global.ResizeObserver) new ResizeObserver(todo).observe(caja);
    return {
      todo: todo,
      acercar: function () { centro(1.4); },
      alejar: function () { centro(1 / 1.4); },
      escala: function () { return s; },
    };
  }
  global.VilelaZoom = VilelaZoom;
})(window);
