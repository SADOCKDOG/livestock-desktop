/**
 * Buscador global del banner superior (piel ERP escritorio).
 * Filtra animales de la finca activa por crotal, CNI, nombre, chip o
 * identificadores extendidos, con desplegable accesible y navegacion por teclado.
 */
(function (root) {
  'use strict';

  function normalizarTexto(valor) {
    return String(valor || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function escaparHtml(valor) {
    return String(valor == null ? '' : valor)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function extraerIdentificadores(animal) {
    const lista = [];
    if (!animal || typeof animal !== 'object') return lista;
    ['numero_identificacion', 'crotal', 'cni', 'chip', 'transpondedor', 'ueln'].forEach((campo) => {
      if (animal[campo]) lista.push(String(animal[campo]));
    });
    if (Array.isArray(animal.identificadores)) {
      animal.identificadores.forEach((idObj) => {
        if (!idObj || typeof idObj !== 'object') return;
        if (idObj.valor) lista.push(String(idObj.valor));
        if (idObj.valorLeido) lista.push(String(idObj.valorLeido));
      });
    }
    return lista;
  }

  function puntuarCoincidencia(animal, terminoNorm) {
    const ids = extraerIdentificadores(animal).map(normalizarTexto).filter(Boolean);
    for (const id of ids) {
      if (id === terminoNorm) return 100;
    }
    for (const id of ids) {
      if (id.startsWith(terminoNorm)) return 80;
    }
    for (const id of ids) {
      if (id.includes(terminoNorm)) return 60;
    }
    const nombre = normalizarTexto(animal.nombre);
    if (nombre && nombre.startsWith(terminoNorm)) return 50;
    if (nombre && nombre.includes(terminoNorm)) return 35;
    const raza = normalizarTexto(animal.raza);
    if (raza && raza.includes(terminoNorm)) return 20;
    return 0;
  }

  function buscarAnimales(animales, termino, opciones) {
    const opts = opciones || {};
    const fincaActivaId = opts.fincaActivaId != null ? String(opts.fincaActivaId) : null;
    const limite = typeof opts.limit === 'number' && opts.limit > 0 ? opts.limit : 8;
    const minChars = typeof opts.minChars === 'number' ? opts.minChars : 2;
    const terminoNorm = normalizarTexto(termino);

    if (!terminoNorm || terminoNorm.length < minChars) {
      return { enFinca: [], totalEnFinca: 0, enOtrasFincas: 0, termino: String(termino || '').trim() };
    }

    const coincidenciasFinca = [];
    let enOtrasFincas = 0;

    (animales || []).forEach((animal) => {
      if (!animal || animal.anulado === true) return;
      const score = puntuarCoincidencia(animal, terminoNorm);
      if (score <= 0) return;

      const animalFinca = animal.fincaId != null ? String(animal.fincaId) : null;
      if (fincaActivaId !== null && animalFinca !== null && animalFinca !== fincaActivaId) {
        enOtrasFincas += 1;
        return;
      }
      coincidenciasFinca.push({ animal, score });
    });

    coincidenciasFinca.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const idA = String(a.animal.numero_identificacion || a.animal.crotal || a.animal.nombre || '');
      const idB = String(b.animal.numero_identificacion || b.animal.crotal || b.animal.nombre || '');
      return idA.localeCompare(idB);
    });

    return {
      enFinca: coincidenciasFinca.slice(0, limite).map((item) => item.animal),
      totalEnFinca: coincidenciasFinca.length,
      enOtrasFincas,
      termino: String(termino || '').trim(),
    };
  }

  function etiquetaPrincipal(animal) {
    return String(
      animal.numero_identificacion ||
      animal.crotal ||
      animal.cni ||
      animal.chip ||
      animal.nombre ||
      ('ID #' + animal.id)
    );
  }

  function etiquetaSecundaria(animal) {
    const partes = [];
    const principal = etiquetaPrincipal(animal);
    if (animal.nombre && String(animal.nombre) !== principal) partes.push(String(animal.nombre));
    if (animal.especie) partes.push(String(animal.especie));
    if (animal.raza) partes.push(String(animal.raza));
    if (animal.estado) partes.push(String(animal.estado).toUpperCase());
    return partes.join(' · ');
  }

  const HeaderSearch = {
    _iniciado: false,
    _timer: null,
    _resultados: [],
    _ultimoTotal: 0,
    _ultimoTermino: '',
    _indiceActivo: -1,

    buscarAnimales,
    normalizarTexto,
    escaparHtml,

    init() {
      if (this._iniciado || typeof document === 'undefined') return;
      const input = document.getElementById('header-search-input');
      const panel = document.getElementById('header-search-results');
      if (!input || !panel) return;
      this._iniciado = true;

      input.addEventListener('input', () => {
        clearTimeout(this._timer);
        const valor = (input.value || '').trim();
        if (valor.length < 2) {
          this.cerrar();
          return;
        }
        this._timer = setTimeout(() => {
          this.buscar(valor);
        }, 140);
      });

      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowDown') {
          if (this._resultados.length > 0) {
            ev.preventDefault();
            this.navegar(1);
          }
        } else if (ev.key === 'ArrowUp') {
          if (this._resultados.length > 0) {
            ev.preventDefault();
            this.navegar(-1);
          }
        } else if (ev.key === 'Escape') {
          if (!panel.hidden) {
            ev.preventDefault();
            this.cerrar();
          }
        }
      });

      panel.addEventListener('mousedown', (ev) => {
        const item = ev.target && ev.target.closest ? ev.target.closest('[data-animal-id]') : null;
        if (item) {
          ev.preventDefault();
          this.abrirAnimal(item.getAttribute('data-animal-id'));
          return;
        }
        const verTodos = ev.target && ev.target.closest ? ev.target.closest('[data-action="ver-todos"]') : null;
        if (verTodos) {
          ev.preventDefault();
          this.abrirListaFiltrada(this._ultimoTermino);
        }
      });

      document.addEventListener('click', (ev) => {
        const box = document.getElementById('header-search');
        if (box && !box.contains(ev.target)) {
          this.cerrar();
        }
      });
    },

    async _cargarAnimalesYFinca() {
      let fincaActivaId = null;
      if (root.Fincas && typeof root.Fincas.getActiva === 'function') {
        try {
          const activa = await root.Fincas.getActiva();
          if (activa && activa.id != null) fincaActivaId = activa.id;
        } catch (e) { /* sin finca activa */ }
      }
      let todos = [];
      if (root.db && typeof root.db.getAll === 'function') {
        todos = await root.db.getAll('animales').catch(() => []);
      } else if (root.Animales && typeof root.Animales.list === 'function') {
        todos = await root.Animales.list().catch(() => []);
      }
      return { todos: todos || [], fincaActivaId };
    },

    async buscar(termino) {
      const input = document.getElementById('header-search-input');
      const panel = document.getElementById('header-search-results');
      if (!input || !panel) return;

      const texto = String(termino != null ? termino : input.value || '').trim();
      if (texto.length < 2) {
        this.cerrar();
        return;
      }

      const { todos, fincaActivaId } = await this._cargarAnimalesYFinca();
      const res = buscarAnimales(todos, texto, { fincaActivaId, limit: 8, minChars: 2 });

      this._resultados = res.enFinca;
      this._ultimoTotal = res.totalEnFinca;
      this._ultimoTermino = res.termino;
      this._indiceActivo = res.enFinca.length > 0 ? 0 : -1;

      this._renderPanel(res);
    },

    _renderPanel(res) {
      const input = document.getElementById('header-search-input');
      const panel = document.getElementById('header-search-results');
      if (!input || !panel) return;

      if (res.enFinca.length === 0) {
        const extra = res.enOtrasFincas > 0
          ? `<div class="header-search-sub">Hay ${res.enOtrasFincas} coincidencia(s) en otra explotación.</div>`
          : '';
        panel.innerHTML = `<div class="header-search-empty">Sin coincidencias en la finca activa para «${escaparHtml(res.termino)}».${extra}</div>`;
      } else {
        const filas = res.enFinca.map((animal, idx) => {
          const activeClass = idx === this._indiceActivo ? ' is-active' : '';
          const idAttr = `header-search-opt-${idx}`;
          const principal = escaparHtml(etiquetaPrincipal(animal));
          const secundaria = escaparHtml(etiquetaSecundaria(animal));
          return `
            <button type="button" id="${idAttr}" role="option" aria-selected="${idx === this._indiceActivo ? 'true' : 'false'}"
                    class="header-search-item${activeClass}" data-animal-id="${escaparHtml(animal.id)}">
              <span class="header-search-id">${principal}</span>
              <span class="header-search-meta">${secundaria}</span>
            </button>
          `;
        }).join('');

        const footer = res.totalEnFinca > 1
          ? `<button type="button" class="header-search-footer" data-action="ver-todos">Ver los ${res.totalEnFinca} resultados en Animales ➔</button>`
          : '';
        panel.innerHTML = filas + footer;
      }

      panel.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      this._syncActiveDescendant();
    },

    navegar(delta) {
      if (this._resultados.length === 0) return;
      const total = this._resultados.length;
      this._indiceActivo = (this._indiceActivo + delta + total) % total;
      const panel = document.getElementById('header-search-results');
      if (!panel) return;
      const opciones = panel.querySelectorAll('.header-search-item');
      opciones.forEach((el, idx) => {
        const activo = idx === this._indiceActivo;
        el.classList.toggle('is-active', activo);
        el.setAttribute('aria-selected', activo ? 'true' : 'false');
        if (activo && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ block: 'nearest' });
        }
      });
      this._syncActiveDescendant();
    },

    _syncActiveDescendant() {
      const input = document.getElementById('header-search-input');
      if (!input) return;
      if (this._indiceActivo >= 0 && this._indiceActivo < this._resultados.length) {
        input.setAttribute('aria-activedescendant', `header-search-opt-${this._indiceActivo}`);
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    },

    async confirmar() {
      const input = document.getElementById('header-search-input');
      if (!input) return;
      const term = (input.value || '').trim();
      if (!term) return;

      const panel = document.getElementById('header-search-results');
      const panelAbierto = panel && !panel.hidden && this._ultimoTermino === term;

      if (!panelAbierto) {
        const { todos, fincaActivaId } = await this._cargarAnimalesYFinca();
        const res = buscarAnimales(todos, term, { fincaActivaId, limit: 8, minChars: 1 });
        if (res.totalEnFinca === 1) {
          this.abrirAnimal(res.enFinca[0].id);
          return;
        }
        if (res.totalEnFinca > 1) {
          this.abrirListaFiltrada(term);
          return;
        }
        const msg = res.enOtrasFincas > 0
          ? `Sin coincidencias en la finca activa (${res.enOtrasFincas} en otra explotación).`
          : `Sin coincidencias para «${term}».`;
        if (root.App && typeof root.App.toast === 'function') root.App.toast(msg, 'info');
        this.cerrar();
        return;
      }

      if (this._indiceActivo >= 0 && this._resultados[this._indiceActivo]) {
        this.abrirAnimal(this._resultados[this._indiceActivo].id);
      } else if (this._ultimoTotal > 1) {
        this.abrirListaFiltrada(term);
      }
    },

    abrirAnimal(animalId) {
      if (!animalId) return;
      const input = document.getElementById('header-search-input');
      this.cerrar();
      if (input) {
        input.value = '';
        input.blur();
      }
      root.location.hash = '#/animal?id=' + encodeURIComponent(animalId);
    },

    abrirListaFiltrada(termino) {
      const term = String(termino || '').trim();
      const input = document.getElementById('header-search-input');
      this.cerrar();
      if (input) input.blur();
      root.location.hash = '#/ganaderia?tab=animales';

      if (!term) return;
      let intentos = 0;
      const aplicar = () => {
        const campo = document.getElementById('search-animales');
        if (campo && root.AnimalesView && typeof root.AnimalesView._filtrar === 'function') {
          campo.value = term;
          root.AnimalesView._filtrar(term);
          return;
        }
        if (++intentos < 15) setTimeout(aplicar, 80);
      };
      setTimeout(aplicar, 80);
    },

    cerrar() {
      const input = document.getElementById('header-search-input');
      const panel = document.getElementById('header-search-results');
      if (panel) {
        panel.hidden = true;
        panel.innerHTML = '';
      }
      if (input) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
      this._resultados = [];
      this._ultimoTotal = 0;
      this._indiceActivo = -1;
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HeaderSearch;
  }
  if (root) {
    root.HeaderSearch = HeaderSearch;
  }
})(typeof window !== 'undefined' ? window : globalThis);
