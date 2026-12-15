/**
 * Livestock Manager - SoporteView v1.0.0
 *
 * Formulario de nueva incidencia en dos pasos:
 *   1. El usuario describe el problema con sus palabras.
 *   2. La IA lo estructura y el usuario REVISA Y CONFIRMA su propio reporte.
 *
 * Ese segundo paso no es un tramite: nada se registra hasta que la persona que
 * reporta da el visto bueno. El mantenedor no aprueba nada.
 *
 * El soporte requiere licencia activa e internet. La app sigue siendo gratuita
 * y offline-first; esto es un modulo aparte.
 */

const SoporteView = {
  _paso: 'formulario', // formulario | borrador | enviado
  _borrador: null,
  _enviando: false,

  async render() {
    const main = document.getElementById('app-content');

    if (!window.SupportAPI) {
      main.innerHTML = this._aviso('El módulo de soporte no está disponible.');
      return;
    }

    if (SupportAPI.esOAuthNativo()) {
      const ruta = location.hash;
      await SupportAPI.refrescarEstadoQa().catch(() => {});
      if (location.hash !== ruta) return;
    }
    this._pintar(main);
  },

  _pintar(main) {
    if (SupportAPI.esOAuthNativo() && !SupportAPI.accesoQaActivo()) {
      main.innerHTML = this._pantallaLicencia();
      return;
    }
    // Sin licencia no se entra al formulario: el reporte cuesta dinero (IA).
    if (!window.SupportAPI.tieneSesion() || !window.SupportAPI.licenciaActiva()) {
      main.innerHTML = this._pantallaLicencia();
      return;
    }

    if (this._paso === 'borrador' && this._borrador) {
      main.innerHTML = this._pantallaBorrador();
      return;
    }
    if (this._paso === 'enviado') {
      main.innerHTML = this._pantallaEnviado();
      return;
    }
    main.innerHTML = this._pantallaFormulario();
  },

  // --- Pantallas ------------------------------------------------------------

  avisoQa() {
    const acceso = SupportAPI.estadoAccessQa();
    const titulo = {
      ausente: 'Sesión no iniciada', caducada: 'Se requiere iniciar sesión de nuevo',
      sin_confirmar: 'Pendiente de confirmar con el servidor', activa: 'Sesión activa',
    }[acceso];
    const detalle = acceso === 'sin_confirmar' ? 'Hay una sesión en este dispositivo, pero el servidor de pruebas aún no la ha confirmado.'
      : acceso !== 'activa' ? 'Inicia sesión en el navegador para acceder al entorno de pruebas.'
      : !SupportAPI.tieneSesion() ? 'No hay una sesión sintética de Soporte QA.'
      : !SupportAPI.licenciaActiva() ? 'La licencia QA no está activa.' : 'Licencia QA activa.';
    const ocupado = this._accionQa ? ' aria-disabled="true"' : '';
    return `
      <div data-soporte-aviso-qa>
        <p class="font-bold">Access QA — ${titulo}</p>
        <p class="text-gray mt-10">${detalle}</p>
        <p data-qa-mensaje class="text-sm mt-10">${this._escapar(this._mensajeVigenteQa())}</p>
        <div class="flex flex-wrap gap-10 mt-10">
          ${acceso !== 'activa' ? `<button type="button" class="btn btn-primary btn--inline" data-qa-accion="iniciar"${ocupado} onclick="SoporteView.accionQa(true)">Iniciar Access QA</button>` : ''}
          <button type="button" class="btn btn-secondary btn--inline" data-qa-accion="actualizar"${ocupado} onclick="SoporteView.accionQa(false)">Actualizar estado QA</button>
        </div>
      </div>`;
  },

  _accionQa: false,
  _mensajeQa: '',
  _inicioQaVisto: '',

  /** El resultado del inicio sustituye a cualquier mensaje anterior en cuanto cambia. */
  _mensajeVigenteQa() {
    const inicio = SupportAPI.mensajeInicioQa();
    if (inicio !== this._inicioQaVisto) {
      this._inicioQaVisto = inicio;
      this._mensajeQa = inicio;
    }
    return this._mensajeQa;
  },

  /**
   * Publica el mensaje en los avisos visibles y en una única región viva que
   * nunca se repinta: si viviera dentro del aviso, el lector de pantalla
   * perdería el anuncio cada vez que cambia el estado.
   */
  publicarMensajeQa() {
    const texto = this._mensajeVigenteQa();
    document.querySelectorAll('[data-qa-mensaje]').forEach((p) => {
      if (p.textContent !== texto) p.textContent = texto;
    });
    let vivo = document.getElementById('soporte-qa-vivo');
    if (!vivo) {
      vivo = document.createElement('div');
      vivo.id = 'soporte-qa-vivo';
      vivo.setAttribute('role', 'status');
      vivo.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      document.body.appendChild(vivo);
    }
    if (vivo.textContent !== texto) vivo.textContent = texto;
  },

  /** Repinta y, si el foco estaba en el aviso QA, lo devuelve a un punto útil. */
  conservarFocoQa(contenedor, pintar) {
    const activo = document.activeElement;
    const accion = contenedor.contains(activo) && activo.closest('[data-soporte-aviso-qa]')
      ? activo.dataset.qaAccion : null;
    const restaurar = () => {
      const actual = document.activeElement;
      if (!accion || !contenedor.isConnected || (actual && actual !== document.body)) return;
      const destino = contenedor.querySelector(`[data-qa-accion="${accion}"]`) ||
        contenedor.querySelector('[data-qa-accion]') || contenedor.querySelector('h1, h2, h3');
      if (!destino) return;
      if (/^H\d$/.test(destino.tagName)) destino.tabIndex = -1;
      destino.focus({ preventScroll: true });
    };
    const resultado = pintar();
    if (resultado && typeof resultado.then === 'function') return resultado.finally(restaurar);
    restaurar();
    return resultado;
  },

  async accionQa(iniciar) {
    if (!SupportAPI.esOAuthNativo() || this._accionQa) return;
    // aria-disabled y no disabled: un botón deshabilitado pierde el foco.
    const ocupar = (si) => {
      this._accionQa = si;
      document.querySelectorAll('[data-qa-accion]').forEach((b) => {
        if (si) b.setAttribute('aria-disabled', 'true');
        else b.removeAttribute('aria-disabled');
      });
    };
    ocupar(true);
    try {
      if (iniciar) await SupportAPI.iniciarAccessQa();
      else await SupportAPI.estadoLicencia();
      this._mensajeVigenteQa();
      this._mensajeQa = iniciar ? SupportAPI.mensajeInicioQa() : 'Estado QA actualizado.';
    } catch (e) {
      this._mensajeVigenteQa();
      this._mensajeQa = e.message;
    } finally {
      ocupar(false);
      this.publicarMensajeQa();
    }
  },

  _pantallaLicencia() {
    if (SupportAPI.esOAuthNativo()) {
      return `<div class="card p-20 mt-10"><h2 class="section-title">Soporte técnico</h2>${this.avisoQa()}</div>`;
    }
    return `
      <div class="card p-20 mt-10">
        <h2 class="section-title">Soporte técnico</h2>
        <p class="text-gray mt-10">
          El soporte con asistencia por IA es un servicio aparte de la aplicación.
          Con una licencia activa puedes reportar incidencias desde aquí y seguir
          su estado sin salir de la app.
        </p>
        <p class="text-gray mt-10">
          La aplicación seguirá siendo gratuita: solo el soporte requiere licencia.
        </p>
        <div class="erp-action-group mt-20">
          <div class="erp-action-group-body">
            <button class="btn btn-primary btn--inline" onclick="SoporteView._comprarLicencia()">
              Activar soporte
            </button>
            <button class="btn btn-secondary btn--inline" onclick="SoporteView._restaurarLicencia()">
              Ya la tengo
            </button>
          </div>
        </div>
      </div>`;
  },

  _pantallaFormulario() {
    return `
      <div class="card p-20 mt-10">
        <h2 class="section-title">Contar una incidencia</h2>
        <p class="text-gray mt-10">
          Explica qué ha pasado con tus palabras. No hace falta que uses términos
          técnicos: se ordenará automáticamente y podrás revisarlo antes de enviarlo.
        </p>
        <div class="form-group mt-20">
          <label class="form-label" for="soporte-descripcion">¿Qué ha ocurrido?</label>
          <textarea id="soporte-descripcion" class="form-input" rows="7"
            placeholder="Por ejemplo: al guardar un pesaje de un lote, la app se queda cargando y el peso no aparece luego en la ficha del animal."></textarea>
        </div>
        <div class="erp-action-group mt-10">
          <div class="erp-action-group-body">
            <button class="btn btn-primary btn--inline" id="soporte-btn-continuar"
              onclick="SoporteView._pedirBorrador()">Continuar</button>
            <button class="btn btn-secondary btn--inline" onclick="location.hash='#/mis-incidencias'">
              Mis incidencias
            </button>
          </div>
        </div>
      </div>`;
  },

  _pantallaBorrador() {
    const b = this._borrador;
    const sev = b.severidad === 'alta' || b.severidad === 'baja' ? b.severidad : 'media';
    const pasos = (b.pasos_reproduccion || [])
      .map(
        (p, i) => `
        <div class="form-group">
          <label class="form-label" for="borrador-paso-${i}">Paso ${i + 1}</label>
          <input id="borrador-paso-${i}" class="form-input" data-paso="${i}" value="${this._escapar(p)}">
        </div>`,
      )
      .join('');
    const causa = b.posible_causa
      ? `
        <div class="card p-15 mt-10" style="background:rgba(255,255,255,0.04)">
          <div class="text-sm font-bold mb-5">Hipótesis sugerida por IA</div>
          <p class="text-sm" style="white-space:pre-wrap;word-break:break-word;margin:0">${this._escapar(b.posible_causa)}</p>
          <p class="text-gray text-sm mt-5" style="margin-bottom:0">Orientación automática; no es un diagnóstico confirmado.</p>
        </div>`
      : '';

    return `
      <div class="card p-20 mt-10" oninput="SoporteView._recogerBorrador(false)">
        <h2 class="section-title">Revisa tu incidencia</h2>
        <p class="text-gray mt-10">
          Esto es lo que se va a registrar. <strong>Corrige lo que no encaje</strong>
          antes de enviarlo: nada se envía hasta que lo confirmes.
        </p>

        <div class="form-group mt-20">
          <label class="form-label" for="borrador-titulo">Título</label>
          <input id="borrador-titulo" class="form-input" value="${this._escapar(b.titulo)}">
        </div>

        <div class="form-group">
          <label class="form-label" for="borrador-severidad">Severidad</label>
          <select id="borrador-severidad" class="form-input">
            <option value="alta"${sev === 'alta' ? ' selected' : ''}>Alta</option>
            <option value="media"${sev === 'media' ? ' selected' : ''}>Media</option>
            <option value="baja"${sev === 'baja' ? ' selected' : ''}>Baja</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="borrador-descripcion">Descripción</label>
          <textarea id="borrador-descripcion" class="form-input" rows="5">${this._escapar(b.descripcion)}</textarea>
        </div>

        <div class="mt-10">
          ${pasos}
          <button class="btn btn-secondary btn--inline" id="soporte-btn-anadir-paso" type="button"
            onclick="SoporteView._anadirPaso()">Añadir paso</button>
        </div>

        ${causa}

        <p class="text-gray text-sm mt-10">
          Se enviará también la versión de la app y el modelo del dispositivo,
          para poder reproducir el problema.
        </p>

        <div class="erp-action-group mt-20">
          <div class="erp-action-group-body">
            <button class="btn btn-primary btn--inline" id="soporte-btn-enviar" type="button"
              onclick="SoporteView._confirmar()">Enviar incidencia</button>
            <button class="btn btn-secondary btn--inline" type="button" onclick="SoporteView._volverAlFormulario()">Volver</button>
          </div>
        </div>
      </div>`;
  },

  _pantallaEnviado() {
    return `
      <div class="card p-20 mt-10 text-center">
        <h2 class="section-title">Incidencia enviada</h2>
        <p class="text-gray mt-10">
          Ya está registrada. Puedes seguir su estado en «Mis incidencias».
        </p>
        <div class="erp-action-group mt-20">
          <div class="erp-action-group-body">
            <button class="btn btn-primary btn--inline" onclick="location.hash='#/mis-incidencias'">
              Ver mis incidencias
            </button>
            <button class="btn btn-secondary btn--inline" onclick="SoporteView._volverAlFormulario()">
              Contar otra
            </button>
          </div>
        </div>
      </div>`;
  },

  _aviso(texto) {
    return `<div class="card p-20 mt-10"><p class="text-gray">${texto}</p></div>`;
  },

  // --- Acciones -------------------------------------------------------------

  async _pedirBorrador() {
    const campo = document.getElementById('soporte-descripcion');
    const texto = (campo && campo.value ? campo.value : '').trim();

    if (texto.length < 10) {
      App.toastError('Cuenta un poco más para poder ayudarte');
      return;
    }
    if (this._enviando) return;
    this._enviando = true;
    this._deshabilitar('soporte-btn-continuar', 'Preparando…');

    try {
      const datos = await window.SupportAPI.pedirBorrador(
        texto,
        window.SupportAPI.contextoActual(),
      );
      this._borrador = datos.borrador;
      this._paso = 'borrador';
      await this.render();
    } catch (e) {
      this._manejarError(e);
      this._deshabilitar('soporte-btn-continuar', 'Continuar', false);
    } finally {
      this._enviando = false;
    }
  },

  _recogerBorrador(filtrarVacios) {
    if (!this._borrador) return;
    const titulo = document.getElementById('borrador-titulo');
    const severidad = document.getElementById('borrador-severidad');
    const descripcion = document.getElementById('borrador-descripcion');
    if (titulo) this._borrador.titulo = titulo.value;
    if (severidad) this._borrador.severidad = severidad.value;
    if (descripcion) this._borrador.descripcion = descripcion.value;

    const pasos = Array.from(document.querySelectorAll('#app-content [data-paso]'))
      .map((i) => (filtrarVacios ? i.value.trim() : i.value));
    this._borrador.pasos_reproduccion = filtrarVacios
      ? pasos.filter((p) => p.length)
      : pasos;
  },

  async _anadirPaso() {
    if (!this._borrador) return;
    this._recogerBorrador(false);
    this._borrador.pasos_reproduccion = (this._borrador.pasos_reproduccion || []).concat(['']);
    await this.render();
    const entradas = document.querySelectorAll('#app-content [data-paso]');
    if (entradas.length) entradas[entradas.length - 1].focus();
  },

  async _confirmar() {
    if (this._enviando || !this._borrador) return;

    // Se recogen las ediciones del usuario: manda lo que el ha revisado.
    this._recogerBorrador(true);

    this._enviando = true;
    this._deshabilitar('soporte-btn-enviar', 'Enviando…');

    try {
      const envio = {
        ticket_id: this._borrador.ticket_id,
        titulo: this._borrador.titulo,
        descripcion: this._borrador.descripcion,
        severidad: this._borrador.severidad || 'media',
        pasos_reproduccion: this._borrador.pasos_reproduccion,
      };
      await window.SupportAPI.confirmarIncidencia(
        envio,
        window.SupportAPI.contextoActual(),
      );
      this._paso = 'enviado';
      this._borrador = null;
      await this.render();
    } catch (e) {
      this._manejarError(e);
      this._deshabilitar('soporte-btn-enviar', 'Enviar incidencia', false);
    } finally {
      this._enviando = false;
    }
  },

  _volverAlFormulario() {
    this._paso = 'formulario';
    this._borrador = null;
    this.render();
  },

  /** Compra de la licencia de soporte. Android via Play; PWA pendiente. */
  async _comprarLicencia() {
    if (window.SupportAPI?.esOAuthNativo()) return;
    if (!window.PurchaseManager || !window.PurchaseManager.comprarSoporte) {
      App.toastError('La compra de soporte no está disponible en esta versión');
      return;
    }
    await window.PurchaseManager.comprarSoporte();
  },

  /** Revalida una compra existente (cambio de móvil, reinstalación). */
  async _restaurarLicencia() {
    if (window.SupportAPI?.esOAuthNativo()) return;
    if (!window.PurchaseManager || !window.PurchaseManager.restaurarSoporte) {
      App.toastError('No se puede restaurar la licencia en esta versión');
      return;
    }
    await window.PurchaseManager.restaurarSoporte();
    await this.render();
  },

  // --- Auxiliares -----------------------------------------------------------

  _manejarError(e) {
    if (e && e.codigo === 'LIMITE_DIARIO') {
      App.toastError('Has alcanzado el límite de incidencias por hoy');
      return;
    }
    if (e && (e.codigo === 'LICENCIA_INACTIVA' || e.codigo === 'LICENCIA_CADUCADA')) {
      this._paso = 'formulario';
      this.render();
      App.toastError('Tu licencia de soporte no está activa');
      return;
    }
    App.toastError((e && e.message) || 'No se pudo completar la operación');
  },

  _deshabilitar(id, texto, deshabilitar = true) {
    const b = document.getElementById(id);
    if (!b) return;
    b.disabled = deshabilitar;
    b.textContent = texto;
  },

  _escapar(texto) {
    return String(texto == null ? '' : texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },
};

window.SoporteView = SoporteView;

window.addEventListener('soporte-qa-estado', () => {
  // Al final de la tarea: los demás avisos ya se habrán repintado.
  queueMicrotask(() => SoporteView.publicarMensajeQa());
  if (location.hash !== '#/soporte') return;
  const main = document.getElementById('app-content');
  if (!main) return;
  const bloqueada = !SupportAPI.accesoQaActivo() || !SupportAPI.tieneSesion() || !SupportAPI.licenciaActiva();
  // No repintar un formulario operativo al actualizar metadatos en segundo plano.
  if (bloqueada || main.querySelector('[data-soporte-aviso-qa]')) {
    SoporteView.conservarFocoQa(main, () => SoporteView._pintar(main));
  }
});
