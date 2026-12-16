#!/usr/bin/env node
/**
 * Control de paridad Maestro → Desktop.
 *
 * Norma: todo desarrollo entra primero en LIVESTOCK-MANAGER y de ahí pasa a Desktop.
 * El sync no toca los archivos propios de la piel ERP (la $preservedList de
 * sync-from-master.ps1), así que un cambio hecho en uno solo de los lados no avisaba.
 * Aquí se comparan función a función y se guarda qué diferencias están revisadas:
 * cualquier otra, en cualquiera de los dos sentidos, hace fallar el control.
 *
 *   node scripts/paridad-maestro.cjs <ruta-maestro>                     comprobar
 *   node scripts/paridad-maestro.cjs <ruta-maestro> --aceptar "motivo"  dar por revisadas
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RAIZ = path.resolve(__dirname, '..');
const REGISTRO = path.join(__dirname, 'paridad-maestro.json');
// No contienen desarrollo: uno se genera en cada build y el otro es el número de versión.
const GENERADOS = new Set(['js/mode-config.js', 'js/app-version.js']);

const huella = texto => crypto.createHash('sha256').update(texto).digest('hex').slice(0, 16);

function normalizar(texto) {
  return texto.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\?v=[\d.]+/g, '?v=').replace(/[ \t]+$/gm, '');
}

/** Divide un JS en sus funciones de primer nivel (sangría 2) y deja el resto aparte. */
function unidades(texto, archivo) {
  const partes = {};
  if (!archivo.endsWith('.js')) return { '(archivo)': normalizar(texto) };
  const resto = [];
  let nombre = null;
  for (const linea of normalizar(texto).split('\n')) {
    if (!nombre) {
      const m = linea.match(/^ {2}(?:async )?(?:function )?([A-Za-z_$][\w$]*)\(.*\) \{$/);
      if (!m) { if (linea) resto.push(linea); continue; }
      nombre = m[1];
      while (nombre in partes) nombre += "'";
      partes[nombre] = '';
    }
    partes[nombre] += linea + '\n';
    if (/^ {2}\},?$/.test(linea)) nombre = null;
  }
  partes['(resto)'] = resto.join('\n');
  return partes;
}

/** Diferencias entre dos versiones: { unidad: { maestro, desktop } } con null si falta. */
function comparar(maestro, desktop, archivo) {
  const a = maestro === null ? {} : unidades(maestro, archivo);
  const b = desktop === null ? {} : unidades(desktop, archivo);
  const salida = {};
  for (const u of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[u] === b[u]) continue;
    // Lo que solo existe en un lado se registra por su presencia: retocar el menú
    // lateral, que es propio de Desktop, no debe obligar a revisar nada.
    salida[u] = a[u] === undefined ? { maestro: null, desktop: 'propio' }
      : b[u] === undefined ? { maestro: 'propio', desktop: null }
        : { maestro: huella(a[u]), desktop: huella(b[u]) };
  }
  return salida;
}

function preservados() {
  const ps1 = fs.readFileSync(path.join(__dirname, 'sync-from-master.ps1'), 'utf8');
  const bloque = ps1.slice(ps1.indexOf('$preservedList = @('));
  const rutas = [];
  for (const linea of bloque.slice(0, bloque.search(/^\)/m)).split(/\r?\n/)) {
    const m = linea.match(/^\s*'([^']+)'/);
    if (m) rutas.push(m[1].replace(/\\/g, '/'));
  }
  return rutas;
}

function leer(raiz, archivo) {
  const ruta = path.join(raiz, archivo);
  return fs.existsSync(ruta) && fs.statSync(ruta).isFile() ? fs.readFileSync(ruta, 'utf8') : null;
}

function diferencias(maestro, desktop, archivos) {
  const salida = {};
  for (const archivo of archivos) {
    if (GENERADOS.has(archivo)) continue;
    const a = leer(maestro, archivo);
    const b = leer(desktop, archivo);
    if (a === null) continue; // Archivo o carpeta que solo existe en Desktop.
    const d = comparar(a, b, archivo);
    if (Object.keys(d).length) salida[archivo] = d;
  }
  return salida;
}

/** Diferencias que nadie ha revisado, con una explicación de qué ha cambiado. */
function sinRevisar(actuales, registro) {
  const avisos = [];
  for (const [archivo, unidadesArchivo] of Object.entries(actuales)) {
    for (const [unidad, actual] of Object.entries(unidadesArchivo)) {
      const previo = registro[archivo]?.[unidad];
      if (previo && previo.maestro === actual.maestro && previo.desktop === actual.desktop) continue;
      let que = 'diferencia nueva';
      if (actual.maestro === null) que = 'solo está en Desktop: debe entrar antes en Maestro';
      else if (actual.desktop === null) que = 'solo está en Maestro: falta en Desktop';
      else if (previo && previo.maestro !== actual.maestro && previo.desktop === actual.desktop) que = 'ha cambiado en Maestro y no en Desktop';
      else if (previo && previo.maestro === actual.maestro) que = 'ha cambiado en Desktop y no en Maestro';
      else if (previo) que = 'ha cambiado en los dos lados';
      avisos.push({ archivo, unidad, que });
    }
  }
  return avisos;
}

function principal(args) {
  const i = args.indexOf('--aceptar');
  const motivo = i >= 0 ? args[i + 1] : null;
  const maestro = args[0];
  if (!maestro || maestro.startsWith('--') || !fs.existsSync(path.join(maestro, 'js', 'app.js'))) {
    console.error('Uso: node scripts/paridad-maestro.cjs <ruta-maestro> [--aceptar "motivo"]');
    return 2;
  }
  if (i >= 0 && !motivo?.trim()) {
    console.error('Indica el motivo por el que estas diferencias son correctas.');
    return 2;
  }
  const registro = fs.existsSync(REGISTRO) ? JSON.parse(fs.readFileSync(REGISTRO, 'utf8')) : {};
  const actuales = diferencias(maestro, path.join(RAIZ, 'frontend'), preservados());
  const avisos = sinRevisar(actuales, registro);

  if (motivo) {
    const nuevas = new Set(avisos.map(a => a.archivo + '\n' + a.unidad));
    for (const [archivo, us] of Object.entries(actuales)) {
      for (const [unidad, d] of Object.entries(us)) {
        d.motivo = nuevas.has(archivo + '\n' + unidad) ? motivo.trim() : registro[archivo][unidad].motivo;
      }
    }
    fs.writeFileSync(REGISTRO, JSON.stringify(actuales, null, 2) + '\n');
    console.log(`Paridad: ${avisos.length} diferencias dadas por revisadas.`);
    return 0;
  }
  if (!avisos.length) {
    console.log('Paridad con Maestro: sin diferencias por revisar.');
    return 0;
  }
  console.error(`\n  PARIDAD CON MAESTRO: ${avisos.length} diferencias sin revisar\n`);
  for (const a of avisos) console.error(`  - ${a.archivo} · ${a.unidad}: ${a.que}`);
  console.error('\n  Iguala los dos lados empezando por Maestro. Si la diferencia es propia de la piel ERP:');
  console.error('      node scripts/paridad-maestro.cjs <ruta-maestro> --aceptar "motivo"\n');
  return 1;
}

module.exports = { comparar, sinRevisar, preservados };
if (require.main === module) process.exitCode = principal(process.argv.slice(2));
