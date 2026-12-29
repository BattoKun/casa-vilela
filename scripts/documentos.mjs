#!/usr/bin/env node
/* Encripta y desencripta el archivo de Documentos. Solo usa Node 20 o más nuevo, sin dependencias.

   node scripts/documentos.mjs desencriptar    docs/ -> manifest.json y content/ (en claro, ignorados por git)
   node scripts/documentos.mjs encriptar       manifest.json y content/ -> docs/
   node scripts/documentos.mjs cambiar-clave   misma información, clave nueva
   node scripts/documentos.mjs probar          revisa que la clave abra todo, sin escribir nada

   La clave sale de la variable DOCS_PASSWORD o se pide por teclado. Nunca como argumento: quedaría en el historial.
   Con --rotar, "encriptar" y "cambiar-clave" generan otra llave interna y vuelven a encriptar cada archivo.

   Formato: los archivos van con AES-256-GCM y una llave al azar. Esa llave se guarda en docs/clave.json,
   encriptada con la clave (PBKDF2-SHA256). Cada .bin es: 12 bytes de IV + contenido + 16 bytes de control. */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = path.join(RAIZ, "docs");
const CLAVE = path.join(DOCS, "clave.json");
const VUELTAS = 600000;
const MINIMO = 12;
const { subtle } = globalThis.crypto;
const azar = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const b64 = (b) => Buffer.from(b).toString("base64");
const de64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
const txt = (s) => new TextEncoder().encode(s);
const aes = (raw) => subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

function salir(msg) { console.error(msg); process.exit(1); }

