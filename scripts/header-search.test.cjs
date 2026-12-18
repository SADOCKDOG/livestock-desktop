const test = require('node:test');
const assert = require('node:assert/strict');
const HeaderSearch = require('../frontend/js/services/header-search.js');

const MUESTRA = [
  { id: 1, fincaId: 10, numero_identificacion: 'ES210050001234', nombre: 'Lucero', especie: 'Bovino', estado: 'activo' },
  { id: 2, fincaId: 10, numero_identificacion: 'ES210050009999', cni: 'CNI-8821', nombre: 'Estrella', especie: 'Ovino', estado: 'activo' },
  { id: 3, fincaId: 10, numero_identificacion: 'EQ-001', nombre: 'Relámpago', especie: 'Equino', identificadores: [{ tipo: 'ueln', valor: '724015000123456' }, { tipo: 'transpondedor_iso', valor: '941000024681357' }] },
  { id: 4, fincaId: 20, numero_identificacion: 'ES210050001234-B', nombre: 'Lucero Otra Finca', especie: 'Bovino', estado: 'activo' },
  { id: 5, fincaId: 10, numero_identificacion: 'ES210050000000', nombre: 'Anulado', anulado: true },
];

test('prioriza coincidencia exacta y prefijo de crotal sobre nombre', () => {
  const res = HeaderSearch.buscarAnimales(MUESTRA, 'ES210050001234', { fincaActivaId: 10 });
  assert.equal(res.totalEnFinca, 1);
  assert.equal(res.enFinca[0].id, 1);
  assert.equal(res.enOtrasFincas, 1);
});

test('busca sin distinguir acentos ni mayusculas y cubre identificadores extendidos (CNI, UELN, chip)', () => {
  const porNombre = HeaderSearch.buscarAnimales(MUESTRA, 'relampago', { fincaActivaId: 10 });
  assert.equal(porNombre.enFinca.length, 1);
  assert.equal(porNombre.enFinca[0].id, 3);

  const porCni = HeaderSearch.buscarAnimales(MUESTRA, 'cni-8821', { fincaActivaId: 10 });
  assert.equal(porCni.enFinca.length, 1);
  assert.equal(porCni.enFinca[0].id, 2);

  const porUeln = HeaderSearch.buscarAnimales(MUESTRA, '724015000123456', { fincaActivaId: 10 });
  assert.equal(porUeln.enFinca.length, 1);
  assert.equal(porUeln.enFinca[0].id, 3);

  const porChip = HeaderSearch.buscarAnimales(MUESTRA, '941000024681357', { fincaActivaId: 10 });
  assert.equal(porChip.enFinca.length, 1);
  assert.equal(porChip.enFinca[0].id, 3);
});

test('excluye animales anulados y separa resultados de otras explotaciones', () => {
  const anulado = HeaderSearch.buscarAnimales(MUESTRA, 'ES210050000000', { fincaActivaId: 10 });
  assert.equal(anulado.totalEnFinca, 0);

  const otra = HeaderSearch.buscarAnimales(MUESTRA, 'Otra Finca', { fincaActivaId: 10 });
  assert.equal(otra.totalEnFinca, 0);
  assert.equal(otra.enOtrasFincas, 1);
});

test('respeta limite maximo del desplegable y escapa HTML de forma segura', () => {
  const muchos = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    fincaId: 10,
    numero_identificacion: `ES99000000${String(i).padStart(2, '0')}`,
  }));
  const res = HeaderSearch.buscarAnimales(muchos, 'ES99', { fincaActivaId: 10, limit: 8 });
  assert.equal(res.enFinca.length, 8);
  assert.equal(res.totalEnFinca, 12);

  assert.equal(HeaderSearch.escaparHtml('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;');
});
