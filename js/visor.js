(function () {
  const $ = (id) => document.getElementById(id);
  const tabs = $("tabs"), escena = $("escena"), iframe = $("modelo"), plano = $("plano"), planoHtml = $("plano-html");
  const img = $("plano-img"), laminas = $("laminas"), pie = $("pie"), estado = $("estado");
  const version = $("version"), versionTexto = $("version-texto"), versionCaja = $("version-caja");
  const zoom = window.VilelaZoom($("lienzo"), img);

  // Links viejos (#capa=...) que ya circulan.
  const CAPAS = { general: "3d", otros: "3d", electrica: "electrico", calefaccion: "calefaccion" };

  let modelos = { versions: [] };
  let planos = [];
  let modeloCargado = "";
  let htmlCargado = "";
  let turno = 0;
  function esHtml(v) { return String((v && v.archivo) || "").endsWith(".html"); }

  function leerHash() {
    const q = new URLSearchParams(location.hash.replace(/^#/, ""));
    return {
      vista: q.get("vista") || CAPAS[q.get("capa")] || "3d",
      modelo: q.get("modelo") || "",
      lamina: Math.max(1, parseInt(q.get("lamina"), 10) || 1),
      version: q.get("version") || "",
    };
  }
  function escribirHash(datos) {
    const h = "#" + new URLSearchParams(datos).toString();
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function avisar(texto) {
    estado.textContent = texto || "";
    estado.hidden = !texto;
  }
  async function json(ruta) {
    const res = await fetch(ruta, { cache: "no-cache" });
    if (!res.ok) throw new Error(ruta + " (" + res.status + ")");
    return res.json();
  }
  function fecha(iso) { return String(iso || "").split("-").reverse().join("/"); }
  function corta(v) { return (v.version || v.id) + " · " + fecha(v.date || v.fecha).replace(/\d\d(\d\d)$/, "$1"); }
  function opciones(lista, elegida) {
    version.replaceChildren(...lista.map((o) => new Option(o.texto, o.id, false, o.id === elegida)));
    versionCaja.hidden = lista.length < 2;
  }

  function armarTabs() {
    const lista = [{ id: "3d", titulo: "3D" }].concat(planos);
    tabs.replaceChildren(...lista.map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = "tab-" + p.id;
      b.dataset.vista = p.id;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", "escena");
      b.textContent = p.titulo;
      return b;
    }));
  }
  function marcarTab(id) {
    tabs.querySelectorAll("button").forEach((b) => {
      const activa = b.dataset.vista === id;
      b.setAttribute("aria-selected", String(activa));
      b.tabIndex = activa ? 0 : -1;
      if (activa) {
        escena.setAttribute("aria-labelledby", b.id);
        tabs.scrollLeft = b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2;
      }
    });
  }

  async function mostrar3D(pedido) {
    const esta = ++turno;
    plano.hidden = true;
    planoHtml.hidden = true;
    iframe.hidden = false;
    const v = modelos.versions.find((m) => m.id === pedido) || modelos.versions.find((m) => m.id === modelos.latest);
    versionTexto.textContent = "Versión del modelo";
    opciones(modelos.versions.map((m) => ({ id: m.id, texto: corta(m) })), v && v.id);
    if (!v) { avisar("No hay modelos cargados."); return; }
    escribirHash({ vista: "3d", modelo: v.id });
    if (modeloCargado === v.id) { avisar(""); return; }
    avisar("Cargando el modelo 3D…");
    const meta = await json(v.path + "/model.json");
    if (esta !== turno) return;
    modeloCargado = v.id;
    iframe.src = v.path + "/" + (meta.entry || "index.html");
    const listo = await esperarModelo(esta);
    if (esta !== turno) { if (!listo) modeloCargado = ""; return; }
    if (listo) avisar("");
    else {
      modeloCargado = "";
      avisar("El modelo 3D no cargó. Necesita internet y un navegador con WebGL. Los planos funcionan igual.");
    }
  }
  function esperarModelo(esta) {
    const limite = Date.now() + 25000;
    return new Promise((resolver) => {
      (function mirar() {
        let ok = false;
        try {
          const doc = iframe.contentDocument;
          ok = !!(iframe.contentWindow.__casa || iframe.contentWindow.CasaVilelaModel) && !!doc.querySelector("canvas");
        } catch (e) { /* todavía no */ }
        if (ok || Date.now() > limite || esta !== turno) return resolver(ok);
        setTimeout(mirar, 150);
      })();
    });
  }

  function mostrarHtml(p, v, versiones) {
    ++turno;
    iframe.hidden = true;
    plano.hidden = true;
    planoHtml.hidden = false;
    versionTexto.textContent = "Versión del plano";
    opciones(versiones.map((o) => ({ id: o.version, texto: corta(o) })), v.version);
    const datos = { vista: p.id };
    if (v !== p) datos.version = v.version;
    escribirHash(datos);
    planoHtml.title = p.titulo + " " + v.version;
    if (htmlCargado !== v.archivo) {
      avisar("Cargando el plano…");
      htmlCargado = v.archivo;
      planoHtml.src = v.archivo;
    } else {
      avisar("");
    }
  }

  function mostrarPlano(p, pedido) {
    const versiones = [p].concat(p.anteriores || []);
    const v = versiones.find((o) => o.version === pedido.version) || p;
    if (esHtml(v)) { mostrarHtml(p, v, versiones); return; }
    ++turno;
    iframe.hidden = true;
    planoHtml.hidden = true;
    plano.hidden = false;
    const hojas = v.laminas || [{ titulo: p.titulo, archivo: v.archivo }];
    const n = Math.min(pedido.lamina, hojas.length);
    const hoja = hojas[n - 1];
    versionTexto.textContent = "Versión del plano";
    opciones(versiones.map((o) => ({ id: o.version, texto: corta(o) })), v.version);
    const datos = { vista: p.id };
    if (n > 1) datos.lamina = n;
    if (v !== p) datos.version = v.version;
    escribirHash(datos);

    laminas.hidden = hojas.length < 2;
    laminas.replaceChildren(...hojas.map((h, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = h.titulo;
      b.setAttribute("aria-pressed", String(i === n - 1));
      b.onclick = function () {
        mostrarPlano(p, { lamina: i + 1, version: v.version });
        laminas.children[i].focus();
      };
      return b;
    }));
    const activa = laminas.children[n - 1];
    if (activa) laminas.scrollLeft = activa.offsetLeft - (laminas.clientWidth - activa.offsetWidth) / 2;
    const abrir = document.createElement("a");
    abrir.href = hoja.archivo;
    abrir.target = "_blank";
    abrir.rel = "noopener";
    abrir.textContent = "Abrir archivo";
    pie.replaceChildren(p.titulo + " " + v.version + " · " + fecha(v.fecha) + ". " + (v.nota || "") + " ", abrir);
    img.alt = p.titulo + (hojas.length > 1 ? ": " + hoja.titulo : "");
    if (img.getAttribute("src") !== hoja.archivo) {
      avisar("Cargando el plano…");
      img.src = hoja.archivo;
    } else {
      avisar("");
      zoom.todo();
    }
  }

  function ir(pedido) {
    const p = planos.find((o) => o.id === pedido.vista);
    marcarTab(p ? p.id : "3d");
    if (p) mostrarPlano(p, pedido);
    else mostrar3D(pedido.modelo).catch(fallo);
  }
  function fallo(err) {
    avisar("No se pudo cargar: " + (err.message || err));
  }

  img.addEventListener("load", () => { if (!plano.hidden) avisar(""); });
  img.addEventListener("error", () => { if (!plano.hidden) avisar("No se pudo cargar el plano."); });
  planoHtml.addEventListener("load", () => { if (!planoHtml.hidden) avisar(""); });
  planoHtml.addEventListener("error", () => { if (!planoHtml.hidden) avisar("No se pudo cargar el plano."); });
  $("z-mas").onclick = zoom.acercar;
  $("z-menos").onclick = zoom.alejar;
  $("z-todo").onclick = zoom.todo;
  tabs.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-vista]");
    if (b) ir({ vista: b.dataset.vista, lamina: 1, modelo: modeloCargado });
  });
  tabs.addEventListener("keydown", (ev) => {
    const lista = Array.from(tabs.children), i = lista.indexOf(document.activeElement);
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: lista.length - 1 }[ev.key];
    if (i < 0 || j === undefined) return;
    ev.preventDefault();
    const b = lista[(j + lista.length) % lista.length];
    b.focus();
    b.click();
  });
  version.addEventListener("change", () => {
    const actual = leerHash();
    if (!iframe.hidden) ir({ vista: "3d", modelo: version.value });
    else ir({ vista: actual.vista, lamina: 1, version: version.value });
  });
  window.addEventListener("hashchange", () => ir(leerHash()));

  (async function () {
    avisar("Cargando…");
    // Si falta uno de los dos registros, el otro igual se puede ver.
    const [m, p] = await Promise.allSettled([json("models/index.json"), json("planos/index.json")]);
    if (m.status === "fulfilled") modelos = m.value;
    if (p.status === "fulfilled") planos = p.value.planos || [];
    armarTabs();
    if (m.status === "rejected" && p.status === "rejected") throw m.reason;
    ir(leerHash());
  })().catch(fallo);
})();
