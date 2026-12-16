/**
 * Livestock Manager - AnimalesView v1.0.0
 * Vista de Animales extraída de App.js para modularización.
 * Copia espejo de js/views/animales-view.js
 */

const AnimalesView = {
  _filtroActivo: { especie: '', sexo: '', estado: '' },
  _lastAuditWarning: null,

  _renderAuditWarningBanner() {
    if (!this._lastAuditWarning) return '';
    const safeMsg = String(this._lastAuditWarning)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    return `
      <div id="animales-audit-warning-banner" role="alert" class="p-10 mb-14 rounded bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 flex items-center justify-between gap-8">
        <span><strong>Aviso de auditoría:</strong> ${safeMsg}</span>
        <button type="button" class="text-[0.65rem] text-amber-300 underline font-bold" onclick="AnimalesView._dismissAuditWarning()">Cerrar</button>
      </div>
    `;
  },

  _dismissAuditWarning() {
    this._lastAuditWarning = null;
    const el = typeof document !== 'undefined' ? document.getElementById('animales-audit-warning-banner') : null;
    if (el) el.remove();
  },

  async render() {
    // Color de pantalla: lo fija GanaderiaView (color fijo de GeGan), esta vista siempre va embebida en su carrusel.
    const main = document.getElementById("ganaderia-tab-content") || document.getElementById("app-content");
    const animales = await Animales.list();
    const rebanos = await Rebanos.list();
    if (rebanos.length === 0)
      return (main.innerHTML = `${this._renderAuditWarningBanner()}<div class="card text-center p-40" style="border:1px solid var(--text-s); background:rgba(255,255,255,0.01);"><p class="empty-state-text">Crea un rebaño primero.</p></div>`);

    const rebanoMap = {};
    rebanos.forEach(r => { rebanoMap[r.id] = r; });
    const sanitariosAll = await window.db.getAll('sanitarios_ganado').catch(() => []);

    const activos = animales.filter(a => a.estado === 'activo').length;
    const especies = [...new Set(animales.map(a => a.especie).filter(Boolean))];

    let html = this._renderAuditWarningBanner();

    if (animales.length === 0) {
      html += `<div class="card text-center p-40" style="border:1px solid var(--c-orange); background:rgba(255,255,255,0.01); margin-top:20px;">
        <div class="empty-state-icon" style="color:var(--c-orange); font-size:2rem; margin-bottom:12px;">${Icons.animales()}</div>
        <p class="empty-state-text">Aún no hay animales registrados.</p>
        <div class="text-center mt-20">
            <button class="widget-link-btn widget-link-btn--neon neon-success" onclick="location.hash='/animal'" data-guide="btn-vacio-animales">${Icons.agregar()}<span class="widget-link-label">Nuevo primer animal</span></button>
        </div>
      </div>`;
      main.innerHTML = html;
      return;
    }

    const filtrados = this._aplicarFiltros(animales, rebanoMap);
    const vendidos = animales.filter(a => a.estado === 'vendido').length;
    const flagsModo = window.ModoContextoHelper.getFlags() || { leche: true, carne: false };
    const ocultosPorModo = animales.filter(a => {
      const rebano = rebanoMap[a.rebanoId];
      return rebano && !window.ModoContextoHelper._matchTipoByMode(rebano.tipo, flagsModo);
    }).length;
    const modoMeta = window.ModoContextoHelper.getModeMetaEffective(flagsModo);
    html += `
      <!-- Cabecera de Módulo: Resumen y acción principal -->
      <div class="module-header">
        <div class="card p-16 mb-16 border-222 animate-fade-in" style="background: linear-gradient(135deg, rgba(255,165,0,0.05) 0%, rgba(0,0,0,0.2) 100%); border-left: 4px solid var(--c-orange);">
          <div class="flex items-center gap-12 mb-10">
            <span class="text-3xl" style="color:var(--c-orange);">${Icons.animales()}</span>
            <div>
              <h2 class="text-white font-950 text-base uppercase tracking-wider mb-2">CENSO DE ANIMALES</h2>
              <p class="text-[0.65rem] text-gray font-700 uppercase leading-relaxed">Control individual, registro de crotales, altas y bajas de la explotación.</p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-8 mt-12 py-8 border-top-222">
            <div class="text-[0.6rem] text-gray uppercase font-900">Total Censo: <strong class="text-white">${animales.length}</strong></div>
            <div class="text-[0.6rem] text-gray uppercase font-900">Activos: <strong class="text-success">${activos}</strong></div>
          </div>
        </div>
      </div>

      ${window.ModoContextoHelper.bannerOcultosPorModo(ocultosPorModo, 'animal', 'animales')}


      <!-- Resumen de datos registrados (colapsable) -->
      <div class="card p-12 mb-14 border-222 card-total-3d card-resumen" style="background: rgba(255,255,255,0.02);">
        <div class="text-xs text-white font-black uppercase tracking-wider mb-6 flex items-center justify-between gap-6">
          <span class="flex items-center gap-6">${Icons.animales()} RESUMEN DEL CENSO</span>
          <button class="resumen-toggle" onclick="App.toggleResumen(this)" aria-label="Ocultar resumen">${Icons.chevronAbajo()}</button>
        </div>
        <div class="resumen-body flex flex-col">
          ${especies.map(esp => `
            <div class="py-12 flex justify-between items-center border-bottom-222">
              <span class="text-xs text-gray uppercase font-900">${esp}</span>
              <strong class="text-xl font-950" style="color: var(--c-info);">${animales.filter(a => a.especie === esp).length}</strong>
            </div>`).join('')}
          <div class="py-12 flex justify-between items-center border-bottom-222">
            <span class="text-xs text-gray uppercase font-900">Activos</span>
            <strong class="text-xl font-950" style="color: var(--c-success);">${activos}</strong>
          </div>
          <div class="py-12 flex justify-between items-center">
            <span class="text-xs text-gray uppercase font-900">Vendidos</span>
            <strong class="text-xl font-950" style="color: var(--c-danger);">${vendidos}</strong>
          </div>
        </div>
      </div>
      <!-- Filtro de búsqueda e interruptor de vista (Tarjetas / Tabla ERP) -->
      <fieldset class="erp-action-group">
        <legend>Registro de Animales</legend>
        <div class="erp-action-group-body">
          <button class="widget-link-btn widget-link-btn--neon neon-success" data-guide="btn-nuevo-animal" onclick="location.hash='/animal'">${Icons.agregar()}<span class="widget-link-label">Nuevo Animal</span></button>
        </div>
      </fieldset>

      <div class="text-xs text-gray uppercase font-extrabold tracking-wider border-bottom-222 mb-10 pb-5" style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
        <span style="display: flex; align-items: center; gap: 4px;">${Icons.documento()} Lista de Animales</span>
      </div>
      <div class="erp-filtros" data-filtros-de="animales-lista">
        <input type="search" id="search-animales" placeholder="Buscar por crotal, raza o rebaño..."
               oninput="AnimalesView._filtrar(this.value)"
               class="form-input search-input">
        <select id="animales-filtro-especie" class="form-select"
                aria-label="Filtrar por especie"
                onchange="AnimalesView._setFiltro('especie', this.value)">
          <option value="" ${this._filtroActivo.especie === '' ? 'selected' : ''}>Todas</option>
          <option value="Vacas" ${this._filtroActivo.especie === 'Vacas' ? 'selected' : ''}>Vacas</option>
          <option value="Ovejas" ${this._filtroActivo.especie === 'Ovejas' ? 'selected' : ''}>Ovejas</option>
          <option value="Cabras" ${this._filtroActivo.especie === 'Cabras' ? 'selected' : ''}>Cabras</option>
          <option value="Cerdos" ${this._filtroActivo.especie === 'Cerdos' ? 'selected' : ''}>Cerdos</option>
        </select>
      </div>
      <div id="animales-lista" class="anim-in"></div>
      <div id="animales-erp-table-container" class="mt-12" style="display:none;"></div>
      <div id="animales-empty-search" class="card mt-10 p-12 text-center d-none" style="background: rgba(255,255,255,0.01);">
        <div class="text-2xl mb-8" style="color:#555;">${Icons.buscar()}</div>
        <p class="text-gray-500 uppercase font-900 text-xs" style="margin: 0;">No se encontraron animales con ese criterio.</p>
      </div>
`;

    main.innerHTML = html;
    AnimalesView._cache = { animales, rebanoMap, sanitariosAll };

    // Inicializar el scroller virtual para la lista de tarjetas
    AnimalesView._initVirtualScroller();

    // Inicializar o restaurar modo de vista (por defecto "tabla" en escritorio ≥ 1024px)
    const modoGuardado = VistaRegistros.get();
    AnimalesView._setVistaModo(modoGuardado, false);

    // FAB Guía interactiva
    if (window.App && typeof App.renderGuideFab === 'function') {
      App.renderGuideFab('/ganaderia', 'animales');
    }
  },

  _initVirtualScroller() {
    const cache = AnimalesView._cache;
    const contenedor = document.getElementById('animales-lista');
    if (!cache || !contenedor || !window.UI?.VirtualScroller) return;

    if (AnimalesView._animalesVirtualScroller) {
      AnimalesView._animalesVirtualScroller.destroy();
      AnimalesView._animalesVirtualScroller = null;
    }

    AnimalesView._animalesVirtualScroller = new window.UI.VirtualScroller(contenedor, 130, {
      buffer: 5,
      height: 'calc(100vh - 220px)',
      renderItem: (a) => {
        const r = cache.rebanoMap[a.rebanoId];
        const supresionInfo = window.Trazabilidad?.calcularSupresionRapida(a.id, a.rebanoId, cache.sanitariosAll);
        const props = App._getAnimalCardProps(a, r, supresionInfo);
        const wrapper = document.createElement('div');
        wrapper.innerHTML = App._cardRegistro(props);
        return wrapper.firstElementChild;
      }
    });

    AnimalesView._animalesVirtualScroller.setItems(this._aplicarFiltros(cache.animales, cache.rebanoMap));
  },

  _aplicarFiltros(animales, rebanoMap) {
    const flags = window.ModoContextoHelper.getFlags() || { leche: true, carne: false };
    let r = animales;
    if (this._filtroActivo.especie) r = r.filter(a => a.especie === this._filtroActivo.especie);
    if (this._filtroActivo.sexo) r = r.filter(a => a.sexo === this._filtroActivo.sexo);
    if (this._filtroActivo.estado) r = r.filter(a => a.estado === this._filtroActivo.estado);
    // Filtro por tipo de explotación activo (leche/carne).
    // Animales sin rebaño asignado siempre visibles: no se les puede inferir tipo.
    r = r.filter(a => {
      const rebano = rebanoMap[a.rebanoId];
      if (!rebano) return true;
      return window.ModoContextoHelper._matchTipoByMode(rebano.tipo, flags);
    });
    return r;
  },

  _setFiltro(tipo, valor) {
    this._filtroActivo[tipo] = valor;
    if (tipo === 'especie') {
      const select = document.getElementById('animales-filtro-especie');
      if (select) select.value = valor || '';
    }
    const texto = document.getElementById('search-animales')?.value || '';
    this._filtrar(texto);
  },

  _filtrar(texto) {
    texto = texto.trim().toLowerCase();
    const cache = AnimalesView._cache;
    if (!cache) return;
    const emptyMsg = document.getElementById("animales-empty-search");

    let base = this._aplicarFiltros(cache.animales, cache.rebanoMap);

    let filtrados = base;
    if (texto) {
      filtrados = base.filter(a => {
        const rebano = cache.rebanoMap[a.rebanoId];
        const nombreReb = rebano ? rebano.nombre.toLowerCase() : '';
        return (a.numero_identificacion || '').toLowerCase().includes(texto) ||
               (a.raza || '').toLowerCase().includes(texto) ||
               nombreReb.includes(texto);
      });
    }

    const scroller = AnimalesView._animalesVirtualScroller;
    if (scroller) {
      scroller.setItems(filtrados);
    }

    if (emptyMsg) emptyMsg.style.display = filtrados.length === 0 ? 'block' : 'none';
  },

  _setVistaModo(modo, guardar = true) {

    const contenedorCards = document.getElementById('animales-lista');
    const contenedorTabla = document.getElementById('animales-erp-table-container');


    if (modo === 'tabla') {
      if (contenedorCards) contenedorCards.style.display = 'none';
      if (contenedorTabla) {
        contenedorTabla.style.display = 'block';
        this._renderErpTable();
      }
    } else {
      if (contenedorTabla) contenedorTabla.style.display = 'none';
      if (contenedorCards) contenedorCards.style.display = 'block';
    }
  },

  _renderErpTable() {
    const cache = AnimalesView._cache;
    if (!cache || !window.ErpDataTable) return;

    const base = this._aplicarFiltros(cache.animales, cache.rebanoMap);
    const tableData = base.map(a => {
      const rebano = cache.rebanoMap[a.rebanoId];
      return {
        id: a.id,
        crotal: a.crotal || a.numero_identificacion || 'Sin Crotal',
        especie: a.especie || '—',
        sexo: a.sexo || '—',
        raza: a.raza || '—',
        rebanoNombre: rebano ? rebano.nombre : 'Sin rebaño',
        estado: a.estado || 'activo'
      };
    });

    new window.ErpDataTable({
      containerId: 'animales-erp-table-container',
      title: 'Animales',
      pageSize: 15,
      columns: [
        { key: 'crotal', label: 'Crotal / CNI', sortable: true, cellClass: 'erp-cell-id' },
        { key: 'especie', label: 'Especie', sortable: true },
        { key: 'sexo', label: 'Sexo', sortable: true },
        { key: 'raza', label: 'Raza', sortable: true },
        { key: 'rebanoNombre', label: 'Rebaño', sortable: true },
        {
          key: 'estado',
          label: 'Estado',
          sortable: true,
          render: (val) => `<span class="badge ${val === 'activo' ? 'badge-success' : 'badge-gray'}">${val}</span>`
        },
        {
          key: 'id',
          label: 'Ficha',
          sortable: false,
          align: 'center',
          render: (id) => `<button class="btn-erp-secondary btn-sm" onclick="location.hash='/animal?id=${id}'">Ver Ficha</button>`
        }
      ],
      data: tableData
    }).render();
  },

  async renderDetalle(params) {
    const id = params.get ? params.get("id") : null;
    const esNuevo = !id;
    AnimalesView._animalGuardado = false;
    App.setExitGuard(() => AnimalesView._confirmSalirSinGuardar());

    let a = {
      numero_identificacion: "",
      especie: "Ovejas",
      sexo: "H",
      raza: "",
      rebanoId: null,
      tipoAlta: "Nacimiento",
      fecha_nacimiento: new Date().toISOString().split("T")[0],
      notas: "",
      rfid_codigo: "",
      fecha_identificacion: "",
      tipo_identificacion: "Completa (EID + Visual)",
      tipo: "",
      peso_inicial: ""
    };
    if (!esNuevo) a = await Animales.get(id);
    // Calculate economic margin for existing animals
    const margen = !esNuevo && window.MargenAnimal ? await window.MargenAnimal.calcular(a.id).catch(() => null) : null;

    const [especies, tiposIdentificador, especieTipoIdentificador, razas, rebanos, todosAnimales, proveedores] = await Promise.all([
      window.db.getAll("especies").catch(() => []),
      window.db.getAll("tipos_identificador").catch(() => []),
      window.db.getAll("especie_tipo_identificador").catch(() => []),
      window.db.getAll("razas").catch(() => []),
      Rebanos.list(),
      Animales.list().catch(() => []),
      window.Proveedores ? window.Proveedores.list().catch(() => []) : Promise.resolve([]),
    ]);
    // Tipos de identificador válidos para la especie ya guardada del animal (si la hay),
    // excluyendo los dados de baja del catálogo oficial (ver docs/NORMATIVA-CROTAL-ESPECIE.md)
    const tiposIdentificadorPorEspecieId = (especieId) => {
      const idsValidos = especieTipoIdentificador
        .filter((r) => Number(r.especieId) === Number(especieId))
        .map((r) => r.tipoIdentificadorId);
      return tiposIdentificador.filter((t) => idsValidos.includes(t.id) && !t.fecha_baja);
    };
    // Razas del catálogo oficial FEGA válidas para la especie (ver
    // docs/NORMATIVA-CROTAL-ESPECIE.md sección "Catálogo de razas").
    const razasPorEspecieId = (especieId) =>
      razas.filter((r) => Number(r.especieId) === Number(especieId)).sort((a, b) => a.nombre.localeCompare(b.nombre));
    // Cache para que _onEspecieChange (onchange, sin acceso a estas const locales)
    // pueda repoblar los selectores de tipo de crotal y raza sin volver a consultar la BD.
    this._tiposIdentificadorPorEspecieIdCache = tiposIdentificadorPorEspecieId;
    this._razasPorEspecieIdCache = razasPorEspecieId;
    this._especieTipoIdentificadorCache = especieTipoIdentificador;
    this._casoIdentificacionInicial = a.casoIdentificacion || '';
    this._animalContextoEquinoInicial = a.origen_identificacion_equino || {};
    const contextosEquinos = !esNuevo && Number(a.tipoIdentificadorId) === 4
      ? await window.db.getAllFromIndex('contextos_identificacion', 'animalId', Number(a.id)).catch(() => [])
      : [];
    this._animalContextoEquinoInicial = {
      ...(a.origen_identificacion_equino || {}),
      ...(contextosEquinos || []).find((item) => item.tipo === 'equino_crotal_boton' && item.estado === 'planificado') || {},
    };

    // Fallback: animales guardados antes de la migración v15 (o creados por seed-data)
    // solo tienen `especie` (string), no `especieId`. El <select> de ESPECIE ya marca
    // la opción correcta comparando por string, pero el de tipo de crotal necesita el id
    // numérico — lo derivamos aquí para que también se pueble en la carga inicial.
    const especieIdInicial = a.especieId != null
      ? Number(a.especieId)
      : especies.find((e) => e.nombre_display === a.especie)?.id ?? null;
    this._razasPorNombreCache = razasPorEspecieId(especieIdInicial);

    const idActual = esNuevo ? null : Number(id);
    const hembras = (todosAnimales || []).filter(
      (x) => x.sexo === "H" && (x.estado || "activo") !== "baja" && x.id !== idActual
    );

    // Campo `Cebo` del fichero de incorporación SIGGAN (ver docs/PLAN-MEJORA-SIGGAN.md
    // punto 2): derivado del motivo del último movimiento de entrada, no es un campo
    // editable propio del animal.
    const esDestinoCebo = !esNuevo && window.Movimientos
      ? await window.Movimientos.esDestinoCebo(idActual).catch(() => false)
      : false;

    const CS = window.ComunidadesService;
    const paisesNac = CS ? CS.getPaisesNacimiento() : [{ value: 'ES', label: 'España (ES)' }];
    const motivosBaja = CS ? CS.getMotivosBaja() : [];
    const tiposAlta = CS && CS.getTiposAlta ? CS.getTiposAlta() : [{ value: 'Nacimiento', label: 'Nacimiento' }, { value: 'Compra', label: 'Compra' }];
    const categoriasAnimal = CS && CS.getCategoriasAnimal ? CS.getCategoriasAnimal(a.especie) : [];
    const mostrarDIB = CS ? CS.especieRequiereDIB(a.especie) : false;
    const identificadoresEquinos = Array.isArray(a.identificadores) ? a.identificadores : [];
    const documentosIdentificacion = Array.isArray(a.documentos_identificacion) ? a.documentos_identificacion : [];
    const valorHtml = (valor) => String(valor || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const verificacionHTML = (prefijo, registro = {}) => {
      const estado = registro.estado || "pendiente";
      return "<div class=\"grid grid-cols-2 gap-8 mt-8 mb-12\">" +
        "<div class=\"wizard-input-group\"><label class=\"wizard-label\" for=\"" + prefijo + "-estado\">ESTADO DE VERIFICACIÓN</label>" +
        "<select id=\"" + prefijo + "-estado\" class=\"wizard-input font-800\">" +
        "<option value=\"pendiente\" " + (estado === "pendiente" ? "selected" : "") + ">PENDIENTE</option>" +
        "<option value=\"vigente\" " + (estado === "vigente" ? "selected" : "") + ">VERIFICADO LOCALMENTE</option>" +
        "<option value=\"legado\" " + (estado === "legado" ? "selected" : "") + ">LEGADO</option></select></div>" +
        "<div class=\"wizard-input-group\"><label class=\"wizard-label\" for=\"" + prefijo + "-verificado-por\">VERIFICADO POR</label>" +
        "<input type=\"text\" id=\"" + prefijo + "-verificado-por\" value=\"" + valorHtml(registro.verificadoPor) + "\" class=\"wizard-input font-800\"></div>" +
        "<div class=\"wizard-input-group\"><label class=\"wizard-label\" for=\"" + prefijo + "-fecha-verificacion\">FECHA DE VERIFICACIÓN</label>" +
        "<input type=\"date\" id=\"" + prefijo + "-fecha-verificacion\" value=\"" + valorHtml(registro.fechaVerificacion) + "\" class=\"wizard-input font-800\"></div>" +
        "<div class=\"wizard-input-group\"><label class=\"wizard-label\" for=\"" + prefijo + "-referencia-verificacion\">REFERENCIA DOCUMENTAL</label>" +
        "<input type=\"text\" id=\"" + prefijo + "-referencia-verificacion\" value=\"" + valorHtml(registro.referenciaVerificacion) + "\" class=\"wizard-input font-800\"></div></div>";
    };
    const uelnExistente = identificadoresEquinos.find((item) => item.tipo === "ueln" && item.estado !== "historico");
    const transpondedorExistente = identificadoresEquinos.find((item) => item.tipo === "transpondedor_iso" && item.estado !== "historico");
    const dieExistente = documentosIdentificacion.find((item) => item.tipo === "DIE" && item.estado !== "historico");
    const esCompra = a.tipoAlta === "Compra";
    const esBaja = a.estado === "baja" || a.estado === "Baja";
    const esSalida = esBaja || a.estado === "vendido";

    document.getElementById("app-content").innerHTML = `
      <div class="wizard-full-screen">
        <div class="wizard-header-fixed border-top-5-gold">
          <div class="flex justify-between items-center">
            <h1 class="wizard-header-title uppercase font-950 tracking-widest text-lg"><span style="color: var(--p-gold); margin-right: 6px;">|</span> ${Icons.animales()} FICHA ANIMAL</h1>
            <div class="flex gap-10">
              <button onclick="App._leerChipNFC('a-rfid', 'a-crotal')" class="widget-link-btn widget-link-btn--neon neon-accent px-12 py-6 min-h-0 h-auto">
                <span class="text-[0.65rem] font-900 uppercase">NFC</span>
              </button>
              <button onclick="App._escanearCrotal('a-crotal')" class="widget-link-btn widget-link-btn--neon neon-info px-12 py-6 min-h-0 h-auto">
                <span class="text-[0.65rem] font-900 uppercase">SCAN</span>
              </button>
            </div>
          </div>
        </div>
        <div class="wizard-content-scrollable p-20">
          <div class="text-center mb-16">
            <label class="text-[0.65rem] text-gray uppercase font-900 tracking-widest mb-8 block" for="a-crotal">Nº CROTAL IDENTIFICACIÓN</label>
            <input type="text" id="a-crotal" required
                   value="${a.numero_identificacion}"
                   placeholder="Número según especie y tipo de identificación" maxlength="32"
                   oninput="AnimalesView._validarCrotalUI(this)"
                   class="wizard-crotal-input font-950 text-gold text-center tracking-tighter" style="font-size: 2.2rem; border-bottom: 2px solid var(--c-orange) !important;">
            <div class="text-aaa text-[0.6rem] uppercase font-800 mt-6 tracking-wide">
              <span id="crotal-format-hint">Formato según especie y tipo de identificación</span> · <span class="text-gold" id="crotal-length-counter">0</span>
            </div>
          </div>

          <div class="card p-16 mb-20" style="border: 1px solid var(--c-amber); background: rgba(255,255,255,0.02);">
            <div class="section-header-theme mb-12" style="--theme-color: var(--c-orange); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: var(--c-amber); margin-right: 4px;">|</span> ${Icons.info()} DATOS GENERALES</div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-especie">ESPECIE</label>
                <select id="a-especie" required class="wizard-input" onchange="AnimalesView._onEspecieChange(this)">
                  ${especies.map((e) => `<option value="${e.nombre_display}" data-especie-id="${e.id}" ${a.especie === e.nombre_display ? "selected" : ""}>${e.nombre_display.toUpperCase()}</option>`).join("")}
                </select>
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-sexo">SEXO</label>
                <select id="a-sexo" class="wizard-input">
                  <option value="H" ${a.sexo === "H" ? "selected" : ""}>HEMBRA (H)</option>
                  <option value="M" ${a.sexo === "M" ? "selected" : ""}>MACHO (M)</option>
                  <option value="C" ${a.sexo === "C" ? "selected" : ""}>CASTRADO (C)</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-tipo-crotal-oficial">TIPO DE CROTAL (NORMATIVA)</label>
                <select id="a-tipo-crotal-oficial" class="wizard-input font-800" onchange="AnimalesView._actualizarAyudaCrotal()">
                  ${tiposIdentificadorPorEspecieId(especieIdInicial).map((t) => `<option value="${t.id}" ${a.tipoIdentificadorId === t.id ? "selected" : ""}>${t.nombre.toUpperCase()}</option>`).join("") || '<option value="">— Elige especie primero —</option>'}
                </select>
              </div>
            </div>
            <div id="a-caso-identificacion-wrap" class="wizard-input-group mb-12" style="display:none;"></div>
            <div id="a-equino-caso-contexto-wrap" class="card p-12 mb-12" style="display:none;"></div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-raza">RAZA (CATÁLOGO OFICIAL)</label>
                ${(() => {
                  const razasIniciales = razasPorEspecieId(especieIdInicial);
                  const razaCatalogada = a.raza && razasIniciales.find((r) => r.nombre.toUpperCase() === a.raza.toUpperCase());
                  const esOtra = !!(a.raza && !razaCatalogada);
                  return `
                <select id="a-raza" class="wizard-input font-800" onchange="AnimalesView._onRazaChange(this)">
                  <option value="">— SIN RAZA —</option>
                  ${razasIniciales.map((r) => `<option value="${r.nombre}" ${razaCatalogada && razaCatalogada.nombre === r.nombre ? "selected" : ""}>${r.nombre.toUpperCase()}</option>`).join("")}
                  <option value="__otra__" ${esOtra ? "selected" : ""}>OTRA (ESPECIFICAR)</option>
                </select>
                <input type="text" id="a-raza-otra" value="${esOtra ? a.raza : ""}"
                       class="wizard-input uppercase font-800 mt-6"
                       placeholder="Nombre de la raza"
                       style="display: ${esOtra ? "block" : "none"};">
                <div id="a-raza-info" class="text-[0.6rem] font-800 uppercase tracking-wide mt-6">${AnimalesView._razaInfoHTML(razaCatalogada)}</div>`;
                })()}
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-rebano">REBAÑO / LOTE</label>
                <select id="a-rebano" class="wizard-input font-800">
                  <option value="">SIN ASIGNAR</option>
                  ${rebanos.map((r) => `<option value="${r.id}" ${a.rebanoId == r.id ? "selected" : ""}>${r.nombre.toUpperCase()}</option>`).join("")}
                </select>
                ${esDestinoCebo ? `<div class="text-[0.6rem] font-800 uppercase tracking-wide mt-6" style="color: var(--c-warning, #f59e0b);">DESTINO: CEBO / ENGORDE (SIGGAN)</div>` : ""}
              </div>
            </div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-fecha">NACIMIENTO</label>
                <input type="date" id="a-fecha" value="${a.fecha_nacimiento || ""}" class="wizard-input font-800" onchange="AnimalesView._actualizarAyudaCrotal()">
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-tipoalta">TIPO DE ALTA</label>
                <select id="a-tipoalta" class="wizard-input font-800" onchange="AnimalesView._onTipoAltaChange(this)">
                  ${tiposAlta.map((t) => `<option value="${t.value}" ${a.tipoAlta === t.value ? "selected" : ""}>${t.label.toUpperCase()}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-tipo">TIPO / VARIEDAD (VARIEDAD ESPECIE)</label>
                <input type="text" id="a-tipo" value="${a.tipo || ""}" class="wizard-input uppercase font-800" placeholder="EJ: VACONA, CORDERA, TERNERO">
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-pesoinicial">PESO INICIAL (kg)</label>
                <input type="number" step="0.1" id="a-pesoinicial" value="${a.peso_inicial || ""}" class="wizard-input font-800" placeholder="EJ: 25.0">
              </div>
            </div>
            ${a.tipoAlta === "Compra" ? `
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-precio-compra">PRECIO DE COMPRA (€)</label>
                <input type="number" step="0.01" id="a-precio-compra" value="${a.precio_compra || ''}" class="wizard-input font-800" placeholder="EJ: 150.50">
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-proveedor">PROVEEDOR</label>
                <select id="a-proveedor" class="wizard-input font-800">
                  <option value="">— SELECCIONAR PROVEEDOR —</option>
                  ${proveedores.map(p => `<option value="${p.id}" ${a.proveedor_id === p.id ? 'selected' : ''}>${p.nombre || ''}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="wizard-input-group mb-12">
              <label class="wizard-label" for="a-factura-compra">FACTURA COMPRA</label>
              <input type="text" id="a-factura-compra" value="${a.factura_compra || ''}" class="wizard-input font-800" placeholder="NÚMERO DE FACTURA">
            </div>
            ` : ''}
          </div>

          ${a.tipoAlta === "Compra" ? `
          <div class="card p-16 mb-20" style="border: 1px solid var(--c-amber); background: rgba(255,255,255,0.02);">
            <div class="section-header-theme mb-12" style="--theme-color: var(--c-amber); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: var(--c-amber); margin-right: 4px;">|</span> ${Icons.dinero()} DATOS DE COMPRA</div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-precio-compra">PRECIO DE COMPRA (€)</label>
                <input type="number" step="0.01" id="a-precio-compra" value="${a.precio_compra || ''}" class="wizard-input font-800" placeholder="EJ: 150.50">
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-proveedor">PROVEEDOR</label>
                <select id="a-proveedor" class="wizard-input font-800">
                  <option value="">— SELECCIONAR PROVEEDOR —</option>
                  ${proveedores.map(p => `<option value="${p.id}" ${a.proveedor_id === p.id ? 'selected' : ''}>${p.nombre || ''}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="wizard-input-group mb-12">
              <label class="wizard-label" for="a-factura-compra">FACTURA COMPRA</label>
              <input type="text" id="a-factura-compra" value="${a.factura_compra || ''}" class="wizard-input font-800" placeholder="NÚMERO DE FACTURA">
            </div>
            <div class="wizard-input-group mb-12">
              <label class="wizard-label" for="a-pago-pendiente">PAGO PENDIENTE</label>
              <input type="checkbox" id="a-pago-pendiente" ${a.pago_pendiente ? 'checked' : ''} class="wizard-input">
            </div>
          </div>
          ` : ''}

          ${margen ? `
          <div class="card p-16 mb-20" style="border: 1px solid ${margen.margenNeto >= 0 ? 'var(--c-success)' : 'var(--c-danger)'}; background: rgba(255,255,255,0.02);">
            <div class="section-header-theme mb-12" style="--theme-color: ${margen.margenNeto >= 0 ? 'var(--c-success)' : 'var(--c-danger)'}; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: ${margen.margenNeto >= 0 ? 'var(--c-success)' : 'var(--c-danger)'}; margin-right: 4px;">|</span> ${Icons.dinero ? Icons.dinero() : Icons.documento()} MARGEN ECONÓMICO</div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div><span class="text-xs text-gray uppercase font-extrabold tracking-wider">COSTE TOTAL</span><br><span class="text-white font-950 text-lg">${margen.costeTotal.toFixed(2)} €</span></div>
              <div><span class="text-xs text-gray uppercase font-extrabold tracking-wider">INGRESO TOTAL</span><br><span class="text-white font-950 text-lg">${margen.ingresoTotal.toFixed(2)} €</span></div>
            </div>
            <div class="mb-12"><span class="text-xs text-gray uppercase font-extrabold tracking-wider">MARGEN NETO</span><br><span class="font-950 text-xl" style="color: ${margen.margenNeto >= 0 ? 'var(--c-success)' : 'var(--c-danger)'};">${margen.margenNeto.toFixed(2)} €</span></div>
            <div class="grid grid-cols-2 gap-8 text-xs">
              <div>Compra: ${margen.costeCompra.toFixed(2)} €</div>
              <div>Sanidad: ${margen.costeSanidad.toFixed(2)} €</div>
              <div>Leche: ${margen.litrosLeche.toFixed(1)} L · ${margen.ingresoLeche.toFixed(2)} €</div>
              <div>Venta: ${margen.ingresoVenta.toFixed(2)} €</div>
            </div>
            ${margen.sinPrecioLeche ? `<div class="text-xs mt-8" style="color: var(--c-warning);">${Icons.alerta ? Icons.alerta() : ''} Sin contrato de leche activo con precio vigente — ingreso de leche estimado en 0 €.</div>` : ''}
          </div>
          ` : ''}

          <div class="card p-16 mb-20" style="border: 1px solid #4FADF5; background: rgba(255,255,255,0.02);">
            <div class="section-header-theme mb-12" style="--theme-color: var(--c-info); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: #4FADF5; margin-right: 4px;">|</span> ${Icons.documento()} IDENTIFICACIÓN TÉCNICA</div>
            <div class="wizard-input-group mb-12">
              <label class="wizard-label" for="a-categoria">CATEGORÍA (LIBRO DE REGISTRO)</label>
              <select id="a-categoria" class="wizard-input font-800">
                <option value="">— SIN CLASIFICAR —</option>
                ${categoriasAnimal.map((c) => `<option value="${c}" ${a.categoria === c ? "selected" : ""}>${c.toUpperCase()}</option>`).join("")}
              </select>
            </div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-rfid">CHIP (RFID/NFC)</label>
                <input type="text" id="a-rfid" inputmode="numeric" aria-describedby="a-rfid-hint" value="${valorHtml(a.rfid_codigo)}" placeholder="OPCIONAL" class="wizard-input font-800">
                <div id="a-rfid-hint" class="text-[0.6rem] font-800 uppercase tracking-wide mt-6">Opcional salvo que la regla de la especie exija identificación electrónica.</div>
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-fecha-ident">FECHA IDENTIFICACIÓN</label>
                <input type="date" id="a-fecha-ident" value="${a.fecha_identificacion || ""}" class="wizard-input font-800">
              </div>
            </div>
            <div id="a-identificacion-equino" class="card p-12 mb-12" style="display:${Number(especieIdInicial) === 5 ? 'block' : 'none'}; border: 1px solid var(--c-info); background: rgba(255,255,255,0.02);">
              <div class="section-header-theme mb-12" style="--theme-color: var(--c-info); font-weight: 900; text-transform: uppercase;">Identificadores equinos</div>
              <p class="text-[0.65rem] text-aaa mb-12">Estos datos son independientes del identificador principal y de los campos heredados. Los valores nuevos quedan pendientes de verificar.</p>
              <div class="grid grid-cols-2 gap-12 mb-12">
                <div class="wizard-input-group">
                  <label class="wizard-label" for="a-ueln">UELN / CÓDIGO ÚNICO</label>
                  <input type="text" id="a-ueln" oninput="AnimalesView._reiniciarVerificacionEquina('a-ueln')" value="${valorHtml(uelnExistente?.valor)}" placeholder="INTRODUCIR SI ESTÁ ASIGNADO" class="wizard-input font-800">
                  ${verificacionHTML("a-ueln", uelnExistente)}
                </div>
                <div class="wizard-input-group">
                  <label class="wizard-label" for="a-die-equino">NÚMERO DIE</label>
                  <input type="text" id="a-die-equino" oninput="AnimalesView._reiniciarVerificacionEquina('a-die-equino')" value="${valorHtml(dieExistente?.numero)}" placeholder="NÚMERO DEL DOCUMENTO" class="wizard-input font-800">
                  ${verificacionHTML("a-die-equino", dieExistente)}
                </div>
              </div>
              <div class="wizard-input-group mb-12">
                <div class="flex justify-between items-center gap-8">
                  <label class="wizard-label" for="a-transpondedor-equino">LECTURA BRUTA DEL TRANSPONDEDOR</label>
                  <button type="button" onclick="App._leerChipNFC('a-transpondedor-equino')" class="wizard-btn-action wizard-btn-secondary">LEER TAG NFC</button>
                </div>
                <input type="text" id="a-transpondedor-equino" oninput="AnimalesView._reiniciarVerificacionEquina('a-transpondedor-equino')" value="${valorHtml(transpondedorExistente?.valor)}" placeholder="VALOR LEÍDO, SIN NORMALIZAR" class="wizard-input font-800">
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-representacion-transpondedor-equino">REPRESENTACIÓN DE LA LECTURA</label>
                <select id="a-representacion-transpondedor-equino" onchange="AnimalesView._reiniciarVerificacionEquina('a-transpondedor-equino')" class="wizard-input font-800">
                  <option value="" ${!transpondedorExistente?.representacion ? 'selected' : ''}>PENDIENTE DE CLASIFICAR</option>
                  <option value="nacional" ${transpondedorExistente?.representacion === 'nacional' ? 'selected' : ''}>CÓDIGO NACIONAL</option>
                  <option value="iso_completa" ${transpondedorExistente?.representacion === 'iso_completa' ? 'selected' : ''}>CÓDIGO ISO COMPLETO</option>
                </select>
              </div>
              ${verificacionHTML("a-transpondedor-equino", transpondedorExistente)}
            </div>
            <div class="wizard-input-group mb-12">
              <label class="wizard-label" for="a-tipo-ident">TIPO DE IDENTIFICACIÓN</label>
              <select id="a-tipo-ident" class="wizard-input font-800">
                <option value="Completa (EID + Visual)" ${a.tipo_identificacion === "Completa (EID + Visual)" ? "selected" : ""}>COMPLETA (EID + VISUAL)</option>
                <option value="Matadero (Visual REGA)" ${a.tipo_identificacion === "Matadero (Visual REGA)" ? "selected" : ""}>MATADERO (VISUAL REGA)</option>
              </select>
            </div>
            <label class="flex items-center gap-10 text-sm text-white cursor-pointer bg-black border border-222 p-12 rounded-sm">
              <input type="checkbox" id="a-notificado" ${a.notificado_rega ? 'checked' : ''} style="accent-color:var(--c-info);">
              <span class="uppercase font-900 text-[0.65rem] tracking-tight">ALTA COMUNICADA OFICIALMENTE A PIGGAN/SIA</span>
            </label>
          </div>

          <!-- LIBRO DE REGISTRO SIGGAN -->
          <div class="card p-16 mb-20" style="border: 1px solid var(--c-success); background: rgba(255,255,255,0.02);">
            <div class="section-header-theme mb-12" style="--theme-color: var(--c-success); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: var(--c-success); margin-right: 4px;">|</span> ${Icons.libroVentas()} LIBRO DE REGISTRO (SIGGAN)</div>
            <div class="grid grid-cols-2 gap-12 mb-12">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-pais-nac">PAÍS DE NACIMIENTO</label>
                <select id="a-pais-nac" class="wizard-input font-800">
                  ${paisesNac.map((p) => `<option value="${p.value}" ${(a.pais_nacimiento || 'ES') === p.value ? "selected" : ""}>${p.label.toUpperCase()}</option>`).join("")}
                </select>
              </div>
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-fecha-alta">FECHA ALTA EXPLOTACIÓN</label>
                <input type="date" id="a-fecha-alta" value="${a.fecha_alta || ""}" class="wizard-input font-800">
              </div>
            </div>
            <div id="a-procedencia-section" class="wizard-input-group mb-12" style="display:${esCompra ? 'block' : 'none'};">
              <label class="wizard-label" for="a-rega-origen">REGA DE PROCEDENCIA (ORIGEN)</label>
              <input type="text" id="a-rega-origen" value="${a.rega_origen || ""}" placeholder="ES041230000123" class="wizard-input font-800 input-rega-std text-gold" maxlength="14">
            </div>
            <div class="wizard-input-group mb-12">
              <label class="wizard-label" for="a-madre">MADRE (GENEALOGÍA)</label>
              <select id="a-madre" class="wizard-input font-800">
                <option value="">SIN ASIGNAR</option>
                ${hembras.map((h) => `<option value="${h.id}" ${a.madre_id == h.id ? "selected" : ""}>${(h.numero_identificacion || ('#' + h.id)).toUpperCase()}${h.especie ? ' · ' + h.especie.toUpperCase() : ''}</option>`).join("")}
              </select>
            </div>
            <div id="a-dib-section" class="wizard-input-group mb-12" style="display:${mostrarDIB ? 'block' : 'none'};">
              <label class="wizard-label" for="a-dib">DIB / Nº PASAPORTE</label>
              <input type="text" id="a-dib" value="${a.dib || ""}" placeholder="DOC. IDENTIFICACIÓN BOVINA" class="wizard-input font-800">
            </div>
            <div class="grid grid-cols-2 gap-12 items-start">
              <div class="wizard-input-group">
                <label class="wizard-label" for="a-estado">ESTADO ACTUAL</label>
                <select id="a-estado" class="wizard-input font-900" onchange="AnimalesView._onEstadoChange(this)">
                  <option value="activo" ${(a.estado || 'activo') === 'activo' ? "selected" : ""}>ACTIVO</option>
                  <option value="vendido" ${a.estado === 'vendido' ? "selected" : ""}>VENDIDO</option>
                  <option value="baja" ${esBaja ? "selected" : ""}>BAJA (MUERTE)</option>
                </select>
              </div>
              <div id="a-motivo-baja-wrap" class="wizard-input-group" style="display:${esBaja ? 'block' : 'none'};">
                <label class="wizard-label" for="a-motivo-baja">MOTIVO DE BAJA</label>
                <select id="a-motivo-baja" class="wizard-input font-800">
                  <option value="">— SELECCIONA —</option>
                  ${motivosBaja.map((m) => `<option value="${m.value}" ${a.motivo_baja === m.value ? "selected" : ""}>${m.label.toUpperCase()}</option>`).join("")}
                </select>
                <div id="a-sandach-wrap" class="mt-8 p-10 border border-info rounded-sm bg-black d-none">
                  <div class="text-info font-900 text-[0.55rem] mb-2 uppercase tracking-widest">CLASIFICACIÓN SANDACH</div>
                  <div id="a-sandach-categoria" class="text-aaa text-[0.65rem] font-800 uppercase leading-tight"></div>
                </div>
              </div>
            </div>
            <div id="a-fecha-baja-wrap" class="wizard-input-group mt-12" style="display:${esSalida ? 'block' : 'none'};">
              <label class="wizard-label" for="a-fecha-baja">FECHA DE SALIDA / BAJA</label>
              <input type="date" id="a-fecha-baja" value="${a.fecha_baja || ""}" class="wizard-input font-800">
            </div>
          </div>

          <div class="card p-16 mb-20" style="border: 1px solid var(--c-gold); background: rgba(255,255,255,0.02);">
            <div class="section-header-theme mb-12" style="--theme-color: var(--c-orange); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: var(--c-gold); margin-right: 4px;">|</span> ${Icons.documento()} OBSERVACIONES</div>
            <textarea id="a-notas" placeholder="NOTAS ADICIONALES..." class="wizard-input min-h-80 uppercase font-700" style="resize:none; font-size:0.8rem;">${a.notas || ""}</textarea>
          </div>

          ${!esNuevo ? `
            <div class="card p-16 mb-20" style="border: 1px solid var(--c-amber); background: rgba(255,255,255,0.02);">
               <div class="section-header-theme mb-12" style="--theme-color: var(--c-orange); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: var(--c-amber); margin-right: 4px;">|</span> COMPAÑEROS LOTE</div>
               <div id="tabla-referencia" class="text-aaa text-xs uppercase font-800">Cargando...</div>
            </div>
            <div class="card p-16 mb-20" style="border: 1px solid var(--c-purple); background: rgba(255,255,255,0.02);">
               <div class="section-header-theme mb-12" style="--theme-color: var(--c-purple); font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px;"><span style="color: var(--c-purple); margin-right: 4px;">|</span> HISTORIAL REPRO</div>
               <div id="tabla-reproduccion" class="text-aaa text-xs uppercase font-800">Cargando...</div>
            </div>
            <div class="grid grid-cols-1 gap-10 max-w-220 mx-auto mb-20">
              <button id="btn-reproduccion" onclick="App._abrirWizardReproduccion('${id}')" class="widget-link-btn widget-link-btn--neon neon-accent">
                ${Icons.reproduccion()}
                <span class="widget-link-label">Gestión Repro.</span>
              </button>
            </div>` : ""}
        </div>
        <div class="wizard-footer-fixed border-top-222" style="flex-direction:column; align-items:stretch;">
          ${!esNuevo ? `
          <div class="flex justify-center gap-8 flex-wrap">
            <button type="button" onclick="location.hash='/trazabilidad?id=${id}'" class="wizard-btn-action wizard-btn-secondary">${Icons.rotacion()} 360°</button>
            <button type="button" onclick="location.hash='/animal-bitacora?id=${id}'" class="wizard-btn-action wizard-btn-secondary">${Icons.documento()} Bitácora</button>
          </div>` : ''}
          <div class="flex justify-between items-center" style="gap:10px;">
            ${!esNuevo ? `<button type="button" onclick="AnimalesView._eliminarAnimal(${id})" class="wizard-btn-action wizard-btn-danger">${Icons.eliminar()} Eliminar</button>` : '<div></div>'}
            <div class="wizard-footer-buttons">
              <button type="button" onclick="AnimalesView._salirRegistro()" class="wizard-btn-action wizard-btn-secondary">${Icons.cerrar()} Salir</button>
              <button type="button" id="btn-guardar-main" onclick="AnimalesView._guardarAnimalDetalle('${id || ""}')" class="wizard-btn-action wizard-btn-success">${Icons.guardar()} Guardar</button>
            </div>
          </div>
        </div>
      </div>`;

    this._actualizarAyudaCrotal();

    if (!esNuevo && window.Reproduccion) {
      App._cargarHistorialReproduccion(id);
    }
    if (!esNuevo && a.rebanoId) {
      App._cargarReferenciaRebano(a.rebanoId, id);
    } else if (!esNuevo) {
      const ref = document.getElementById("tabla-referencia");
      if (ref) ref.innerHTML = '<em class="text-333">Sin rebaño asignado</em>';
    }

    // Gap 7: Listener para actualizar categoría SANDACH al cambiar motivo_baja
    const motivoBajaSelect = document.getElementById("a-motivo-baja");
    if (motivoBajaSelect && window.ComunidadesService) {
      const actualizarSANDACH = () => {
        const motivo = motivoBajaSelect.value;
        const sandachWrap = document.getElementById("a-sandach-wrap");
        const sandachCatDiv = document.getElementById("a-sandach-categoria");
        
        if (motivo) {
          const categoria = ComunidadesService.getSANDACHCategoria(motivo);
          const descripcion = ComunidadesService.getSANDACHDescripcion(categoria);
          
          if (categoria) {
            sandachWrap.style.display = 'block';
            sandachCatDiv.innerHTML = `<strong>Categoría ${categoria}:</strong> ${descripcion || 'Subproductos ganaderos'}`;
          } else {
            sandachWrap.style.display = 'none';
          }
        } else {
          sandachWrap.style.display = 'none';
        }
      };
      
      // Ejecutar al cargar
      actualizarSANDACH();
      
      // Listener para cambios futuros
      motivoBajaSelect.addEventListener('change', actualizarSANDACH);
    }

    // Gap 11: Listener para notificado_rega
    const notificadoCheckbox = document.getElementById("a-notificado");
    if (notificadoCheckbox && window.NotificacionesREGA) {
      notificadoCheckbox.addEventListener('change', async (evt) => {
        if (!evt.target.checked) return; // Solo procesar cuando se marca

        // Validar datos mínimos antes de notificar
        const crotal = document.getElementById("a-crotal")?.value?.trim().toUpperCase();
        const finca = await window.Fincas?.getActive().catch(() => null);

        const validacion = window.NotificacionesREGA.validarNotificacionPosible(
          { numero_identificacion: crotal, estado: document.getElementById("a-estado")?.value },
          finca
        );

        if (!validacion.valido) {
          evt.target.checked = false;
          return App.toastError(`Notificación REGA: ${validacion.mensaje}`);
        }

        try {
          const notificacionRes = await window.NotificacionesREGA.registrar({
            animal_id: id || 'nuevo',
            finca_id: finca?.id,
            animal_numero: crotal,
            finca_rega: finca?.rega || finca?.codigo_REGA,
            tipo_evento: 'cambio_estado'
          });

          // Simular envío a REGA usando el ID devuelto en el objeto de respuesta
          const resultado = await window.NotificacionesREGA.enviarAREGA({
            id: notificacionRes.id,
            animal_numero: crotal,
            finca_rega: finca?.rega,
            tipo_evento: 'cambio_estado'
          });

          if (resultado.exito) {
            App.toast(`${resultado.mensaje}`, 'success');
          } else {
            App.toast(`${resultado.mensaje}`, 'warning');
          }
        } catch (err) {
          App.toastError(`Error notificando REGA: ${err.message}`);
          evt.target.checked = false;
        }
      });
    }
  },
  async _guardarAnimalDetalle(id) {
    try {
      const crotal = document
        .getElementById("a-crotal")
        .value.trim()
        .toUpperCase();
      if (!crotal || crotal.length < 4)
        return App.toastError("Crotal inválido (mín. 4 car.)");

      const existing = id ? (await Animales.get(Number(id))) || {} : {};

      const rebanoVal = document.getElementById("a-rebano").value;
      const rebanoIdFinal = rebanoVal ? parseInt(rebanoVal) : existing.rebanoId || null;

      if (rebanoIdFinal && rebanoIdFinal !== existing.rebanoId) {
        const rebanoObj = await Rebanos.get(rebanoIdFinal);
        if (rebanoObj && rebanoObj.zonaActual) {
          try {
            await window.Trazabilidad.validarAforoZona(window.db, rebanoObj.zonaActual, 1);
          } catch (err) {
            return App.toastError(err.message);
          }
        }
      }

      const data = {
        ...existing,
        id: id ? Number(id) : undefined,
        numero_identificacion: crotal,
        especie: document.getElementById("a-especie").value,
        especieId: document.getElementById("a-especie").selectedOptions[0]?.dataset.especieId
          ? Number(document.getElementById("a-especie").selectedOptions[0].dataset.especieId)
          : null,
        tipoIdentificadorId: document.getElementById("a-tipo-crotal-oficial")?.value
          ? Number(document.getElementById("a-tipo-crotal-oficial").value)
          : null,
        casoIdentificacion: document.getElementById("a-caso-identificacion")
          ? (document.getElementById("a-caso-identificacion").value || null)
          : (existing.casoIdentificacion || null),
        origen_identificacion_equino: Number(document.getElementById("a-especie").selectedOptions[0]?.dataset.especieId) === 5
          ? { regaNacimiento: (document.getElementById('a-equino-rega-nacimiento')?.value || '').trim().toUpperCase(), categoriaNacimiento: document.getElementById('a-equino-categoria-nacimiento')?.value || '', fuente: 'declaracion_local', registradoEn: new Date().toISOString() }
          : (existing.origen_identificacion_equino || null),
        sexo: document.getElementById("a-sexo").value,
        raza: document.getElementById("a-raza").value === "__otra__"
          ? document.getElementById("a-raza-otra").value.trim()
          : document.getElementById("a-raza").value.trim(),
        tipo: document.getElementById("a-tipo").value.trim(),
        peso_inicial: parseFloat(document.getElementById("a-pesoinicial").value) || null,
        rebanoId: rebanoIdFinal,
        tipoAlta: document.getElementById("a-tipoalta").value,
        categoria: document.getElementById("a-categoria")?.value || "",
        fecha_nacimiento: document.getElementById("a-fecha").value,
        notas: document.getElementById("a-notas").value.trim(),
        rfid_codigo: document.getElementById("a-rfid").value.trim(),
        fecha_identificacion: document.getElementById("a-fecha-ident").value,
        tipo_identificacion: document.getElementById("a-tipo-ident").value,
        notificado_rega: document.getElementById("a-notificado").checked,
        // Libro de registro SIGGAN
        pais_nacimiento: document.getElementById("a-pais-nac")?.value || "ES",
        madre_id: document.getElementById("a-madre")?.value ? Number(document.getElementById("a-madre").value) : null,
        fecha_alta: document.getElementById("a-fecha-alta")?.value || "",
        rega_origen: (document.getElementById("a-rega-origen")?.value || "").trim().toUpperCase(),
        dib: (document.getElementById("a-dib")?.value || "").trim().toUpperCase(),
        estado: document.getElementById("a-estado")?.value || existing.estado || "activo",
        motivo_baja: document.getElementById("a-motivo-baja")?.value || "",
        fecha_baja: document.getElementById("a-fecha-baja")?.value || "",
        // Nuevos campos para compra de animal
        precio_compra: parseFloat(document.getElementById("a-precio-compra")?.value ?? existing.precio_compra ?? "") || null,
        proveedor_id: document.getElementById("a-proveedor")?.value ? Number(document.getElementById("a-proveedor").value) : existing.proveedor_id || null,
        factura_compra: (document.getElementById("a-factura-compra")?.value ?? existing.factura_compra ?? "").trim() || null,
        pago_pendiente: document.getElementById("a-pago-pendiente")?.checked ?? Boolean(existing.pago_pendiente),
        actualizadoEn: new Date().toISOString(),
      };

      const identificacionEstructurada = this._construirIdentificacionEstructurada(
        existing,
        Number(document.getElementById("a-especie").selectedOptions[0]?.dataset.especieId),
      );
      Object.assign(data, identificacionEstructurada);

      // Validación SIGGAN: REGA de procedencia (si se indica)
      if (data.tipoAlta === "Compra" && data.rega_origen && window.ComunidadesService) {
        const finca = await Fincas.getActive().catch(() => null);
        const ccaa = finca ? finca.comunidad_autonoma : null;
        const res = window.ComunidadesService.validarFormatoREGA(data.rega_origen, ccaa);
        if (!res.valido) return App.toastError("REGA de procedencia: " + res.mensaje);
      }
      // Validación de datos de compra
      if (data.tipoAlta === "Compra") {
        if (!data.precio_compra || data.precio_compra <= 0) {
          return App.toastError("Indique un precio de compra válido para animales de tipo Compra.");
        }
        if (!data.proveedor_id) {
          return App.toastError("Seleccione un proveedor para animales de tipo Compra.");
        }
        if (!data.factura_compra || data.factura_compra.trim() === "") {
          return App.toastError("Indique el número de factura para animales de tipo Compra.");
        }
      }
      // Coherencia de baja
      if (data.estado === "baja" && !data.motivo_baja) {
        return App.toastError("Indica el motivo de baja para el libro de registro.");
      }
      if (data.estado === "activo") {
        data.motivo_baja = "";
        data.fecha_baja = "";
      } else if (data.estado === "vendido") {
        // La venta es una salida: conserva la fecha de salida pero no usa motivo de baja.
        data.motivo_baja = "";
      }

      const usaCasoBotonEquino = Number(data.especieId) === 5 && Number(data.tipoIdentificadorId) === 4;
      if (usaCasoBotonEquino) {
        const validacionCaso = window.EquineIdentificationRules.evaluarElegibilidadCrotalBoton(this._leerContextoCrotalEquino(data));
        if (!validacionCaso.elegible) return App.toastError(validacionCaso.condicionesPendientes.join(' '));
        const errorTranspondedor = this._validarTranspondedorCasoEquino(data);
        if (errorTranspondedor) return App.toastError(errorTranspondedor);
      }

      const afterPersist = usaCasoBotonEquino
        ? (animalId, _animalData, registrarCompensacion) => this._guardarContextoCrotalEquino(animalId, data, registrarCompensacion)
        : (id ? (animalId, _animalData, registrarCompensacion) => this._invalidarContextoCrotalEquino(animalId, registrarCompensacion) : null);
      const nuevoId = await Animales.save(data, afterPersist ? { afterPersist } : {});
      this._animalGuardado = true;
      App.toast("Animal guardado correctamente", "success");

      // Gap 11: Si está marcado "Notificado a REGA", registrar notificación
      if (data.notificado_rega && window.NotificacionesREGA) {
        try {
          const finca = await Fincas.getActive().catch(() => null);
          if (finca) {
            const resNotif = await NotificacionesREGA.registrar({
              animal_id: nuevoId,
              finca_id: finca.id,
              animal_numero: data.numero_identificacion,
              finca_rega: finca.rega || finca.codigo_REGA || '',
              tipo_evento: 'alta',
              observaciones: `Alta registrada ${id ? '(actualizada)' : '(nueva)'}`,
            });
            if (resNotif.exito) {
              await NotificacionesREGA.enviarAREGA({
                id: resNotif.id,
                animal_numero: data.numero_identificacion,
                finca_rega: finca.rega || finca.codigo_REGA,
                tipo_evento: 'alta'
              });
              App.toast(`Notificación REGA registrada: ${resNotif.numero_seguimiento}`, 'success');
            }
          }
        } catch (err) {
          console.warn('Error registrando notificación REGA:', err);
        }
      }

      location.hash = "#/animales";
    } catch (e) {
      App.toastError(e.message);
      const msgLower = (e.message || "").toLowerCase();
      if (msgLower.includes("crotal") || msgLower.includes("identificaci") || msgLower.includes("caravana")) {
        const crotalInput = document.getElementById("a-crotal");
        if (crotalInput) {
          crotalInput.focus();
          if (typeof crotalInput.select === "function") crotalInput.select();
        }
      }
    }
  },

  _validarCrotalUI(input) {
    const { key, formato } = this._getFormatoCrotalActual();
    const val = String(input.value || '').toUpperCase();
    let cleanVal = val;

    if (key === 'bovino_fisico') {
      const conPrefijoHeredado = /^ES/i.test(val);
      const digitos = val.replace(/\D/g, '').slice(0, 12);
      cleanVal = (conPrefijoHeredado ? 'ES' : '') + digitos;
    } else if (key === 'bovino_electronico_2025') {
      cleanVal = 'ES' + val.replace(/\D/g, '').slice(0, 12);
    } else if (key === 'ovino_caprino_eid') {
      const prefijo = (val.match(/^[A-Z]{0,2}/)?.[0] || '').slice(0, 2);
      cleanVal = prefijo + val.replace(/\D/g, '').slice(0, 12);
    } else if (key === 'equino_microchip') {
      cleanVal = val.replace(/\D/g, '').slice(0, 15);
    } else if (key === 'equino_visual') {
      cleanVal = 'ES' + val.replace(/^ES/i, '').replace(/\D/g, '').slice(0, 12);
    } else if (key === 'porcino_marca_explotacion') {
      cleanVal = val.replace(/[^A-Z0-9]/g, '').slice(0, 14);
    } else {
      cleanVal = val.slice(0, 32);
    }

    input.value = cleanVal;
    const len = key === 'bovino_fisico' ? cleanVal.replace(/^ES/, '').length : cleanVal.length;
    const counter = document.getElementById('crotal-length-counter');
    if (counter) counter.textContent = formato?.contador ? `${len}/${formato.contador}` : String(len);

    if (!cleanVal) {
      input.style.color = "#888";
    } else if (!formato?.regex || formato.regex.test(cleanVal)) {
      input.style.color = formato ? "var(--c-success)" : "var(--c-warning)";
    } else if (formato.contador && len >= formato.contador) {
      input.style.color = "var(--c-danger)";
    } else {
      input.style.color = "var(--c-warning)";
    }
  },

  _getFormatoCrotalActual() {
    const especieId = Number(document.getElementById('a-especie')?.selectedOptions?.[0]?.dataset?.especieId || 0);
    const tipoId = Number(document.getElementById('a-tipo-crotal-oficial')?.value || 0);
    const asociacion = (this._especieTipoIdentificadorCache || []).find(
      (item) => Number(item.especieId) === especieId && Number(item.tipoIdentificadorId) === tipoId
    );
    const casoIdentificacion = document.getElementById('a-caso-identificacion')?.value || '';
    const requiereCaso = Array.isArray(asociacion?.casos);
    if (requiereCaso && !casoIdentificacion) {
      return {
        key: null,
        formato: null,
        caso: null,
        requiereCaso: true,
        config: {
          placeholder: 'Selecciona el caso de identificación',
          maxLength: 32,
          contador: null,
          ayuda: 'Selecciona el caso de identificación para consultar el formato aplicable.',
        },
      };
    }

    let regla = { formatoKey: asociacion?.formato || null, caso: null };
    if (asociacion && window.ErrorHandler?.resolverReglaCrotal) {
      try {
        regla = window.ErrorHandler.resolverReglaCrotal(asociacion, {
          casoIdentificacion,
          fecha_nacimiento: document.getElementById('a-fecha')?.value || '',
        });
      } catch (error) {
        return {
          key: null,
          formato: null,
          caso: null,
          requiereCaso,
          config: {
            placeholder: error?.details?.field === 'fecha_nacimiento'
              ? 'Indica la fecha de nacimiento'
              : (requiereCaso ? 'Selecciona un caso disponible' : 'Revisa los datos requeridos'),
            maxLength: 32,
            contador: null,
            ayuda: error.message || 'Faltan datos para resolver el formato de identificación.',
          },
        };
      }
    }

    const key = regla.formatoKey || null;
    const original = key ? window.ErrorHandler?.CROTAL_FORMATOS?.[key] : null;
    const config = original
      ? {
          placeholder: regla.caso?.placeholder || original.placeholder || 'Número según formato oficial',
          maxLength: regla.caso?.maxLength || original.maxLength || 32,
          contador: regla.caso?.contador ?? original.contador ?? null,
          ayuda: regla.caso?.ayuda || regla.caso?.descripcion || original.ayuda || original.descripcion,
        }
      : {
          placeholder: regla.caso?.placeholder || 'Número de identificación',
          maxLength: regla.caso?.maxLength || 32,
          contador: regla.caso?.contador ?? null,
          ayuda: regla.caso?.ayuda || regla.caso?.descripcion || 'Formato libre según el identificador seleccionado.',
        };
    return {
      key,
      formato: original ? { ...original, ...config } : null,
      config,
      caso: regla.caso || null,
      requiereCaso,
    };
  },

  _actualizarSelectorCasoIdentificacion() {
    const wrap = document.getElementById('a-caso-identificacion-wrap');
    if (!wrap) return;

    const especieId = Number(document.getElementById('a-especie')?.selectedOptions?.[0]?.dataset?.especieId || 0);
    const tipoId = Number(document.getElementById('a-tipo-crotal-oficial')?.value || 0);
    const asociacion = (this._especieTipoIdentificadorCache || []).find(
      (item) => Number(item.especieId) === especieId && Number(item.tipoIdentificadorId) === tipoId
    );
    if (!Array.isArray(asociacion?.casos)) {
      wrap.style.display = 'none';
      wrap.innerHTML = '';
      return;
    }

    const identity = `${especieId}:${tipoId}`;
    const anterior = document.getElementById('a-caso-identificacion');
    const mismoVinculo = anterior?.dataset?.associationKey === identity;
    let seleccionado = mismoVinculo ? anterior.value : (this._casoIdentificacionInicial || '');
    this._casoIdentificacionInicial = '';
    const escapar = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]);
    const opciones = asociacion.casos.map((caso) => {
      const nombre = caso.nombre || caso.etiqueta || caso.descripcion || caso.id;
      return `<option value="${escapar(caso.id)}" ${String(caso.id) === String(seleccionado) ? 'selected' : ''}>${escapar(nombre).toUpperCase()}</option>`;
    }).join('');
    const validez = asociacion.casos.some((caso) => String(caso.id) === String(seleccionado));
    if (!validez) seleccionado = '';
    wrap.innerHTML = `
      <label class="wizard-label" for="a-caso-identificacion">CASO DE IDENTIFICACIÓN</label>
      <select id="a-caso-identificacion" class="wizard-input font-800" data-association-key="${identity}" onchange="AnimalesView._actualizarAyudaCrotal()">
        <option value="">— SELECCIONA EL CASO —</option>${opciones}
      </select>
      <div id="a-caso-identificacion-hint" class="text-[0.6rem] font-800 uppercase tracking-wide mt-6"></div>`;
    const select = document.getElementById('a-caso-identificacion');
    if (select) {
      select.value = seleccionado;
      select.dataset.associationKey = identity;
    }
    wrap.style.display = 'block';
  },

  _leerContextoCrotalEquino(data = {}) {
    const origen = data.origen_identificacion_equino || {};
    return {
      destinoDeclarado: document.getElementById('a-equino-destino')?.value || '',
      categoriaNacimiento: document.getElementById('a-equino-categoria-nacimiento')?.value || origen.categoriaNacimiento || '',
      regaNacimiento: document.getElementById('a-equino-rega-nacimiento')?.value || origen.regaNacimiento || '',
      regaOrigen: document.getElementById('a-equino-rega-origen')?.value || '',
      regaDestinoMatadero: document.getElementById('a-equino-rega-matadero')?.value || '',
      trasladoDirecto: Boolean(document.getElementById('a-equino-traslado-directo')?.checked),
      fechaNacimiento: document.getElementById('a-fecha')?.value || data.fecha_nacimiento || '',
      fechaPrevistaLlegada: document.getElementById('a-equino-fecha-llegada')?.value || '',
      codigoVisual: document.getElementById('a-crotal')?.value || data.numero_identificacion || '',
      transpondedor: document.getElementById('a-rfid')?.value || data.rfid_codigo || '',
    };
  },

  _actualizarContextoCrotalEquino() {
    const wrap = document.getElementById('a-equino-caso-contexto-wrap');
    if (!wrap) return;
    const especieId = Number(document.getElementById('a-especie')?.selectedOptions?.[0]?.dataset?.especieId || 0);
    const tipoId = Number(document.getElementById('a-tipo-crotal-oficial')?.value || 0);
    const caso = document.getElementById('a-caso-identificacion')?.value || '';
    const visible = especieId === 5 && tipoId === 4 && caso === 'crotal_boton_carne_directo';
    wrap.style.display = visible ? 'block' : 'none';
    if (!visible) {
      wrap.innerHTML = '';
      return;
    }
    if (!document.getElementById('a-equino-destino')) {
      const origen = this._animalContextoEquinoInicial || {};
      const escapar = (valor) => String(valor || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      wrap.innerHTML =
        '<div class="font-900 uppercase mb-8">Condiciones declaradas del caso equino</div>' +
        '<p class="text-[0.6rem] mb-10">Datos declarados para evaluar la excepción. La app no verifica REGA, destino comercial ni autorización.</p>' +
        '<div class="grid grid-cols-2 gap-10">' +
        '<div class="wizard-input-group"><label class="wizard-label" for="a-equino-categoria-nacimiento">CATEGORÍA DE EXPLOTACIÓN DE NACIMIENTO</label><select id="a-equino-categoria-nacimiento" class="wizard-input" onchange="AnimalesView._actualizarAyudaCrotal()"><option value="">SELECCIONA</option><option value="produccion_reproduccion" ' + (origen.categoriaNacimiento === 'produccion_reproduccion' ? 'selected' : '') + '>PRODUCCIÓN-REPRODUCCIÓN</option><option value="pastos" ' + (origen.categoriaNacimiento === 'pastos' ? 'selected' : '') + '>PASTOS</option><option value="silvestre_semisilvestre" ' + (origen.categoriaNacimiento === 'silvestre_semisilvestre' ? 'selected' : '') + '>SILVESTRE / SEMISILVESTRE</option></select></div>' +
        '<div class="wizard-input-group"><label class="wizard-label" for="a-equino-rega-nacimiento">REGA DE NACIMIENTO</label><input id="a-equino-rega-nacimiento" class="wizard-input" maxlength="14" value="' + escapar(origen.regaNacimiento) + '" oninput="this.value=this.value.toUpperCase();AnimalesView._actualizarAyudaCrotal()"></div>' +
        '<div class="wizard-input-group"><label class="wizard-label" for="a-equino-destino">DESTINO DECLARADO</label><select id="a-equino-destino" class="wizard-input" onchange="AnimalesView._actualizarAyudaCrotal()"><option value="">SELECCIONA</option><option value="produccion_carne" ' + (origen.destinoDeclarado === 'produccion_carne' ? 'selected' : '') + '>PRODUCCIÓN DE CARNE</option><option value="otro" ' + (origen.destinoDeclarado === 'otro' ? 'selected' : '') + '>OTRO DESTINO</option></select></div>' +
        '<div class="wizard-input-group"><label class="wizard-label" for="a-equino-rega-origen">REGA DE ORIGEN DEL TRASLADO</label><input id="a-equino-rega-origen" class="wizard-input" maxlength="14" value="' + escapar(origen.regaOrigen) + '" oninput="this.value=this.value.toUpperCase();AnimalesView._actualizarAyudaCrotal()"></div>' +
        '<div class="wizard-input-group"><label class="wizard-label" for="a-equino-rega-matadero">REGA DEL MATADERO</label><input id="a-equino-rega-matadero" class="wizard-input" maxlength="14" value="' + escapar(origen.regaDestinoMatadero) + '" oninput="this.value=this.value.toUpperCase();AnimalesView._actualizarAyudaCrotal()"></div>' +
        '<div class="wizard-input-group"><label class="wizard-label" for="a-equino-fecha-llegada">LLEGADA PREVISTA AL MATADERO</label><input id="a-equino-fecha-llegada" type="date" class="wizard-input" value="' + escapar(origen.fechaPrevistaLlegada) + '" onchange="AnimalesView._actualizarAyudaCrotal()"></div>' +
        '<label class="wizard-input-group flex items-center gap-8"><input id="a-equino-traslado-directo" type="checkbox" ' + (origen.trasladoDirecto ? 'checked' : '') + ' onchange="AnimalesView._actualizarAyudaCrotal()"> TRASLADO DIRECTO DESDE NACIMIENTO A MATADERO</label>' +
        '</div><div id="a-equino-caso-condiciones" class="text-[0.65rem] mt-8"></div>';
      const categoria = document.getElementById('a-equino-categoria-nacimiento');
      if (categoria) categoria.value = origen.categoriaNacimiento || '';
    }
    const contexto = this._leerContextoCrotalEquino();
    const resultado = window.EquineIdentificationRules?.evaluarElegibilidadCrotalBoton(contexto);
    const estado = document.getElementById('a-equino-caso-condiciones');
    if (estado) {
      estado.textContent = resultado?.elegible
        ? 'Condiciones declaradas completas. Confirma los códigos antes de guardar.'
        : (resultado?.condicionesPendientes || ['No se pudo evaluar el caso.']).join(' ');
    }
  },

  _validarTranspondedorCasoEquino(data = {}) {
    if (Number(data.especieId) !== 5 || Number(data.tipoIdentificadorId) !== 4) return null;
    const rules = window.EquineIdentificationRules;
    if (rules?.validarTranspondedorEquino?.(data.rfid_codigo)) return null;
    return 'El caso equino de crotal electrónico de botón requiere un transpondedor ISO 11784 válido de 23 dígitos.';
  },

  async _invalidarContextoCrotalEquino(animalId, registrarCompensacion) {
    const existentes = await window.db.getAllFromIndex('contextos_identificacion', 'animalId', Number(animalId));
    const planes = (existentes || []).filter((item) => item.tipo === 'equino_crotal_boton' && item.estado === 'planificado');
    for (const previo of planes) {
      registrarCompensacion(() => window.db.put('contextos_identificacion', previo));
      await window.db.put('contextos_identificacion', {
        ...previo,
        estado: 'cancelado',
        motivoCancelacion: 'Cambio del tipo de identificación del animal.',
        actualizadoEn: new Date().toISOString(),
      });
    }
  },

  async _guardarContextoCrotalEquino(animalId, data, registrarCompensacion) {
    const contexto = this._leerContextoCrotalEquino(data);
    const finca = await Fincas.getActive().catch(() => null);
    const existentes = await window.db.getAllFromIndex('contextos_identificacion', 'animalId', Number(animalId));
    const previo = (existentes || []).find((item) => item.tipo === 'equino_crotal_boton' && item.estado === 'planificado');
    const registro = {
      ...(previo || {}),
      animalId: Number(animalId),
      fincaId: finca?.id ? Number(finca.id) : null,
      tipo: 'equino_crotal_boton',
      casoIdentificacion: 'crotal_boton_carne_directo',
      estado: 'planificado',
      destinoDeclarado: contexto.destinoDeclarado,
      regaNacimiento: contexto.regaNacimiento.trim().toUpperCase(),
      categoriaNacimiento: contexto.categoriaNacimiento,
      regaOrigen: contexto.regaOrigen.trim().toUpperCase(),
      regaDestinoMatadero: contexto.regaDestinoMatadero.trim().toUpperCase(),
      trasladoDirecto: contexto.trasladoDirecto,
      fechaPrevistaLlegada: contexto.fechaPrevistaLlegada,
      fuente: 'declaracion_local',
      actualizadoEn: new Date().toISOString(),
    };
    if (previo?.id) {
      registrarCompensacion(() => window.db.put('contextos_identificacion', previo));
      await window.db.put('contextos_identificacion', registro);
    } else {
      const id = await window.db.add('contextos_identificacion', registro);
      registrarCompensacion(() => window.db.delete('contextos_identificacion', id));
    }
  },

  _actualizarAyudaCrotal() {
    this._actualizarSelectorCasoIdentificacion();
    this._actualizarContextoCrotalEquino();
    const input = document.getElementById('a-crotal');
    const hint = document.getElementById('crotal-format-hint');
    const counter = document.getElementById('crotal-length-counter');
    if (!input) return;
    const { key, formato, config, caso, requiereCaso } = this._getFormatoCrotalActual();
    input.placeholder = config.placeholder;
    input.maxLength = config.maxLength;
    if (hint) hint.textContent = config.ayuda;
    const casoHint = document.getElementById('a-caso-identificacion-hint');
    if (casoHint) casoHint.textContent = caso?.condiciones || caso?.requisitos || '';
    const rfid = document.getElementById('a-rfid');
    const rfidHint = document.getElementById('a-rfid-hint');
    const requiereRfid = key === 'bovino_electronico_2025' || key === 'equino_visual';
    const admiteLocal = key === 'equino_microchip';
    if (rfid) {
      rfid.required = requiereRfid;
      // Comprobar al guardar sin truncar lecturas pegadas con separadores.
      rfid.placeholder = admiteLocal ? '15 O 23 DÍGITOS' : '23 DÍGITOS ISO 11784';
    }
    if (rfidHint) {
      const formato = admiteLocal ? '15 CIFRAS LOCALES O 23 DÍGITOS ISO 11784' : '23 DÍGITOS ISO 11784';
      const vinculo = requiereRfid || key === 'ovino_caprino_eid' ? ' VINCULADO AL CROTAL VISUAL' : '';
      rfidHint.textContent = `${requiereRfid ? 'OBLIGATORIO' : 'OPCIONAL'}: ${formato}${vinculo}.`;
    }
    if (counter) {
      const len = key === 'bovino_fisico' ? String(input.value || '').replace(/^ES/i, '').replace(/\D/g, '').length : String(input.value || '').length;
      counter.textContent = formato?.contador ? `${len}/${formato.contador}` : (requiereCaso ? 'CASO PENDIENTE' : String(len));
    }
  },

  _construirIdentificacionEstructurada(existing = {}, especieId) {
    let identificadores = Array.isArray(existing.identificadores) ? [...existing.identificadores] : [];
    let documentos = Array.isArray(existing.documentos_identificacion) ? [...existing.documentos_identificacion] : [];
    if (Number(especieId) !== 5) {
      const conservados = {};
      if (Object.hasOwn(existing, "identificadores")) conservados.identificadores = identificadores;
      if (Object.hasOwn(existing, "documentos_identificacion")) conservados.documentos_identificacion = documentos;
      return conservados;
    }
    const archivarIdentificadores = (tipo) => {
      identificadores = identificadores.map((item) => item.tipo === tipo && item.estado !== "historico" ? { ...item, estado: "historico" } : item);
    };
    const archivarDocumentos = (tipo) => {
      documentos = documentos.map((item) => item.tipo === tipo && item.estado !== "historico" ? { ...item, estado: "historico" } : item);
    };
    const obtenerVerificacion = (prefijo, registro = {}) => {
      const leerCampo = (sufijo, propiedad) => {
        const control = document.getElementById(prefijo + sufijo);
        if (!control) return String(registro[propiedad] || "");
        const valor = String(control.value || "").trim();
        return valor || (registro.estado === "vigente" ? String(registro[propiedad] || "") : "");
      };
      const estadoControl = document.getElementById(prefijo + "-estado");
      const estado = estadoControl ? String(estadoControl.value || "pendiente") : (registro.estado || "pendiente");
      const metadatos = {
        verificadoPor: leerCampo("-verificado-por", "verificadoPor"),
        fechaVerificacion: leerCampo("-fecha-verificacion", "fechaVerificacion"),
        referenciaVerificacion: leerCampo("-referencia-verificacion", "referenciaVerificacion"),
      };
      if (estado === "vigente" && registro.estado !== "vigente" && Object.values(metadatos).some((valor) => !valor)) {
        throw new Error("Para marcar el identificador como vigente, indica responsable, fecha y referencia de verificación.");
      }
      return { estado, ...Object.fromEntries(Object.entries(metadatos).filter(([, valor]) => valor)) };
    };
    const ueln = String(document.getElementById("a-ueln")?.value || "").trim().toUpperCase();
    const uelnIndex = identificadores.findIndex((item) => item.tipo === "ueln" && item.estado !== "historico" && item.valor === ueln);
    if (!ueln) archivarIdentificadores("ueln");
    else {
      const verificacion = obtenerVerificacion("a-ueln", uelnIndex >= 0 ? identificadores[uelnIndex] : {});
      if (uelnIndex >= 0) identificadores[uelnIndex] = { ...identificadores[uelnIndex], ...verificacion };
      else {
        archivarIdentificadores("ueln");
        identificadores.push({ tipo: "ueln", valor: ueln, principal: false, ...verificacion });
      }
    }
    const lectura = String(document.getElementById("a-transpondedor-equino")?.value || "").trim();
    const representacion = String(document.getElementById("a-representacion-transpondedor-equino")?.value || "");
    const transpondedorIndex = identificadores.findIndex((item) => item.tipo === "transpondedor_iso" && item.estado !== "historico" && item.valor === lectura && (representacion ? item.representacion === representacion : !item.representacion));
    if (!lectura) archivarIdentificadores("transpondedor_iso");
    else {
      if (!representacion) throw new Error("Indica la representación del transpondedor equino.");
      const verificacion = obtenerVerificacion("a-transpondedor-equino", transpondedorIndex >= 0 ? identificadores[transpondedorIndex] : {});
      if (transpondedorIndex >= 0) identificadores[transpondedorIndex] = { ...identificadores[transpondedorIndex], ...verificacion };
      else {
        archivarIdentificadores("transpondedor_iso");
        identificadores.push({ tipo: "transpondedor_iso", valor: lectura, representacion, principal: false, ...verificacion });
      }
    }
    const numeroDie = String(document.getElementById("a-die-equino")?.value || "").trim().toUpperCase();
    const dieIndex = documentos.findIndex((item) => item.tipo === "DIE" && item.estado !== "historico" && item.numero === numeroDie);
    if (!numeroDie) archivarDocumentos("DIE");
    else {
      const verificacion = obtenerVerificacion("a-die-equino", dieIndex >= 0 ? documentos[dieIndex] : {});
      if (dieIndex >= 0) documentos[dieIndex] = { ...documentos[dieIndex], ...verificacion };
      else {
        archivarDocumentos("DIE");
        documentos.push({ tipo: "DIE", numero: numeroDie, ...verificacion });
      }
    }
    const estructurada = {};
    if (identificadores.length || Object.hasOwn(existing, "identificadores")) estructurada.identificadores = identificadores;
    if (documentos.length || Object.hasOwn(existing, "documentos_identificacion")) estructurada.documentos_identificacion = documentos;
    return estructurada;
  },

  _reiniciarVerificacionEquina(prefijo) {
    const estado = document.getElementById(prefijo + "-estado");
    if (estado) estado.value = "pendiente";
    for (const sufijo of ["-verificado-por", "-fecha-verificacion", "-referencia-verificacion"]) {
      const control = document.getElementById(prefijo + sufijo);
      if (control) control.value = "";
    }
  },

  _onTipoAltaChange(selectEl) {
    const section = document.getElementById('a-procedencia-section');
    if (section) {
      section.style.display = selectEl.value === 'Compra' ? 'block' : 'none';
    }
  },

  _onEspecieChange(selectEl) {
    const CS = window.ComunidadesService;
    const section = document.getElementById('a-dib-section');
    if (section) {
      const requiere = CS ? CS.especieRequiereDIB(selectEl.value) : false;
      section.style.display = requiere ? 'block' : 'none';
    }
    const identificacionEquino = document.getElementById('a-identificacion-equino');
    if (identificacionEquino) {
      identificacionEquino.style.display = Number(selectEl.selectedOptions[0]?.dataset.especieId) === 5 ? 'block' : 'none';
    }
    // Refrescar el catálogo de categorías según la nueva especie
    const catSel = document.getElementById('a-categoria');
    if (catSel && CS && CS.getCategoriasAnimal) {
      const prev = catSel.value;
      const cats = CS.getCategoriasAnimal(selectEl.value);
      catSel.innerHTML = '<option value="">— Sin clasificar —</option>' +
        cats.map((c) => `<option value="${c}" ${prev === c ? 'selected' : ''}>${c}</option>`).join('');
    }
    // Refrescar el catálogo oficial de tipos de crotal según la nueva especie
    // (ver docs/NORMATIVA-CROTAL-ESPECIE.md)
    const tipoCrotalSel = document.getElementById('a-tipo-crotal-oficial');
    const especieId = selectEl.selectedOptions[0]?.dataset.especieId;
    if (tipoCrotalSel && especieId && this._tiposIdentificadorPorEspecieIdCache) {
      const tipos = this._tiposIdentificadorPorEspecieIdCache(especieId);
      tipoCrotalSel.innerHTML = tipos.length
        ? tipos.map((t) => `<option value="${t.id}">${t.nombre.toUpperCase()}</option>`).join('')
        : '<option value="">— Sin tipos definidos —</option>';
    }
    this._actualizarAyudaCrotal();
    // Refrescar el catálogo oficial de razas según la nueva especie
    // (ver docs/NORMATIVA-CROTAL-ESPECIE.md sección "Catálogo de razas")
    const razaSel = document.getElementById('a-raza');
    if (razaSel && especieId && this._razasPorEspecieIdCache) {
      const razasList = this._razasPorEspecieIdCache(especieId);
      this._razasPorNombreCache = razasList;
      razaSel.innerHTML = '<option value="">— SIN RAZA —</option>' +
        razasList.map((r) => `<option value="${r.nombre}">${r.nombre.toUpperCase()}</option>`).join('') +
        '<option value="__otra__">OTRA (ESPECIFICAR)</option>';
      const razaOtra = document.getElementById('a-raza-otra');
      if (razaOtra) { razaOtra.style.display = 'none'; razaOtra.value = ''; }
      const info = document.getElementById('a-raza-info');
      if (info) info.innerHTML = this._razaInfoHTML(null);
    }
  },

  _onRazaChange(selectEl) {
    const otra = document.getElementById('a-raza-otra');
    if (otra) otra.style.display = selectEl.value === '__otra__' ? 'block' : 'none';
    const info = document.getElementById('a-raza-info');
    if (info) {
      const raza = (this._razasPorNombreCache || []).find((r) => r.nombre === selectEl.value);
      info.innerHTML = this._razaInfoHTML(raza);
    }
  },

  // Clasificación oficial FEGA de la raza seleccionada (ver docs/NORMATIVA-CROTAL-ESPECIE.md
  // sección "Catálogo de razas"): 1001 Autóctona, 1002 Autóctona Amenazada (con grado_amenaza),
  // 1003 Integrada en España, 1004 Otras reconocidas.
  _razaInfoHTML(raza) {
    if (!raza) return '';
    const CLASIFICACIONES = {
      1001: { texto: 'RAZA AUTÓCTONA', color: 'var(--c-emerald, #10b981)' },
      1002: { texto: 'RAZA AUTÓCTONA EN PELIGRO DE EXTINCIÓN', color: 'var(--c-red, #ef4444)' },
      1003: { texto: 'RAZA INTEGRADA EN ESPAÑA', color: 'var(--text-aaa, #999)' },
      1004: { texto: 'OTRA RAZA RECONOCIDA', color: 'var(--text-aaa, #999)' },
    };
    const c = CLASIFICACIONES[raza.clasificacion];
    if (!c) return '';
    const grado = raza.clasificacion === 1002 && raza.grado_amenaza ? ` · GRADO DE AMENAZA: ${raza.grado_amenaza.toUpperCase()}` : '';
    return `<span style="color: ${c.color};">${c.texto}${grado}</span>`;
  },

  _onEstadoChange(selectEl) {
    const esBaja = selectEl.value === 'baja';
    const esSalida = esBaja || selectEl.value === 'vendido';
    const motivo = document.getElementById('a-motivo-baja-wrap');
    const fecha = document.getElementById('a-fecha-baja-wrap');
    // El motivo de baja solo aplica a bajas (muerte/sacrificio...); la venta no lo usa.
    if (motivo) motivo.style.display = esBaja ? 'block' : 'none';
    // La fecha se captura tanto en venta (fecha de salida) como en baja, para el libro de registro.
    if (fecha) fecha.style.display = esSalida ? 'block' : 'none';
  },

  /** Guarda de salida compartida con el header-back y el botón físico Android (ver App.setExitGuard). */
  async _confirmSalirSinGuardar() {
    if (this._animalGuardado) return true;
    return await Confirm.confirm("Salir sin guardar", "¿Cerrar sin guardar datos?", false);
  },

  async _salirRegistro() {
    if (!(await this._confirmSalirSinGuardar())) return;
    App.clearExitGuard();
    location.hash = "#/animales";
  },

  async _eliminarAnimal(id) {
    const motivo = await Confirm.prompt("Motivo de anulación", "Introduce el motivo (obligatorio):", "rectificacion_censo");
    if (!motivo) {
      App.toastError("Debes indicar un motivo de anulación.");
      return;
    }
    if (!await Confirm.confirm("Anular Animal", "¿Anular ficha del animal? Se conservará histórico para auditoría.", true)) return;
    try {
      const result = await Animales.delete(id, motivo.trim());
      if (!result || typeof result !== "object" || result.anulado !== true) {
        this._lastAuditWarning = null;
        App.toastError("No se ha podido confirmar la anulación del animal. Vuelve a consultar la ficha.");
        return;
      }

      const audit = result.audit && typeof result.audit === "object" ? result.audit : null;
      const anulacionOk = Boolean(
        audit &&
        audit.anulacion &&
        typeof audit.anulacion === "object" &&
        audit.anulacion.success === true
      );
      const historicoRequerido = Boolean(
        audit &&
        audit.historico !== null &&
        audit.historico !== undefined
      );
      const historicoOk = !historicoRequerido || Boolean(
        typeof audit.historico === "object" &&
        audit.historico.success === true
      );
      const falloAnulacion = !anulacionOk;
      const falloHistorico = !historicoOk;

      if (falloAnulacion && falloHistorico) {
        const aviso = "Baja lógica aplicada, pero no se pudo persistir la auditoría de anulación ni la de conservación histórica.";
        this._lastAuditWarning = aviso;
        App.toast(aviso, "warning", 6000);
      } else if (falloAnulacion) {
        const aviso = "Baja lógica aplicada, pero la auditoría de anulación no pudo persistirse.";
        this._lastAuditWarning = aviso;
        App.toast(aviso, "warning", 6000);
      } else if (falloHistorico) {
        const aviso = "Baja lógica aplicada, pero la auditoría de conservación histórica no pudo persistirse.";
        this._lastAuditWarning = aviso;
        App.toast(aviso, "warning", 6000);
      } else {
        this._lastAuditWarning = null;
        App.toast("Animal anulado", "success");
      }
      location.hash = "#/animales";
    } catch (e) {
      App.toastError(e.message);
    }
  },
};

window.AnimalesView = AnimalesView;





