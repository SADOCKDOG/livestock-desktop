/**
 * support-transporte.js — transporte compartido de Soporte con IA.
 *
 * En OAuth QA el puente controla el origen y las credenciales. El resto
 * conserva su transporte HTTP, incluido QA antiguo por cookie de Access.
 */
(function () {
  'use strict';

  var PRODUCCION_BASE = 'https://livestock-manager-support-api-production.livestock-desktop.workers.dev';

  function esEntornoQA() {
    if (typeof document === 'undefined' || !document.documentElement) return false;
    return document.documentElement.getAttribute('data-soporte-entorno') === 'qa';
  }

  var oauthNativo = typeof document !== 'undefined' &&
    document.documentElement?.dataset.soporteTransporte === 'oauth-nativo';

  var mensajesQA = {
    QA_CONFIGURACION: 'El puente nativo de Soporte QA no está disponible.',
    QA_ACCESS_REQUERIDO: 'Inicia Access QA para continuar.',
    QA_SUPPORT_SESSION: 'La sesión sintética de Soporte QA no está vigente.',
    QA_ACCESS_BUSY: 'Ya hay un inicio de Access QA en curso.',
    QA_ACCESS_CANCELLED: 'La operación de Access QA se canceló.',
    QA_ACCESS_TIMEOUT: 'La operación de Access QA agotó el tiempo de espera.',
    QA_ACCESS_REQUEST_NOT_ALLOWED: 'La operación no está permitida en Soporte QA.',
    QA_ACCESS_INVALID_REQUEST: 'La solicitud JSON no es válida.',
    QA_ACCESS_PAYLOAD_TOO_LARGE: 'La solicitud de Soporte QA es demasiado grande.',
    QA_ACCESS_TRANSPORT: 'No se pudo completar la operación de Access QA.',
  };

  function errorQA(codigo, mensaje) {
    var err = new Error(mensaje || mensajesQA[codigo]);
    err.codigo = codigo;
    return err;
  }

  async function llamarPuente(operacion, datos) {
    if (!oauthNativo || !esEntornoQA()) throw errorQA('QA_CONFIGURACION');
    var puente = window.Capacitor?.Plugins?.QaAccess;
    if (typeof puente?.[operacion] !== 'function') throw errorQA('QA_CONFIGURACION');
    try {
      return await puente[operacion](datos);
    } catch (e) {
      var codigo = e?.code === 'QA_ACCESS_REQUIRED' ? 'QA_ACCESS_REQUERIDO' : e?.code;
      if (e?.code === 'UNIMPLEMENTED') codigo = 'QA_CONFIGURACION';
      throw errorQA(Object.hasOwn(mensajesQA, codigo) ? codigo : 'QA_ACCESS_TRANSPORT');
    }
  }

  async function pedirNativo(ruta, opts) {
    // El puente aplica además su lista cerrada de rutas y métodos admitidos.
    if (typeof ruta !== 'string' || !/^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(ruta)) {
      throw errorQA('QA_ACCESS_REQUEST_NOT_ALLOWED');
    }
    var datos = { ruta: ruta, metodo: opts.method || 'GET' };
    if (opts.body != null) {
      try { datos.json = JSON.parse(opts.body); }
      catch (e) { throw errorQA('QA_ACCESS_INVALID_REQUEST'); }
      if (!datos.json || typeof datos.json !== 'object' || Array.isArray(datos.json)) {
        throw errorQA('QA_ACCESS_INVALID_REQUEST');
      }
    }
    var respuesta = await llamarPuente('pedir', datos);
    var status = respuesta?.status;
    if (status === 401 || (status >= 300 && status < 400)) throw errorQA('QA_ACCESS_REQUERIDO');
    if (!Number.isInteger(status) || status < 200 || status > 599) throw errorQA('QA_ACCESS_TRANSPORT');
    var cuerpo = [204, 205].includes(status) ? null : JSON.stringify(respuesta.json ?? null);
    return new Response(cuerpo, { status: status, headers: { 'Content-Type': 'application/json' } });
  }

  function resolverBase() {
    if (oauthNativo) throw errorQA('QA_CONFIGURACION', 'El origen de Soporte QA lo fija el puente nativo.');
    var hayOverride = typeof window !== 'undefined' &&
      Object.prototype.hasOwnProperty.call(window, 'SUPPORT_API_BASE');
    var base = hayOverride ? window.SUPPORT_API_BASE : '';

    if (esEntornoQA()) {
      if (typeof base !== 'string' || !base) {
        throw errorQA('QA_CONFIGURACION', 'Falta configurar el origen HTTPS de QA para Soporte.');
      }
      var parsed;
      try {
        parsed = new URL(base);
      } catch (e) {
        throw errorQA('QA_CONFIGURACION', 'El origen de QA de Soporte no es una URL válida.');
      }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        throw errorQA('QA_CONFIGURACION', 'El origen de QA de Soporte debe ser HTTPS y sin credenciales en la URL.');
      }
      return parsed.origin;
    }

    if (hayOverride) {
      return base == null ? '' : String(base);
    }
    return PRODUCCION_BASE;
  }

  function construirUrl(base, ruta) {
    var r = String(ruta || '');
    if (/^https?:\/\//i.test(r)) return r;
    if (!base) return r;
    return base.replace(/\/+$/, '') + (r.charAt(0) === '/' ? r : '/' + r);
  }

  var SupportTransporte = {
    esQA: esEntornoQA,
    baseUrl: resolverBase,
    estadoQa: function () { return llamarPuente('estado'); },
    iniciarQa: function () { return llamarPuente('iniciar'); },
    fetch: function (ruta, opciones) {
      var opts = Object.assign({}, opciones || {});
      if (oauthNativo) return pedirNativo(ruta, opts);
      var base = resolverBase();
      var url = construirUrl(base, ruta);
      if (esEntornoQA()) {
        opts.credentials = 'include';
      }
      return window.fetch(url, opts);
    },
  };

  if (typeof window !== 'undefined') {
    window.SupportTransporte = SupportTransporte;
  }
})();
