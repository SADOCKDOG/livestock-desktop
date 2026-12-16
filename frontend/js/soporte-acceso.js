/**
 * Acceso rápido a Soporte en el móvil: botón en la cabecera, entrada en el menú
 * «Más» y contador de incidencias con novedades.
 *
 * El escritorio no carga este módulo: allí el acceso vive en la barra lateral.
 * Qué cuenta como novedad lo decide SupportAPI, con las mismas marcas de leído
 * que usan el panel y la pantalla de incidencias.
 */
(function () {
  'use strict';

  var incidencias = [];
  var consultando = null;

  function contar(api, lista) {
    return (lista || []).filter(function (i) {
      return api.tieneRespuestaNueva(i) || api.tieneEstadoNuevo(i);
    }).length;
  }

  function texto(n) { return n > 9 ? '9+' : String(n); }

  function pintar() {
    var api = window.SupportAPI;
    var n = api && api.tieneSesion() ? contar(api, incidencias) : 0;
    document.querySelectorAll('[data-soporte-contador]').forEach(function (el) {
      el.textContent = texto(n);
      el.hidden = n === 0;
    });
    var boton = document.getElementById('header-soporte');
    if (boton) {
      boton.setAttribute('aria-label', n
        ? 'Soporte: ' + n + (n === 1 ? ' incidencia con novedades' : ' incidencias con novedades')
        : 'Soporte');
    }
    return n;
  }

  function refrescar() {
    var api = window.SupportAPI;
    if (!api || !api.tieneSesion() || (api.esOAuthNativo() && !api.accesoQaActivo())) {
      incidencias = [];
      return Promise.resolve(pintar());
    }
    if (consultando) return consultando;
    consultando = api.listarIncidencias()
      .then(function (lista) { incidencias = lista || []; })
      .catch(function () { /* sin red: se deja el contador como estaba */ })
      .then(function () { consultando = null; return pintar(); });
    return consultando;
  }

  /** Con novedades se va directo a leerlas; sin ellas, a contar una incidencia. */
  function abrir() {
    window.location.hash = pintar() ? '#/mis-incidencias' : '#/soporte';
  }

  function alCambiar(api, metodo) {
    var original = api[metodo];
    if (typeof original !== 'function') return;
    api[metodo] = function () {
      var resultado = original.apply(this, arguments);
      setTimeout(pintar, 0);
      return resultado;
    };
  }

  function iniciar() {
    var api = window.SupportAPI;
    if (!api) return;
    alCambiar(api, 'marcarLeida');
    alCambiar(api, 'marcarEstadoVisto');

    var boton = document.getElementById('header-soporte');
    if (boton) boton.addEventListener('click', abrir);

    refrescar();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refrescar(); });
    var app = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (app && app.addListener) {
      app.addListener('appStateChange', function (e) { if (e && e.isActive) refrescar(); });
    }
    window.addEventListener('hashchange', function () {
      if (/^#\/(soporte|mis-incidencias)/.test(window.location.hash) || window.location.hash === '#/' ) refrescar();
    });
    // Con la app abierta delante, una respuesta puede llegar en cualquier momento.
    setInterval(function () { if (!document.hidden) refrescar(); }, 120000);
  }

  window.SoporteAcceso = { contar: contar, refrescar: refrescar, abrir: abrir };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
