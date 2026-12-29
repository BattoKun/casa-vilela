/* Abre los documentos encriptados de docs/ en el navegador (Web Crypto).
   La clave escrita no se guarda: en sessionStorage queda solo la llave ya abierta, hasta cerrar la pestaña. */
(function (global) {
  const GUARDADA = "casa-vilela-docs";
  const txt = (s) => new TextEncoder().encode(s);
  const de64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const a64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  let llave = null;

  function guardar(valor) {
    try {
      if (valor) sessionStorage.setItem(GUARDADA, valor);
      else sessionStorage.removeItem(GUARDADA);
    } catch (e) { /* sin sessionStorage se pide la clave en cada página */ }
  }
  async function traer(archivo) {
    const res = await fetch("docs/" + archivo, archivo === "clave.json" || archivo === "indice.bin" ? { cache: "no-cache" } : {});
    if (!res.ok) throw new Error("No se pudo bajar el archivo (" + res.status + ")");
    return res;
  }
  function abrir(key, bin, nombre) {
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: bin.subarray(0, 12), additionalData: txt(nombre) }, key, bin.subarray(12));
  }
  function importar(raw) { return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]); }

  async function leer(id) {
    return abrir(llave, new Uint8Array(await (await traer(id + ".bin")).arrayBuffer()), id);
  }
  async function indice() {
    return JSON.parse(new TextDecoder().decode(await leer("indice")));
  }
  async function entrar(clave) {
    if (!global.crypto || !crypto.subtle) throw new Error("Este navegador no puede desencriptar. Abrí el sitio con https.");
    const c = await (await traer("clave.json")).json();
    const base = await crypto.subtle.importKey("raw", txt(clave.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: de64(c.sal), iterations: c.iteraciones }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    let raw;
    try { raw = await abrir(key, de64(c.llave), "clave"); } catch (e) { return false; }
    llave = await importar(raw);
    guardar(a64(raw));
    return true;
  }
  async function recordar() {
    let valor = null;
    try { valor = sessionStorage.getItem(GUARDADA); } catch (e) { /* no hay */ }
    if (!valor) return false;
    try { llave = await importar(de64(valor)); return true; } catch (e) { guardar(null); return false; }
  }
  function salir() { llave = null; guardar(null); }

  global.VilelaClave = { entrar: entrar, recordar: recordar, salir: salir, indice: indice, leer: leer };
})(window);
