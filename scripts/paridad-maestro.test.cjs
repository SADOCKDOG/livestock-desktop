'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { comparar, sinRevisar, preservados } = require('./paridad-maestro.cjs');

const app = (cuerpos) => 'const App = {\n' + Object.entries(cuerpos)
  .map(([n, c]) => `  async ${n}(a) {\n    ${c}\n  },\n`).join('\n') + '};\n';
const dif = (a, b) => ({ 'js/app.js': comparar(app(a), app(b), 'js/app.js') });

test('ignora finales de línea y el token de caché', () => {
  assert.deepEqual(comparar('  f() {\n    x("a.js?v=7.46");\n  },\n', '  f() {\r\n    x("a.js?v=6.99");\r\n  },\r\n', 'js/app.js'), {});
});

test('una diferencia revisada no avisa y vuelve a avisar si cambia cualquiera de los lados', () => {
  const revisado = dif({ init: 'uno' }, { init: 'dos' });
  assert.deepEqual(sinRevisar(revisado, revisado), []);
  assert.match(sinRevisar(dif({ init: 'uno!' }, { init: 'dos' }), revisado)[0].que, /en Maestro y no en Desktop/);
  assert.match(sinRevisar(dif({ init: 'uno' }, { init: 'dos!' }), revisado)[0].que, /en Desktop y no en Maestro/);
});

test('avisa de una función que falta en uno de los lados', () => {
  const soloDesktop = sinRevisar(dif({ init: 'x' }, { init: 'x', nueva: 'y' }), {});
  assert.deepEqual(soloDesktop.map(a => a.unidad), ['nueva']);
  assert.match(soloDesktop[0].que, /antes en Maestro/);
  assert.match(sinRevisar(dif({ init: 'x', nueva: 'y' }, { init: 'x' }), {})[0].que, /falta en Desktop/);
});

test('retocar una función propia ya revisada no obliga a repetir la revisión', () => {
  const revisado = dif({ init: 'x' }, { init: 'x', menu: 'y' });
  assert.deepEqual(sinRevisar(dif({ init: 'x' }, { init: 'x', menu: 'z' }), revisado), []);
});

test('lee la lista de archivos propios del script de sincronización', () => {
  const lista = preservados();
  assert.ok(lista.includes('js/app.js') && lista.includes('index.html'));
  assert.ok(!lista.includes('js/soporte-panel.js'), 'los comentados no cuentan');
});
