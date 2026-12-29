(function () {
  const RUBRO_LABEL = {
    planos: "Planos",
    renders: "Renders",
    electrica: "Eléctrica",
    calefaccion: "Calefacción",
    aberturas: "Aberturas",
    cocina: "Cocina",
    banos: "Baños",
    terminaciones: "Terminaciones",
    presupuestos: "Presupuestos",
  };
  const TIPO_LABEL = {
    md: "Texto",
    csv: "Planilla",
    json: "Planillas",
    pdf: "PDF",
    html: "Modelo 3D",
    jpg: "Imagen",
    jpeg: "Imagen",
    png: "Imagen",
    webp: "Imagen",
  };

  const main = document.getElementById("contenido");
  const searchForm = document.getElementById("search-form");
  const searchInput = document.getElementById("q");
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lb-img");
  const lbTitle = document.getElementById("lightbox-title");
  const lbOpen = document.getElementById("lb-open");
  const lbStage = document.getElementById("lb-stage");

  let catalog = null;
  let lbZoom = null;
  let lbVuelta = null;
  let urls = [];

  const MIME = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
    pdf: "application/pdf", html: "text/html", md: "text/plain;charset=utf-8", csv: "text/csv;charset=utf-8", json: "application/json",
  };
  function crearUrl(datos, tipo) {
    const url = URL.createObjectURL(new Blob([datos], { type: MIME[tipo] || "application/octet-stream" }));
    urls.push(url);
    return url;
  }
  function soltarUrls() {
    urls.forEach(function (u) { URL.revokeObjectURL(u); });
    urls = [];
  }

  function escapeHtml(s) {
    return window.VilelaMarkdown.escapeHtml(s);
  }

  function formatFecha(iso) {
    if (!iso) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    return m[3] + "/" + m[2] + "/" + m[1];
  }

  function formatBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return v + " B";
    if (v < 1024 * 1024) return (v / 1024).toFixed(v < 10 * 1024 ? 1 : 0) + " KB";
    return (v / (1024 * 1024)).toFixed(1) + " MB";
  }

  function rubroLabel(r) {
    return RUBRO_LABEL[r] || r;
  }

  // Las descripciones van en el índice encriptado, no en este archivo público.
  function rubroTexto(r) {
    return (catalog.rubros_texto || {})[r] || "";
  }

  function tipoLabel(t) {
    return TIPO_LABEL[t] || t;
  }

  function artifactHref(path) {
    return "#/artefacto/" + encodeURIComponent(path);
  }

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "") || "/";
    const [pathPart, queryPart] = raw.split("?");
    const parts = pathPart.split("/").filter(Boolean).map(decodeURIComponent);
    const query = new URLSearchParams(queryPart || "");
    return { parts: parts, query: query, raw: raw };
  }

  function setTitle(text) {
    document.title = text ? text + " · Casa Vilela" : "Casa Vilela · archivo de la remodelación";
  }

  function ambientesOf(arts) {
    const map = new Map();
    arts.forEach(function (a) {
      (a.ambientes || []).forEach(function (amb) {
        map.set(amb, (map.get(amb) || 0) + 1);
      });
    });
    return Array.from(map.entries()).sort(function (a, b) {
      if (a[0] === "toda la casa") return -1;
      if (b[0] === "toda la casa") return 1;
      return b[1] - a[1] || a[0].localeCompare(b[0], "es");
    });
  }

  function matchesQuery(art, q) {
    if (!q) return true;
    const hay = [
      art.title,
      art.descripcion,
      art.rubro,
      rubroLabel(art.rubro),
      (art.ambientes || []).join(" "),
      art.bot_origen,
      art.fecha,
      art.tipo,
      art.path,
      art.nota || "",
      art.fuente || "",
    ]
      .join(" ")
      .toLowerCase();
    return q
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .every(function (tok) {
        return hay.indexOf(tok) !== -1;
      });
  }

  function cardHtml(art) {
    const nota = art.nota ? '<p class="note" style="margin-top:8px">' + escapeHtml(art.nota) + "</p>" : "";
    return (
      '<a class="card" href="' +
      artifactHref(art.path) +
      '">' +
      '<div class="card-kicker">' +
      escapeHtml(rubroLabel(art.rubro)) +
      " · " +
      escapeHtml(tipoLabel(art.tipo)) +
      "</div>" +
      "<h3>" +
      escapeHtml(art.title) +
      "</h3>" +
      "<p>" +
      escapeHtml(art.descripcion || "") +
      "</p>" +
      '<p style="margin-top:8px">' +
      escapeHtml(formatFecha(art.fecha)) +
      " · " +
      escapeHtml(art.bot_origen) +
      "</p>" +
      nota +
      "</a>"
    );
  }

  function listHtml(arts) {
    if (!arts.length) return '<div class="empty">No hay artefactos para este filtro.</div>';
    return '<div class="grid cards">' + arts.map(cardHtml).join("") + "</div>";
  }

  function crumbs(items) {
    return (
      '<nav class="crumb">' +
      items
        .map(function (it, i) {
          const piece = it.href
            ? '<a href="' + it.href + '">' + escapeHtml(it.label) + "</a>"
            : "<span>" + escapeHtml(it.label) + "</span>";
          return (i ? "<span>›</span>" : "") + piece;
        })
        .join("") +
      "</nav>"
    );
  }

  function homeView() {
    const arts = catalog.artefactos;
    const modelo = arts.find(function (a) {
      return a.tipo === "html" || /3d.*\.html$/i.test(a.path);
    });
    const counts = catalog.cantidad_por_rubro || {};
    const rubros = (catalog.rubros || Object.keys(RUBRO_LABEL)).map(function (r) {
      const n = counts[r] || arts.filter(function (a) { return a.rubro === r; }).length;
      return (
        '<a class="tile" href="#/rubro/' +
        encodeURIComponent(r) +
        '">' +
        '<span class="count">' +
        n +
        "</span>" +
        '<div class="tile-kicker">Rubro</div>' +
        "<h3>" +
        escapeHtml(rubroLabel(r)) +
        "</h3>" +
        "<p>" +
        escapeHtml(rubroTexto(r) || "") +
        "</p>" +
        "</a>"
      );
    });
    const chips = ambientesOf(arts).map(function (pair) {
      return (
        '<a class="chip" href="#/ambiente/' +
        encodeURIComponent(pair[0]) +
        '">' +
        escapeHtml(pair[0]) +
        " <span>" +
        pair[1] +
        "</span></a>"
      );
    });

    setTitle("Documentos");
    main.innerHTML =
      '<section class="section"><div class="section-head"><h2>Por rubro</h2><span class="muted">' +
      arts.length +
      " artefactos</span></div>" +
      '<div class="grid rubros">' +
      rubros.join("") +
      "</div></section>" +
      '<section class="section"><div class="section-head"><h2>Por ambiente</h2></div><div class="chips">' +
      chips.join("") +
      "</div></section>";
  }

  function rubroView(rubro) {
    const arts = catalog.artefactos.filter(function (a) {
      return a.rubro === rubro;
    });
    setTitle(rubroLabel(rubro));
    main.innerHTML =
      crumbs([
        { href: "#/", label: "Documentos" },
        { label: rubroLabel(rubro) },
      ]) +
      "<h1>" +
      escapeHtml(rubroLabel(rubro)) +
      "</h1>" +
      '<p class="muted">' +
      arts.length +
      " artefactos · " +
      escapeHtml(rubroTexto(rubro) || "") +
      "</p>" +
      listHtml(arts);
  }

  function ambienteView(nombre) {
    const arts = catalog.artefactos.filter(function (a) {
      return (a.ambientes || []).indexOf(nombre) !== -1;
    });
    setTitle(nombre);
    main.innerHTML =
      crumbs([
        { href: "#/", label: "Documentos" },
        { label: nombre },
      ]) +
      "<h1>" +
      escapeHtml(nombre) +
      "</h1>" +
      '<p class="muted">' +
      arts.length +
      " artefactos etiquetados con este ambiente.</p>" +
      listHtml(arts);
  }

  function searchView(q) {
    const arts = catalog.artefactos.filter(function (a) {
      return matchesQuery(a, q);
    });
    setTitle(q ? "Buscar: " + q : "Buscar");
    searchInput.value = q || "";
    main.innerHTML =
      crumbs([
        { href: "#/", label: "Documentos" },
        { label: "Búsqueda" },
      ]) +
      "<h1>Búsqueda</h1>" +
      '<p class="muted">' +
      (q
        ? arts.length + " resultados para “" + escapeHtml(q) + "”."
        : "Escribí un término arriba para filtrar el archivo.") +
      "</p>" +
      listHtml(arts);
  }

  function detectDelimiter(text) {
    const first = String(text).split(/\r?\n/).find(function (l) { return l.trim(); }) || "";
    let comma = 0, semi = 0, tab = 0, inQ = false;
    for (let i = 0; i < first.length; i++) {
      const ch = first[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === ",") comma++;
      else if (!inQ && ch === ";") semi++;
      else if (!inQ && ch === "\t") tab++;
    }
    if (tab > comma && tab > semi) return "\t";
    if (semi > comma) return ";";
    return ",";
  }

  function parseCSV(text) {
    const delim = detectDelimiter(text);
    const rows = [];
    let row = [];
    let cell = "";
    let i = 0;
    let inQuotes = false;
    const s = String(text).replace(/^\uFEFF/, "");
    while (i < s.length) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') {
            cell += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i += 1;
          continue;
        }
        cell += ch;
        i += 1;
        continue;
      }
      if (ch === '"') {
        inQuotes = true;
        i += 1;
        continue;
      }
      if (ch === delim) {
        row.push(cell);
        cell = "";
        i += 1;
        continue;
      }
      if (ch === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        i += 1;
        continue;
      }
      if (ch === "\r") {
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ""; });
    });
  }

  function tableFromRows(rows) {
    if (!rows.length) return '<div class="empty">La planilla está vacía.</div>';
    const header = rows[0];
    const body = rows.slice(1);
    let html = '<div class="table-wrap"><table><thead><tr>';
    header.forEach(function (h) {
      html += "<th>" + escapeHtml(h) + "</th>";
    });
    html += "</tr></thead><tbody>";
    body.forEach(function (r) {
      html += "<tr>";
      header.forEach(function (_, idx) {
        html += "<td>" + escapeHtml(r[idx] == null ? "" : r[idx]) + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>";
    return html;
  }

  function renderJsonSheets(data) {
    const groups = [];
    function collect(prefix, obj) {
      if (!obj || typeof obj !== "object") return;
      Object.keys(obj).forEach(function (name) {
        const val = obj[name];
        if (Array.isArray(val)) groups.push({ name: prefix + name, rows: val });
        else if (val && typeof val === "object") collect(prefix + name + " · ", val);
      });
    }
    collect("", data);
    if (!groups.length) {
      return "<pre>" + escapeHtml(JSON.stringify(data, null, 2)) + "</pre>";
    }
    const tabs = groups
      .map(function (g, i) {
        return (
          '<button type="button" role="tab" data-sheet="' +
          i +
          '" aria-selected="' +
          (i === 0 ? "true" : "false") +
          '">' +
          escapeHtml(g.name) +
          "</button>"
        );
      })
      .join("");
    return (
      '<div class="sheet-tabs" role="tablist">' +
      tabs +
      '</div><div id="sheet-panel">' +
      tableFromRows(groups[0].rows) +
      "</div>"
    );
  }

  function bindSheetTabs(data) {
    const groups = [];
    function collect(prefix, obj) {
      if (!obj || typeof obj !== "object") return;
      Object.keys(obj).forEach(function (name) {
        const val = obj[name];
        if (Array.isArray(val)) groups.push({ name: prefix + name, rows: val });
        else if (val && typeof val === "object") collect(prefix + name + " · ", val);
      });
    }
    collect("", data);
    const tabs = main.querySelectorAll(".sheet-tabs button");
    const panel = document.getElementById("sheet-panel");
    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        tabs.forEach(function (b) { b.setAttribute("aria-selected", "false"); });
        btn.setAttribute("aria-selected", "true");
        const g = groups[Number(btn.getAttribute("data-sheet"))];
        panel.innerHTML = tableFromRows(g.rows);
      });
    });
  }

  function isImage(tipo) {
    return tipo === "jpg" || tipo === "jpeg" || tipo === "png" || tipo === "webp" || tipo === "gif";
  }

  async function artifactView(path) {
    const art = catalog.artefactos.find(function (a) { return a.path === path; });
    if (!art) {
      setTitle("No encontrado");
      main.innerHTML =
        crumbs([{ href: "#/", label: "Documentos" }, { label: "No encontrado" }]) +
        '<div class="error">No hay un artefacto con esa ruta en el manifiesto.</div>';
      return;
    }
    setTitle(art.title);
    const ambientes = (art.ambientes || [])
      .map(function (amb) {
        return '<a class="badge" href="#/ambiente/' + encodeURIComponent(amb) + '">' + escapeHtml(amb) + "</a>";
      })
      .join("");
    main.innerHTML =
      crumbs([
        { href: "#/", label: "Documentos" },
        { href: "#/rubro/" + encodeURIComponent(art.rubro), label: rubroLabel(art.rubro) },
        { label: art.title },
      ]) +
      "<h1>" +
      escapeHtml(art.title) +
      "</h1>" +
      '<div class="meta">' +
      '<span class="badge">' +
      escapeHtml(formatFecha(art.fecha)) +
      "</span>" +
      '<span class="badge">Bot: ' +
      escapeHtml(art.bot_origen) +
      "</span>" +
      '<span class="badge">' +
      escapeHtml(tipoLabel(art.tipo)) +
      "</span>" +
      '<span class="badge">' +
      escapeHtml(formatBytes(art.bytes)) +
      "</span>" +
      ambientes +
      "</div>" +
      "<p>" +
      escapeHtml(art.descripcion || "") +
      "</p>" +
      (art.nota ? '<p class="note">' + escapeHtml(art.nota) + "</p>" : "") +
      '<div class="toolbar" id="artifact-tools"></div>' +
      '<div id="artifact-body" class="viewer"><div class="viewer-pad muted">Cargando…</div></div>';

    const body = document.getElementById("artifact-body");
    const pedido = location.hash;
    try {
      const datos = await window.VilelaClave.leer(art.bin);
      if (location.hash !== pedido || !body.isConnected) return;
      const url = crearUrl(datos, art.tipo);
      document.getElementById("artifact-tools").innerHTML =
        '<a class="btn" href="' + url + '" download="' + escapeHtml(art.path.split("/").pop()) + '">Descargar</a>' +
        '<a class="btn btn-ghost" href="' + url + '" target="_blank" rel="noopener">Abrir archivo</a>';
      if (isImage(art.tipo)) {
        body.innerHTML =
          '<button type="button" class="preview-btn" aria-label="Ampliar la imagen"><img class="preview" src="' +
          url +
          '" alt="' +
          escapeHtml(art.title) +
          '"></button>';
        body.querySelector("button").addEventListener("click", function () {
          openLightbox(url, art.title);
        });
        return;
      }
      if (art.tipo === "pdf") {
        body.innerHTML =
          '<iframe class="pdf-frame" title="' +
          escapeHtml(art.title) +
          '" src="' +
          url +
          '"></iframe>' +
          '<div class="viewer-pad muted">Si el PDF no se ve en el celular, usá Descargar o Abrir archivo.</div>';
        return;
      }
      if (art.tipo === "html") {
        body.innerHTML =
          '<iframe class="html-frame" title="' +
          escapeHtml(art.title) +
          '" src="' +
          url +
          '"></iframe>' +
          '<div class="viewer-pad muted">El modelo necesita internet para cargar Three.js. En pantallas chicas conviene abrirlo a pantalla completa.</div>';
        return;
      }
      const text = new TextDecoder().decode(datos);
      if (art.tipo === "md") {
        body.innerHTML = '<div class="viewer-pad prose">' + window.VilelaMarkdown.render(text) + "</div>";
        return;
      }
      if (art.tipo === "csv") {
        body.innerHTML = '<div class="viewer-pad">' + tableFromRows(parseCSV(text)) + "</div>";
        return;
      }
      if (art.tipo === "json") {
        const data = JSON.parse(text);
        body.innerHTML = '<div class="viewer-pad">' + renderJsonSheets(data) + "</div>";
        bindSheetTabs(data);
        return;
      }
      body.innerHTML = '<div class="viewer-pad"><pre>' + escapeHtml(text) + "</pre></div>";
    } catch (err) {
      body.innerHTML =
        '<div class="viewer-pad error">No se pudo mostrar el contenido. ' +
        escapeHtml(err.message || String(err)) +
        "</div>";
    }
  }

  function openLightbox(src, title) {
    lbVuelta = document.activeElement;
    lbImg.src = src;
    lbImg.alt = title || "";
    lbTitle.textContent = title || "";
    lbOpen.href = src;
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("lb-close").focus();
  }

  function closeLightbox() {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    lbImg.removeAttribute("src");
    document.body.style.overflow = "";
    if (lbVuelta && lbVuelta.isConnected) lbVuelta.focus();
  }

  function bindLightbox() {
    lbZoom = window.VilelaZoom(lbStage, lbImg);
    document.getElementById("lb-close").addEventListener("click", closeLightbox);
    document.getElementById("lb-zoom-in").addEventListener("click", lbZoom.acercar);
    document.getElementById("lb-zoom-out").addEventListener("click", lbZoom.alejar);
    document.getElementById("lb-reset").addEventListener("click", lbZoom.todo);
    document.addEventListener("keydown", function (ev) {
      if (lightbox.hidden) return;
      if (ev.key === "Escape") closeLightbox();
      if (ev.key !== "Tab") return;
      const foco = Array.from(lightbox.querySelectorAll("button, a[href], [tabindex='0']"));
      const i = foco.indexOf(document.activeElement);
      if (ev.shiftKey ? i <= 0 : i === foco.length - 1) {
        ev.preventDefault();
        foco[ev.shiftKey ? foco.length - 1 : 0].focus();
      }
    });
  }

  async function route() {
    if (!catalog) return;
    const { parts, query } = parseHash();
    closeLightbox();
    soltarUrls();
    window.scrollTo(0, 0);
    if (!parts.length) {
      searchInput.value = "";
      homeView();
      return;
    }
    if (parts[0] === "rubro" && parts[1]) {
      rubroView(parts[1]);
      return;
    }
    if (parts[0] === "ambiente" && parts[1]) {
      ambienteView(parts.slice(1).join("/"));
      return;
    }
    if (parts[0] === "buscar") {
      searchView(query.get("q") || parts[1] || "");
      return;
    }
    if (parts[0] === "artefacto" && parts[1]) {
      await artifactView(parts.slice(1).join("/"));
      return;
    }
    homeView();
  }

  async function boot() {
    bindLightbox();
    searchForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      const q = searchInput.value.trim();
      location.hash = q ? "#/buscar?q=" + encodeURIComponent(q) : "#/";
    });
    window.addEventListener("hashchange", function () { route(); });
    document.getElementById("salir").addEventListener("click", function () {
      window.VilelaClave.salir();
      catalog = null;
      closeLightbox();
      soltarUrls();
      setTitle("Documentos");
      searchInput.value = "";
      main.innerHTML = "";
      pedirClave();
    });
    bindClave();
    if (await window.VilelaClave.recordar()) {
      try {
        await abrirArchivo();
        return;
      } catch (err) {
        // La llave guardada ya no sirve si se cambió la clave con --rotar.
        window.VilelaClave.salir();
      }
    }
    pedirClave();
  }

  async function abrirArchivo() {
    catalog = await window.VilelaClave.indice();
    document.getElementById("clave").hidden = true;
    document.body.classList.remove("cerrado");
    await route();
  }

  function pedirClave() {
    document.body.classList.add("cerrado");
    document.getElementById("clave").hidden = false;
    document.getElementById("clave-input").focus();
  }

  function bindClave() {
    const form = document.getElementById("clave-form");
    const input = document.getElementById("clave-input");
    const boton = document.getElementById("clave-boton");
    const error = document.getElementById("clave-error");
    function mostrarError(texto) {
      error.textContent = texto;
      input.setAttribute("aria-invalid", String(!!texto));
    }
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      if (!input.value) { mostrarError("Escribí la clave."); input.focus(); return; }
      mostrarError("");
      boton.disabled = true;
      boton.textContent = "Abriendo…";
      try {
        if (await window.VilelaClave.entrar(input.value)) {
          await abrirArchivo();
          input.value = "";
          main.focus();
        } else {
          mostrarError("La clave no es correcta. Revisá mayúsculas y espacios, y probá de nuevo.");
          input.select();
        }
      } catch (err) {
        mostrarError("No se pudieron abrir los documentos: " + (err.message || err));
      }
      boton.disabled = false;
      boton.textContent = "Entrar";
    });
  }

  boot();
})();