async function pedir(variable, pregunta) {
  if (process.env[variable]) return process.env[variable];
  if (!process.stdin.isTTY) salir(`Falta la variable ${variable}.`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((ok) => {
    rl.question(pregunta, (r) => { rl.close(); process.stdout.write("\n"); ok(r); });
    rl._writeToOutput = () => {};
  });
}
function exigirLarga(clave) {
  if (clave.length < MINIMO) {
    salir(`La clave tiene menos de ${MINIMO} caracteres. Los archivos encriptados son públicos, así que se puede probar claves sin límite: usá una frase larga.`);
  }
}
async function derivar(clave, sal, vueltas) {
  const base = await subtle.importKey("raw", txt(clave.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: vueltas }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function cerrar(key, datos, nombre) {
  const iv = azar(12);
  const ct = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: txt(nombre) }, key, datos);
  return Buffer.concat([iv, Buffer.from(ct)]);
}
async function abrir(key, bin, nombre) {
  return Buffer.from(await subtle.decrypt({ name: "AES-GCM", iv: bin.subarray(0, 12), additionalData: txt(nombre) }, key, bin.subarray(12)));
}
async function guardarClave(clave, llave) {
  exigirLarga(clave);
  const sal = azar(16);
  const sobre = await cerrar(await derivar(clave, sal, VUELTAS), llave, "clave");
  fs.writeFileSync(CLAVE, JSON.stringify({ version: 1, kdf: "PBKDF2-SHA256", iteraciones: VUELTAS, sal: b64(sal), llave: b64(sobre) }, null, 2) + "\n");
}
async function leerLlave(clave) {
  const c = JSON.parse(fs.readFileSync(CLAVE, "utf8"));
  try {
    return await abrir(await derivar(clave, de64(c.sal), c.iteraciones), Buffer.from(c.llave, "base64"), "clave");
  } catch { return salir("Clave incorrecta."); }
}
async function leerIndice(key) {
  return JSON.parse(await abrir(key, fs.readFileSync(path.join(DOCS, "indice.bin")), "indice"));
}
function rutaSegura(rel) {
  const abs = path.resolve(RAIZ, rel);
  if (!abs.startsWith(path.join(RAIZ, "content") + path.sep)) salir(`Ruta fuera de content/: ${rel}`);
  return abs;
}

/* El nombre depende del contenido y de la llave: un documento que no cambió conserva su archivo. */
async function encriptar(llave) {
  const manifest = path.join(RAIZ, "manifest.json");
  if (!fs.existsSync(manifest)) salir("No está manifest.json. Para traer lo publicado, corré antes: node scripts/documentos.mjs desencriptar");
  const indice = JSON.parse(fs.readFileSync(manifest, "utf8"));
  const key = await aes(llave);
  const firma = await subtle.importKey("raw", llave, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const vigentes = new Set(["clave.json", "indice.bin"]);
  let nuevos = 0;
  for (const art of indice.artefactos) {
    const datos = fs.readFileSync(rutaSegura(art.path));
    const huella = Buffer.from(await subtle.digest("SHA-256", datos)).toString("hex");
    const id = Buffer.from(await subtle.sign("HMAC", firma, txt(art.path + "\n" + huella))).toString("hex").slice(0, 12);
    art.bin = id;
    art.bytes = datos.length;
    vigentes.add(id + ".bin");
    const destino = path.join(DOCS, id + ".bin");
    if (!fs.existsSync(destino)) { fs.writeFileSync(destino, await cerrar(key, datos, id)); nuevos++; }
  }
  indice.total = indice.artefactos.length;
  indice.cantidad_por_rubro = {};
  for (const a of indice.artefactos) indice.cantidad_por_rubro[a.rubro] = (indice.cantidad_por_rubro[a.rubro] || 0) + 1;
  fs.writeFileSync(path.join(DOCS, "indice.bin"), await cerrar(key, txt(JSON.stringify(indice)), "indice"));
  let borrados = 0;
  for (const f of fs.readdirSync(DOCS)) if (!vigentes.has(f)) { fs.rmSync(path.join(DOCS, f)); borrados++; }
  console.log(`${indice.total} documentos: ${nuevos} encriptados ahora, ${indice.total - nuevos} sin cambios, ${borrados} archivos viejos borrados.`);
}
async function desencriptar(llave, escribir) {
  const key = await aes(llave);
  const indice = await leerIndice(key);
  for (const art of indice.artefactos) {
    const datos = await abrir(key, fs.readFileSync(path.join(DOCS, art.bin + ".bin")), art.bin);
    if (escribir) {
      const destino = rutaSegura(art.path);
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, datos);
    }
    delete art.bin;
  }
  if (escribir) fs.writeFileSync(path.join(RAIZ, "manifest.json"), JSON.stringify(indice, null, 1) + "\n");
  console.log(`${indice.artefactos.length} documentos ${escribir ? "desencriptados en content/" : "abren bien"}.`);
}

const [orden, ...resto] = process.argv.slice(2);
const rotar = resto.includes("--rotar");
fs.mkdirSync(DOCS, { recursive: true });
if (orden === "encriptar") {
  const clave = await pedir("DOCS_PASSWORD", "Clave de Documentos: ");
  const primera = !fs.existsSync(CLAVE);
  let llave = primera ? null : await leerLlave(clave);
  if (primera || rotar) { llave = Buffer.from(azar(32)); await guardarClave(clave, llave); }
  await encriptar(llave);
} else if (orden === "desencriptar" || orden === "probar") {
  await desencriptar(await leerLlave(await pedir("DOCS_PASSWORD", "Clave de Documentos: ")), orden === "desencriptar");
} else if (orden === "cambiar-clave") {
  let llave = await leerLlave(await pedir("DOCS_PASSWORD", "Clave actual: "));
  const nueva = await pedir("DOCS_PASSWORD_NUEVA", "Clave nueva: ");
  exigirLarga(nueva);
  if (rotar) {
    if (!fs.existsSync(path.join(RAIZ, "manifest.json"))) await desencriptar(llave, true);
    llave = Buffer.from(azar(32));
  }
  await guardarClave(nueva, llave);
  if (rotar) await encriptar(llave);
  console.log("Clave cambiada.");
} else {
  salir("Uso: node scripts/documentos.mjs desencriptar | encriptar [--rotar] | cambiar-clave [--rotar] | probar");
}
