/**
 * support-api.js — cliente del backend de soporte.
 *
 * Unico punto del frontend que habla con el Worker. Guarda la sesion, la
 * renueva revalidando la compra y expone las llamadas de tickets.
 *
 * El usuario nunca ve GitHub: aqui se manejan «incidencias» con su estado en
 * espanol, no issues.
 *
 * Compartido por Android y PWA: no duplicar esta logica en ningun otro sitio.
 */
(function () {
  'use strict';

  // Worker en produccion. window.SUPPORT_API_BASE permite apuntar a otro
  // entorno (pruebas) sin tocar este fichero.
  var BASE = ('SUPPORT_API_BASE' in window ? window.SUPPORT_API_BASE : 'https://livestock-manager-support-api-production.livestock-desktop.workers.dev');

  var CLAVE_SESION = 'livestock_support_session';
  // Se lee del HTML aunque falte el adaptador: QA no debe recuperar la sesión web ni caer a fetch.
  var oauthNativo = window.document?.documentElement?.dataset.soporteTransporte === 'oauth-nativo';
  var estadoQa = { access: 'ausente', sesionSoporte: false, licencia: null };
  var accessRequerido = false;
  // Un token local solo prueba que hubo un canje: hasta que el Worker responda a
  // la comprobación de salud el acceso no se da por activo.
  var accessConfirmado = false;
  var inicioQa = 'ninguno';
  var INICIOS_TERMINADOS = ['completado', 'fallido', 'cancelado', 'caducado'];
  var revisionAccessQa = 0;
  var revisionReanudacionQa = 0;
  var licenciaDenegadaQa = false;
  var consultaQa;
  var revisionQa = 0;
  var inicioPendiente = false;
  var temporizadorQa;

  function errorQa(codigo, mensaje) {
    return Object.assign(new Error(mensaje), { codigo: codigo });
  }

  function avisarEstadoQa() {
    window.dispatchEvent(new Event('soporte-qa-estado'));
  }

  function actualizarInicioQa(inicio) {
    if (inicioQa === inicio) return;
    inicioQa = inicio;
    avisarEstadoQa();
  }

  function actualizarEstadoQa(estado) {
    if (estado.access !== 'activa') accessConfirmado = false;
    var sesion = estado.sesionSoporte === true;
    var lic = sesion && estado.licencia;
    var nuevo = {
      access: ['ausente', 'activa', 'caducada'].includes(estado.access) ? estado.access : 'ausente',
      sesionSoporte: sesion,
      licencia: lic ? { activa: lic.activa === true, expira: typeof lic.expira === 'string' ? lic.expira : null } : null,
    };
    if (JSON.stringify(estadoQa) === JSON.stringify(nuevo)) return;
    estadoQa = nuevo;
    avisarEstadoQa();
  }

  function transporteQa(operacion) {
    var transporte = window.SupportTransporte;
    if (typeof transporte?.[operacion] !== 'function') {
      throw errorQa('QA_CONFIGURACION', 'El puente nativo de Soporte QA no está disponible.');
    }
    return transporte;
  }

  function registrarRechazoAccessQa() {
    // También cuenta un rechazo recibido mientras ya está visible el aviso.
    revisionAccessQa++;
    accessConfirmado = false;
    if (accessRequerido) return;
    accessRequerido = true;
    avisarEstadoQa();
  }

  async function confirmarAccessQa() {
    if (estadoQa.access !== 'activa' || (accessConfirmado && !accessRequerido)) return;
    var revision = revisionAccessQa;
    var respuesta;
    try {
      // Salud no reintenta la operación original ni toca la sesión de Soporte.
      respuesta = await transporteQa('fetch').fetch('/', { method: 'GET' });
    } catch (e) {
      if (e?.codigo === 'QA_ACCESS_REQUERIDO') registrarRechazoAccessQa();
      throw e;
    }
    var datos = respuesta.status === 200 ? await respuesta.json().catch(function () { return null; }) : null;
    if (datos?.ok !== true) throw errorQa('QA_ACCESS_TRANSPORT', 'No se pudo confirmar el acceso a Soporte QA.');
    if (revision !== revisionAccessQa || estadoQa.access !== 'activa') return;
    if (accessConfirmado && !accessRequerido) return;
    accessRequerido = false;
    accessConfirmado = true;
    inicioPendiente = false;
    avisarEstadoQa();
  }

  // Fecha de la ultima respuesta ya vista de cada incidencia. Vive en el
  // dispositivo y no en el servidor: es una comodidad visual y no merece una
  // llamada mas ni un campo por usuario en KV. Al cambiar de movil todo vuelve
  // a verse como nuevo, que es el lado seguro del fallo.
  var CLAVE_LEIDAS = 'livestock_incidencias_leidas';

  // Ultimo estado que el usuario ha visto de cada incidencia, para poder avisar
  // cuando cambia («ahora se esta mirando tu incidencia») sin una llamada mas:
  // el listado que ya se descarga trae el estado actual. Misma decision que
  // CLAVE_LEIDAS: vive en el dispositivo y es una comodidad visual.
  var CLAVE_ESTADOS = 'livestock_incidencias_estados_vistos';
  var CLAVE_ESTADOS_AVISADOS = 'livestock_incidencias_estados_avisados';

  // El servidor puede tardar hasta un minuto en devolver lo último que se guardó.
  // Durante ese margen se recuerda, solo en memoria, lo que el usuario acaba de
  // hacer y el detalle más reciente que ya ha visto, para no enseñarle un paso atrás.
  var MARGEN_RETRASO_MS = 2 * 60 * 1000;
  var recientes = {};

  function reciente(ticketId) {
    var r = recientes[ticketId];
    if (r && Date.now() < r.hasta) return r;
    delete recientes[ticketId];
    return null;
  }

  function anotarReciente(ticketId, cambios) {
    recientes[ticketId] = Object.assign(
      reciente(ticketId) || { propias: [] }, cambios, { hasta: Date.now() + MARGEN_RETRASO_MS });
  }

  function esAnterior(a, b) { return Date.parse(a) < Date.parse(b); }

  function conciliarDetalle(d) {
    var r = d && reciente(d.ticket_id);
    if (!r) return d;
    var respuestas = (d.respuestas || []).slice();
    var visto = r.detalle;
    if (visto) {
      // Estado e hilo se propagan por separado, así que se concilian por separado.
      if (esAnterior(d.updated_at, visto.updated_at)) {
        d = Object.assign({}, d, {
          estado: visto.estado,
          updated_at: visto.updated_at,
          cerrada_at: visto.cerrada_at,
          confirmada_at: visto.confirmada_at,
          analisis_estado: visto.analisis_estado,
        });
      }
      // Solo un hilo más corto está atrasado: con igual número, el servidor puede
      // haber sustituido un acuse provisional por el análisis definitivo.
      if (respuestas.length < visto.respuestas.length) {
        visto.respuestas.forEach(function (p) {
          if (!respuestas.some(function (x) { return x.autor === p.autor && x.fecha === p.fecha; })) respuestas.push(p);
        });
      }
    }
    r.propias.forEach(function (p) {
      var esta = respuestas.some(function (x) { return x.autor === p.autor && x.fecha === p.fecha; });
      if (!esta) respuestas.push(p);
    });
    respuestas.sort(function (a, b) { return String(a.fecha).localeCompare(String(b.fecha)); });
    d = Object.assign({}, d, { respuestas: respuestas });
    if (r.estado && esAnterior(d.updated_at, r.estadoDesde)) {
      d.estado = r.estado;
      d.updated_at = r.estadoDesde;
      if (r.estado !== 'resuelta') { d.cerrada_at = null; d.confirmada_at = null; }
    }
    // Vale solo para el cierre que se aceptó: uno posterior pide otra confirmación.
    if (r.confirmada && !d.confirmada_at && d.estado === 'resuelta' &&
        !(Date.parse(d.cerrada_at) > Date.parse(r.confirmada))) {
      d.confirmada_at = r.confirmada;
    }
    return d;
  }

  var SupportAPI = {
    esOAuthNativo: function () { return oauthNativo; },

    /** ausente | sin_confirmar | activa | caducada */
    estadoAccessQa: function () {
      if (accessRequerido) return 'caducada';
      return estadoQa.access === 'activa' && !accessConfirmado ? 'sin_confirmar' : estadoQa.access;
    },

    /** Resultado del último inicio de Access, en palabras para el usuario. */
    mensajeInicioQa: function () {
      if (inicioQa === 'completado') {
        // Un acceso que ya caducó no está «pendiente»: basta con el título del aviso.
        if (this.estadoAccessQa() === 'caducada') return '';
        return this.accesoQaActivo() ? 'Acceso completado y confirmado por el servidor.'
          : 'El acceso terminó, pero el servidor todavía no lo ha confirmado. Pulsa «Actualizar estado QA».';
      }
      return {
        en_curso: 'Completa el acceso en el navegador y vuelve a la aplicación.',
        fallido: 'No se pudo completar el acceso. Inténtalo de nuevo.',
        cancelado: 'El acceso se canceló. Puedes volver a iniciarlo.',
        caducado: 'El acceso superó el tiempo máximo. Inícialo de nuevo.',
        sin_resultado: 'El acceso sigue sin resultado. Pulsa «Actualizar estado QA» en unos segundos.',
      }[inicioQa] || '';
    },

    accesoQaActivo: function () { return this.estadoAccessQa() === 'activa'; },

    async refrescarEstadoQa() {
      if (!oauthNativo) return;
      if (!consultaQa) {
        var revision = revisionQa;
        consultaQa = Promise.resolve().then(async function () {
          var estado = await transporteQa('estadoQa').estadoQa();
          if (!estado || typeof estado.sesionSoporte !== 'boolean') {
            throw errorQa('QA_ACCESS_TRANSPORT', 'No se pudo consultar el estado de Soporte QA.');
          }
          // Un rechazo de sesión más reciente no puede ser deshecho por una consulta anterior.
          if (revision !== revisionQa) return;
          actualizarEstadoQa(estado);
          // Tras un rechazo explícito, la recuperación la decide quien la solicita.
          try {
            if (!accessConfirmado && !accessRequerido) await confirmarAccessQa();
          } finally {
            // Después de confirmar, para anunciar un único resultado.
            if (INICIOS_TERMINADOS.includes(estado.inicio)) inicioPendiente = false;
            if (estado.inicio === 'ninguno' || estado.inicio === 'en_curso' || INICIOS_TERMINADOS.includes(estado.inicio)) {
              actualizarInicioQa(estado.inicio);
            }
          }
        }).finally(function () { consultaQa = null; });
      }
      return consultaQa;
    },

    async iniciarAccessQa() {
      if (!oauthNativo) return;
      await transporteQa('iniciarQa').iniciarQa();
      inicioPendiente = true;
      actualizarInicioQa('en_curso');
    },

    async reanudarQa(alActualizar) {
      if (!oauthNativo) return;
      clearTimeout(temporizadorQa);
      var reanudacion = ++revisionReanudacionQa;
      // El canje nativo puede agotar 25 s entre conexión y lectura.
      var reintentos = [250, 750, 1500, 3000, 5000, 5000, 5000, 5000, 5000];
      var comprobar = async () => {
        try {
          await this.refrescarEstadoQa();
          if (reanudacion !== revisionReanudacionQa) return;
          await confirmarAccessQa();
          if (reanudacion !== revisionReanudacionQa) return;
          if (this.accesoQaActivo()) inicioPendiente = false;
          if (alActualizar) alActualizar();
        } catch (e) { /* Una consulta fallida no altera los metadatos. */ }
        // El host puede volver antes de que el canje nativo del callback termine.
        if (reanudacion !== revisionReanudacionQa) return;
        if (inicioPendiente && reintentos.length) temporizadorQa = setTimeout(comprobar, reintentos.shift());
        else {
          if (inicioPendiente && inicioQa === 'en_curso') actualizarInicioQa('sin_resultado');
          inicioPendiente = false;
        }
      };
      await comprobar();
    },

    _sesion: (function () {
      if (oauthNativo) return null;
      try {
        return JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null');
      } catch (e) {
        return null;
      }
    })(),

    /** Hay sesion y no ha caducado. */
    tieneSesion: function () {
      if (oauthNativo) return estadoQa.sesionSoporte;
      if (!this._sesion || !this._sesion.token) return false;
      return !this._sesion.expira || Date.parse(this._sesion.expira) > Date.now();
    },

    /**
     * La licencia tiene su propia caducidad, distinta de la de la sesion: la
     * sesion dura 24 h y la suscripcion se renueva por su cuenta. Comprobar
     * solo el flag `activa` daba por buena una licencia vencida hace rato, asi
     * que el usuario escribia la incidencia entera y solo fallaba al enviarla.
     */
    licenciaActiva: function () {
      var lic = this.licenciaGuardada();
      if (!lic || !lic.activa) return false;
      return !lic.expira || Date.parse(lic.expira) > Date.now();
    },

    /**
     * Determina si una suscripcion/licencia se encuentra expirada.
     *
     * Reglas:
     * - Siempre retorna booleano, nunca lanza excepciones.
     * - Si la entrada es nula, undefined o no es un objeto valido -> false.
     * - Solo se evalua si licencia.activa (contrato real del Worker: { activa, expira }).
     * - Si no existe fecha de expiracion (ausente, null, undefined o vacio)
     *   se considera licencia vitalicia -> false.
     * - Si la fecha de expiracion es anterior o igual a la fecha/hora actual
     *   -> true (expirada).
     * - Si la fecha de expiracion es posterior a la fecha/hora actual -> false.
     */
    validarSuscripcionExpirada: function (licencia) {
      try {
        if (licencia === null || licencia === undefined) {
          return false;
        }
        if (typeof licencia !== 'object') {
          return false;
        }
        if (Array.isArray(licencia)) {
          return false;
        }
        if (!licencia.activa) {
          return false;
        }
        var expira = licencia.expira;
        if (expira === undefined || expira === null || expira === '') {
          return false;
        }
        var ts = Date.parse(expira);
        if (isNaN(ts)) {
          return false;
        }
        var ahora = Date.now();
        if (ts <= ahora) {
          return true;
        }
        return false;
      } catch (e) {
        return false;
      }
    },

    _guardarSesion: function (sesion) {
      if (oauthNativo) return;
      this._sesion = sesion;
      try {
        localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
      } catch (e) {}
    },

    cerrarSesion: function () {
      recientes = {};
      if (oauthNativo) {
        revisionQa++;
        licenciaDenegadaQa = false;
        actualizarEstadoQa({ access: estadoQa.access, sesionSoporte: false, licencia: null });
        return;
      }
      this._sesion = null;
      try {
        localStorage.removeItem(CLAVE_SESION);
      } catch (e) {}
    },

    async _peticion(ruta, opciones) {
      opciones = opciones || {};
      var cabeceras = oauthNativo ? undefined : { 'Content-Type': 'application/json' };
      if (!oauthNativo && this._sesion && this._sesion.token) {
        cabeceras.Authorization = 'Bearer ' + this._sesion.token;
      }

      var respuesta;
      try {
        var fetchOpciones = {
          method: opciones.method || 'GET',
          headers: cabeceras,
          body: opciones.body ? JSON.stringify(opciones.body) : undefined,
        };
        if (oauthNativo) {
          respuesta = await transporteQa('fetch').fetch(ruta, fetchOpciones);
        } else if (window.SupportTransporte && typeof window.SupportTransporte.fetch === 'function') {
          respuesta = await window.SupportTransporte.fetch(ruta, fetchOpciones);
        } else {
          respuesta = await fetch(BASE + ruta, fetchOpciones);
        }
      } catch (e) {
        if (oauthNativo) {
          if (e?.codigo === 'QA_SUPPORT_SESSION') this.cerrarSesion();
          if (e?.codigo === 'QA_ACCESS_REQUERIDO') registrarRechazoAccessQa();
          throw e;
        }
        if (e && e.codigo === 'QA_CONFIGURACION') {
          throw e;
        }
        // Sin red: la app es offline-first, pero el soporte no puede serlo.
        throw new Error('Sin conexión. El soporte necesita internet.');
      }

      var datos = null;
      try {
        datos = await respuesta.json();
      } catch (e) {}

      if (respuesta.status === 401) {
        this.cerrarSesion();
        throw new Error('Tu sesión ha caducado. Vuelve a entrar en Soporte.');
      }

      // La licencia ha vencido mientras la sesion seguia viva. La suscripcion
      // puede haberse renovado ya en Google, asi que se revalida el token de
      // compra y se reintenta una sola vez. Sin esto el usuario se quedaba
      // bloqueado hasta que se le ocurriera pulsar «Ya lo tengo» a ciegas.
      var caducada =
        respuesta.status === 403 &&
        datos &&
        (datos.codigo === 'LICENCIA_CADUCADA' || datos.codigo === 'LICENCIA_INACTIVA');

      if (caducada && oauthNativo && !licenciaDenegadaQa) {
        licenciaDenegadaQa = true;
        avisarEstadoQa();
      }
      if (caducada && !oauthNativo && !opciones._reintento && window.PurchaseManager &&
          window.PurchaseManager.revalidarSoporte) {
        // El try es imprescindible: revalidar() lanza si no hay red o si el
        // servidor no contesta, y ese error taparia el LICENCIA_CADUCADA que
        // la vista necesita para mandar al usuario a la pantalla de licencia.
        var renovada = false;
        try {
          renovada = await window.PurchaseManager.revalidarSoporte();
        } catch (e) {
          console.warn('[SupportAPI] no se pudo revalidar la licencia:', e);
        }
        if (renovada) {
          opciones._reintento = true;
          return this._peticion(ruta, opciones);
        }
      }

      if (!respuesta.ok) {
        var error = new Error((datos && datos.error) || 'No se pudo completar la operación');
        error.codigo = datos && datos.codigo;
        throw error;
      }
      return datos;
    },

    /**
     * Identificador de esta instalacion, guardado en el almacen `meta` de la
     * base de datos de la app.
     *
     * Va ahi y no en localStorage por dos motivos: `meta` entra en la copia de
     * seguridad (exportBackup vuelca todos los almacenes), y no se pierde al
     * borrar los datos del navegador interno.
     *
     * Para que sirve: la identidad de soporte se deriva del token de compra de
     * Google, que cambia cuando la suscripcion caduca y se vuelve a comprar. Sin
     * este id, esa recompra dejaria al ganadero con el historial de incidencias
     * vacio y el anterior inaccesible.
     */
    async _idDeInstalacion() {
      if (!window.db || typeof window.db.get !== 'function') return '';
      try {
        var fila = await window.db.get('meta', 'instalacion_soporte');
        if (fila && fila.valor) return fila.valor;

        var id =
          (window.crypto && window.crypto.randomUUID)
            ? window.crypto.randomUUID()
            : 'inst-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

        await window.db.put('meta', {
          key: 'instalacion_soporte',
          valor: id,
          creadoEn: new Date().toISOString(),
        });
        return id;
      } catch (e) {
        // Sin id se sigue trabajando: es una red de seguridad, no un requisito.
        console.warn('[SupportAPI] no se pudo leer el id de instalacion:', e);
        return '';
      }
    },

    /**
     * Valida la compra contra el backend y abre sesion. Se llama al entrar en
     * Soporte y tras comprar la licencia.
     */
    async iniciarSesion(purchaseToken, plataforma, email, actualizarEmail) {
      if (oauthNativo) throw errorQa('QA_ACCESS_REQUEST_NOT_ALLOWED', 'Soporte QA no utiliza compras ni provisión web.');
      var instalacion = await this._idDeInstalacion();
      var datos = await this._peticion('/auth/verify-purchase', {
        method: 'POST',
        // Esta es la llamada que revalida: no puede reintentarse a si misma.
        _reintento: true,
        body: {
          purchase_token: purchaseToken,
          plataforma: plataforma || 'android',
          email: email || '',
          // Solo cuando el usuario ha editado el campo a proposito. En los
          // arranques normales el correo va vacio y sin esta marca borraria el
          // que tuviera guardado.
          actualizar_email: actualizarEmail === true,
          instalacion: instalacion,
        },
      });
      if (datos && email !== undefined && actualizarEmail === true) {
        datos.email = email || '';
      }
      this._guardarSesion(datos);
      if (typeof window !== 'undefined' && window.AuditService && typeof window.AuditService.record === 'function') {
        window.AuditService.record({
          fincaId: 'global',
          actor_type: 'user',
          actor_id: (datos && datos.email) || email || 'soporte_usuario',
          action: 'LOGIN',
          tipo_entidad: 'sesion',
          entidad_id: 'soporte',
          motivo_tarea: 'login_soporte',
          descripcion: 'Sesion de soporte iniciada correctamente'
        }).catch(function () {});
      }
      return datos;
    },

    /** Correo de contacto tal y como quedo en la ultima sesion. */
    correoGuardado: function () {
      return (this._sesion && this._sesion.email) || '';
    },

    /**
     * Estado de la licencia y correo segun el servidor, no segun el cliente.
     *
     * Refresca la copia guardada en la sesion: la revalidacion de la compra
     * puede reemplazarla por una respuesta que no incluye el correo, mientras
     * `/auth/me` devuelve ambos datos desde el registro del usuario en KV.
     */
    async estadoLicencia() {
      if (oauthNativo) {
        await this.refrescarEstadoQa();
        await confirmarAccessQa();
        if (this.tieneSesion() && this.accesoQaActivo()) {
          await this._peticion('/auth/me');
          await this.refrescarEstadoQa();
          if (licenciaDenegadaQa) {
            licenciaDenegadaQa = false;
            avisarEstadoQa();
          }
        }
        return { licencia: this.licenciaGuardada() };
      }
      var datos = await this._peticion('/auth/me');
      if (datos && this._sesion) {
        var actualizada = false;
        if (datos.licencia) {
          this._sesion.licencia = datos.licencia;
          actualizada = true;
        }
        if (Object.prototype.hasOwnProperty.call(datos, 'email')) {
          this._sesion.email = datos.email || '';
          actualizada = true;
        }
        if (actualizada) this._guardarSesion(this._sesion);
      }
      return datos;
    },

    /** Lo ultimo que se sabe de la licencia, sin llamar al servidor. */
    licenciaGuardada: function () {
      if (oauthNativo) return estadoQa.licencia
        ? { ...estadoQa.licencia, activa: estadoQa.licencia.activa && !licenciaDenegadaQa } : null;
      return (this._sesion && this._sesion.licencia) || null;
    },

    /**
     * Paso 1: manda el texto libre y recibe el borrador estructurado. Todavia
     * no se ha creado nada; el usuario tiene que revisarlo.
     */
    async pedirBorrador(descripcion, contexto) {
      return this._peticion('/tickets', {
        method: 'POST',
        body: { descripcion: descripcion, contexto: contexto || {} },
      });
    },

    /**
     * Paso 2: el usuario ha revisado (y quiza editado) el borrador. Al
     * confirmar se registra la incidencia.
     */
    async confirmarIncidencia(borrador, contexto) {
      return this._peticion('/tickets/confirm', {
        method: 'POST',
        body: {
          ticket_id: borrador.ticket_id,
          titulo: borrador.titulo,
          descripcion: borrador.descripcion,
          severidad: borrador.severidad,
          pasos_reproduccion: borrador.pasos_reproduccion,
          contexto: contexto || {},
        },
      });
    },

    async listarIncidencias() {
      var datos = await this._peticion('/tickets');
      return ((datos && datos.tickets) || []).map(function (t) {
        var r = reciente(t.ticket_id);
        var vista = r && r.fila;
        if (!vista) return t;
        var fila = Object.assign({}, t);
        if (esAnterior(t.updated_at, vista.updated_at)) {
          fila.estado = vista.estado;
          fila.updated_at = vista.updated_at;
          fila.cerrada_at = vista.cerrada_at;
        }
        // Contador y fecha pueden llegar atrasados cada uno por su lado.
        fila.respuestas = Math.max(t.respuestas || 0, vista.respuestas);
        if (vista.ultima_respuesta_at && !(Date.parse(t.ultima_respuesta_at) > Date.parse(vista.ultima_respuesta_at))) {
          fila.ultima_respuesta_at = vista.ultima_respuesta_at;
        }
        return fila;
      });
    },

    async detalleIncidencia(ticketId) {
      var d = conciliarDetalle(await this._peticion('/tickets/' + encodeURIComponent(ticketId)));
      if (d && d.ticket_id && d.updated_at) {
        // Mismo criterio que el servidor: los mensajes propios no son respuestas.
        var ajenas = (d.respuestas || []).filter(function (r) { return r.autor !== 'usuario'; });
        anotarReciente(d.ticket_id, { detalle: Object.assign({}, d, { respuestas: d.respuestas || [] }), fila: {
          estado: d.estado,
          updated_at: d.updated_at,
          cerrada_at: d.cerrada_at || null,
          respuestas: ajenas.length,
          ultima_respuesta_at: ajenas.length ? ajenas[ajenas.length - 1].fecha : null,
        } });
      }
      return d;
    },

    /**
     * Escribe un mensaje en una incidencia ya abierta. Devuelve la respuesta
     * tal y como queda guardada, para pintarla sin recargar el hilo entero.
     */
    async responderIncidencia(ticketId, texto) {
      var datos = await this._peticion(
        '/tickets/' + encodeURIComponent(ticketId) + '/responder',
        { method: 'POST', body: { texto: texto } },
      );
      var respuesta = (datos && datos.respuesta) || null;
      if (respuesta) {
        var previo = reciente(ticketId);
        anotarReciente(ticketId, {
          propias: ((previo && previo.propias) || []).concat([respuesta]),
          estado: datos.estado || null,
          estadoDesde: respuesta.fecha,
          confirmada: null,
        });
      }
      return respuesta;
    },

    /**
     * Confirma que la solucion propuesta funciona.
     *
     * «Resuelta» la decide el equipo, que no puede saber si al usuario le ha
     * servido; hasta esta confirmacion es una propuesta. El «no» no se manda
     * por aqui: es un mensaje normal, y el servidor reabre la incidencia al
     * recibirlo.
     */
    async confirmarResolucion(ticketId) {
      var datos = await this._peticion(
        '/tickets/' + encodeURIComponent(ticketId) + '/confirmar',
        { method: 'POST', body: {} },
      );
      var confirmada = (datos && datos.confirmada_at) || null;
      if (confirmada) anotarReciente(ticketId, { confirmada: confirmada });
      return confirmada;
    },

    // --- Respuestas leidas ---------------------------------------------------
    //
    // Viven aqui y no en la vista porque hay dos consumidores: la lista de
    // incidencias, que marca las filas, y el aviso de arranque, que cuenta las
    // pendientes. Con una copia en cada sitio, abrir una respuesta la marcaba
    // leida en un sitio y seguia avisando desde el otro.

    _leidas: function () {
      try {
        return JSON.parse(localStorage.getItem(CLAVE_LEIDAS) || '{}') || {};
      } catch (e) {
        return {};
      }
    },

    marcarLeida: function (ticketId, fechaUltima) {
      if (!fechaUltima) return;
      try {
        var mapa = this._leidas();
        mapa[ticketId] = fechaUltima;
        localStorage.setItem(CLAVE_LEIDAS, JSON.stringify(mapa));
      } catch (e) {}
    },

    /** true si la incidencia tiene una respuesta posterior a la ultima vista. */
    tieneRespuestaNueva: function (incidencia) {
      if (!incidencia || !incidencia.ultima_respuesta_at) return false;
      var vista = this._leidas()[incidencia.ticket_id];
      if (!vista) return true;
      return Date.parse(incidencia.ultima_respuesta_at) > Date.parse(vista);
    },

    // --- Estados vistos ------------------------------------------------------
    //
    // A diferencia de las respuestas, aqui importa saber CUAL era el estado
    // anterior, porque el aviso dice «tu incidencia paso de A a B». Guardar solo
    // una marca de tiempo no alcanza.

    _estadosVistos: function () {
      try {
        return JSON.parse(localStorage.getItem(CLAVE_ESTADOS) || '{}') || {};
      } catch (e) {
        return {};
      }
    },

    _estadosAvisados: function () {
      try {
        return JSON.parse(localStorage.getItem(CLAVE_ESTADOS_AVISADOS) || '{}') || {};
      } catch (e) {
        return {};
      }
    },

    estadoAvisado: function (ticketId) {
      var marca = this._estadosAvisados()[ticketId];
      return (marca && marca.estado) || marca || null;
    },

    limpiarEstadoAvisado: function (ticketId) {
      if (!ticketId) return;
      try {
        var mapa = this._estadosAvisados();
        delete mapa[ticketId];
        localStorage.setItem(CLAVE_ESTADOS_AVISADOS, JSON.stringify(mapa));
      } catch (e) {}
    },

    /** `desde` fecha la observación, para distinguir un regreso real de una lectura atrasada. */
    marcarEstadoAvisado: function (ticketId, estado, desde) {
      if (!ticketId || !estado) return;
      try {
        var mapa = this._estadosAvisados();
        mapa[ticketId] = desde ? { estado: estado, desde: desde } : estado;
        localStorage.setItem(CLAVE_ESTADOS_AVISADOS, JSON.stringify(mapa));
      } catch (e) {}
    },

    /** Registra el estado que el usuario acaba de ver. */
    marcarEstadoVisto: function (ticketId, estado) {
      if (!ticketId || !estado) return;
      try {
        var mapa = this._estadosVistos();
        mapa[ticketId] = estado;
        localStorage.setItem(CLAVE_ESTADOS, JSON.stringify(mapa));
      } catch (e) {}
      // Consumir la observación también libera la deduplicación del aviso: si el
      // ticket vuelve a este estado tras otro silencioso, es un ciclo nuevo.
      this.limpiarEstadoAvisado(ticketId);
    },

    /**
     * Registra estados observados por primera vez sin avisar y dispara el
     * toast una sola vez por transición notificable hasta que el usuario abra
     * el detalle. Compartido entre SoportePanel y MisIncidenciasView.
     */
    avisarCambiosDeEstado: function (lista) {
      var avisables = this.ESTADOS_NOTIFICABLES;
      var self = this;
      (lista || []).forEach(function (i) {
        if (!i || !i.ticket_id || !i.estado) return;
        var visto = self.estadoVisto(i.ticket_id);
        if (!visto) {
          self.marcarEstadoVisto(i.ticket_id, i.estado);
          return;
        }
        // Una fila anterior al último aviso es una lectura atrasada: no toca ninguna
        // marca, o la siguiente lectura al día repetiría el mismo aviso.
        var previa = self._estadosAvisados()[i.ticket_id];
        if (previa && previa.desde && i.updated_at && esAnterior(i.updated_at, previa.desde)) return;
        if (visto === i.estado) {
          // Ha vuelto al estado que el usuario ya conocía: el próximo cambio es un
          // ciclo nuevo y debe avisarse, salvo que esta fila sea anterior al aviso.
          var marca = self._estadosAvisados()[i.ticket_id];
          if (marca && !(marca.desde && i.updated_at && !esAnterior(marca.desde, i.updated_at))) {
            self.limpiarEstadoAvisado(i.ticket_id);
          }
          return;
        }
        var texto = avisables[i.estado];
        if (!texto) {
          // Las transiciones silenciosas no deben convertirse en avisos atrasados.
          self.marcarEstadoVisto(i.ticket_id, i.estado);
          return;
        }
        if (self.estadoAvisado(i.ticket_id) !== i.estado) {
          self.marcarEstadoAvisado(i.ticket_id, i.estado, i.updated_at);
          if (window.App && window.App.toast) window.App.toast(texto, 'info');
        }
      });
    },

    /**
     * true si el estado cambio desde la ultima vez que el usuario lo vio.
     * Una incidencia que nunca se ha visto NO se considera cambiada: si no,
     * saltarian todos los avisos la primera vez que se abre la app.
     */
    tieneEstadoNuevo: function (incidencia) {
      if (!incidencia || !incidencia.estado) return false;
      var visto = this._estadosVistos()[incidencia.ticket_id];
      if (!visto) return false;
      return visto !== incidencia.estado;
    },

    /** Estado registrado como visto para esa incidencia, o null si nunca se vio. */
    estadoVisto: function (ticketId) {
      return this._estadosVistos()[ticketId] || null;
    },

    /** Estados que merece la pena avisar al usuario cuando cambian. */
    ESTADOS_NOTIFICABLES: {
      revision: 'El equipo se está mirando tu incidencia',
      curso: 'Tu incidencia se está trabajando',
      resuelta: 'Tu incidencia se ha resuelto',
    },

    /** Contexto tecnico que acompana al reporte. */
    contextoActual: function () {
      var cap = window.Capacitor;
      return {
        version_app: (window.APP_INFO && window.APP_INFO.version) || '',
        dispositivo: (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '',
        version_so: navigator.userAgent.slice(0, 120),
        plataforma: cap && cap.isNativePlatform && cap.isNativePlatform() ? 'android' : 'web',
      };
    },
  };

  /** Estados internos -> texto para el usuario. */
  SupportAPI.ESTADOS = {
    enviada: 'Enviada',
    analizada: 'Analizada',
    revision: 'En revisión',
    curso: 'En curso',
    resuelta: 'Resuelta',
  };

  SupportAPI.textoEstado = function (estado) {
    return SupportAPI.ESTADOS[estado] || 'Enviada';
  };

  /** Que significa cada estado, en la pantalla de incidencias. */
  SupportAPI.EXPLICACION_ESTADOS = {
    enviada: 'Registrada. Nadie la ha mirado todavía.',
    // 'analizada' la pone el asistente automático al responder, no una persona:
    // por eso no dice «el equipo la está mirando», que sería falso. Ese texto se
    // reserva para 'revision', que solo llega cuando comenta alguien de verdad.
    analizada: 'El asistente la ha analizado y te ha respondido. El equipo la revisará después.',
    revision: 'El equipo la está mirando y puede que te pregunte algo.',
    curso: 'Confirmada como fallo. Se está trabajando en ella.',
    // 'resuelta' la marca el equipo, no el usuario: mientras no la confirme es
    // una propuesta, y el texto no debe darla por cerrada a su espalda.
    resuelta: 'Se propone como resuelta. Se cierra cuando confirmas que ya te funciona.',
  };

  /**
   * La frase de una incidencia concreta. «Resuelta» la puede proponer el
   * asistente o el equipo, y decir que es el equipo cuando nadie la ha mirado
   * seria falso: lo decide quien escribio la ultima respuesta que no es del usuario.
   */
  SupportAPI.explicacionEstado = function (detalle) {
    if (!detalle) return '';
    if (detalle.estado !== 'resuelta') return SupportAPI.EXPLICACION_ESTADOS[detalle.estado];
    if (detalle.confirmada_at) return 'Confirmaste que ya te funciona.';
    var ajenas = (detalle.respuestas || []).filter(function (r) { return r.autor !== 'usuario'; });
    var ultima = ajenas[ajenas.length - 1];
    return (ultima && ultima.autor === 'ia'
      ? 'El asistente propone darla por resuelta.'
      : 'El equipo la da por resuelta.') +
      ' Si ya te funciona, confírmalo; si no, cuéntanoslo y la volvemos a mirar.';
  };

  /**
   * Frase de la licencia para Ajustes.
   *
   * Tres casos distintos que la misma fecha no distingue: renovacion prevista,
   * suscripcion cancelada que aun funciona, y compra unica sin caducidad. Sin
   * el dato de renovacion (licencias verificadas antes de que existiera el
   * campo) se dice solo hasta cuando vale, sin prometer nada.
   */
  SupportAPI.textoLicencia = function (lic) {
    if (!lic || !lic.activa) {
      return { activa: false, titulo: 'Sin licencia de soporte', detalle: 'Actívala para poder abrir incidencias.' };
    }

    if (!lic.expira) {
      return { activa: true, titulo: 'Licencia activa', detalle: 'Compra única, sin caducidad.' };
    }

    var fecha = SupportAPI.fechaLarga(lic.expira);
    var quedan = Math.ceil((Date.parse(lic.expira) - Date.now()) / 86400000);

    // Una licencia vencida llega aqui con `activa: true` porque el servidor no
    // revalida en cada respuesta: sin esta comprobacion el usuario veia
    // «Licencia activa» con una fecha ya pasada, mientras licenciaActiva() si
    // la daba por caducada y le negaba el envio.
    if (quedan < 0) {
      return {
        activa: false,
        titulo: 'Licencia caducada',
        detalle: 'Venció el ' + fecha + '. Reactívala para seguir abriendo incidencias.',
      };
    }

    var aviso = quedan <= 7;

    if (lic.renovacion_automatica === true) {
      return { activa: true, titulo: 'Licencia activa', detalle: 'Se renueva el ' + fecha + '.' };
    }
    if (lic.renovacion_automatica === false) {
      return {
        activa: true,
        aviso: true,
        titulo: 'Licencia activa (renovación cancelada)',
        detalle: 'Funcionará hasta el ' + fecha + '. Después no podrás abrir incidencias nuevas.',
      };
    }
    return { activa: true, aviso: aviso, titulo: 'Licencia activa', detalle: 'Válida hasta el ' + fecha + '.' };
  };

  SupportAPI.fechaLarga = function (iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
    } catch (e) {
      return '';
    }
  };

  window.SupportAPI = SupportAPI;
})();
