/**
 * ManualPDF: exporta un manual a PDF y lo guarda o comparte.
 * Vive fuera de ManualesView porque Desktop tiene su propio visor: así las dos
 * aplicaciones usan el mismo código y un arreglo aquí llega a ambas.
 */
const ManualPDF = {
  /** Ancho de maquetación en píxeles: el de un A4 con los márgenes del PDF. */
  ANCHO: 794,

  /** Lee un archivo de la app; en Android, si fetch falla, desde los assets del APK. */
  async _leer(ruta) {
    try {
      const resp = await fetch(ruta);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return await resp.text();
    } catch (e) {
      const fsPlugin = window.Capacitor?.Plugins?.Filesystem;
      if (!fsPlugin) throw new Error('No se pudo cargar ' + ruta + ': ' + e.message);
      return (await fsPlugin.readFile({ path: ruta, directory: 'ASSETS', encoding: 'utf8' })).data;
    }
  },

  /**
   * Monta el manual en un iframe propio, con sus hojas de estilo y sin sus scripts.
   * Dentro de la página de la app heredaba los estilos de esta: títulos negros sobre
   * negro en móvil y, en escritorio, colores que html2canvas no sabe interpretar.
   */
  async _prepararMarco(archivo) {
    const base = new URL(archivo, document.baseURI).href;
    const doc = new DOMParser().parseFromString(await ManualPDF._leer(archivo), 'text/html');
    doc.querySelectorAll('script, base').forEach(e => e.remove());
    for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) {
      const url = new URL(link.getAttribute('href'), base);
      const estilo = doc.createElement('style');
      if (url.origin === location.origin) {
        const raiz = new URL('.', document.baseURI).href;
        estilo.textContent = ManualPDF._aPapel(await ManualPDF._leer(url.href.replace(raiz, '')));
      }
      link.replaceWith(estilo);
    }
    doc.querySelectorAll('img').forEach(img => {
      img.setAttribute('src', new URL(img.getAttribute('src'), base).href);
      img.removeAttribute('loading');
    });
    const papel = doc.createElement('style');
    papel.textContent = 'html,body{background:#fff!important;margin:0!important}' +
      'img{max-width:100%!important;height:auto!important}' +
      // Con la captura puesta sobran el hueco de proporción fija y sus rótulos.
      '.screenshot-placeholder:has(img){aspect-ratio:auto!important}' +
      '.screenshot-placeholder:has(img) span,.screenshot-placeholder:has(img)::before{display:none!important}' +
      '*,*::before,*::after{animation:none!important;transition:none!important}';
    doc.head.append(papel);

    const marco = document.createElement('iframe');
    marco.setAttribute('aria-hidden', 'true');
    marco.style.cssText = `position:fixed; left:0; top:0; width:${ManualPDF.ANCHO}px; height:1123px; border:0; z-index:-1;`;
    marco.srcdoc = '<!DOCTYPE html>' + doc.documentElement.outerHTML;
    await new Promise((ok, mal) => { marco.onload = ok; marco.onerror = mal; document.body.appendChild(marco); });
    try {
      const interno = marco.contentDocument;
      if (interno.body.innerText.trim().length < 50) throw new Error('El contenido del manual está vacío');
      await new Promise((ok, mal) => {
        const s = interno.createElement('script');
        s.src = new URL('js/vendor/html2pdf.bundle.min.js', document.baseURI).href;
        s.onload = ok; s.onerror = () => mal(new Error('La librería de PDF no está disponible'));
        interno.head.append(s);
      });
      // Una captura que falta no debe impedir el PDF.
      await Promise.all([...interno.images].map(img => img.decode().catch(() => {})));
      await interno.fonts.ready;
      ManualPDF._coloresCompatibles(marco.contentWindow);
      return marco;
    } catch (e) {
      marco.remove();
      throw e;
    }
  },

  /** El PDF se imprime: siempre con el tema claro del manual, use el que use el equipo. */
  _aPapel(css) {
    return css
      .replace(/\(\s*prefers-color-scheme:\s*dark\s*\)/g, '(width < 0px)')
      .replace(/\(\s*prefers-color-scheme:\s*light\s*\)/g, '(width >= 0px)');
  },

  /** Pasa a rgba() los colores calculados que html2canvas no interpreta (color-mix, oklch…). */
  _coloresCompatibles(ventana) {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const moderno = /\b(?:color|oklab|oklch|lab|lch)\((?:[^()]|\([^()]*\))*\)/g;
    const aRgba = color => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
    };
    const reglas = [];
    ventana.document.querySelectorAll('html, body, body *').forEach((el, i) => {
      for (const pseudo of ['', '::before', '::after']) {
        const calculado = ventana.getComputedStyle(el, pseudo || null);
        if (pseudo && calculado.content === 'none') continue;
        const cambios = [];
        for (const prop of calculado) {
          const valor = calculado.getPropertyValue(prop);
          if (valor.includes('(') && valor.search(moderno) >= 0) cambios.push(`${prop}:${valor.replace(moderno, aRgba)}!important`);
        }
        if (cambios.length) {
          el.dataset.pdf = i;
          reglas.push(`[data-pdf="${i}"]${pseudo}{${cambios.join(';')}}`);
        }
      }
    });
    const estilo = ventana.document.createElement('style');
    estilo.textContent = reglas.join('\n');
    ventana.document.head.append(estilo);
  },

  async exportar(archivo, titulo) {
    let loader, marco;
    try {
      loader = document.createElement('div');
      loader.id = 'pdf-loader-overlay';
      loader.style.cssText = `
        position:fixed; top:0; left:0; right:0; bottom:0; z-index:100000;
        background:rgba(0,0,0,0.85); display:flex; flex-direction:column;
        align-items:center; justify-content:center; color:#fff; font-family:sans-serif;
      `;
      loader.innerHTML = `
        <div class="pdf-loader">
          <div class="pdf-loader-icon" style="color:var(--p-gold); margin-bottom:15px; transform:scale(2);">${Icons.documento()}</div>
          <div class="pdf-loader-title">Generando PDF</div>
          <div class="pdf-loader-desc">${titulo}</div>
          <div class="pdf-loader-bar">
            <div id="pdf-progress-bar" class="pdf-loader-fill"></div>
          </div>
          <div id="pdf-progress-text" class="pdf-loader-status">PROCESANDO...</div>
        </div>
        
      `;
      document.body.appendChild(loader);

      const updateProgress = (pct, text) => {
        const bar = loader.querySelector('#pdf-progress-bar');
        const txt = loader.querySelector('#pdf-progress-text');
        if (bar) bar.style.width = pct + '%';
        if (txt) txt.textContent = text.toUpperCase();
      };

      updateProgress(20, 'Cargando manual...');
      marco = await ManualPDF._prepararMarco(archivo);

      updateProgress(60, 'Generando PDF...');
      const ventana = marco.contentWindow;
      const opt = {
        margin:       [10, 8, 10, 8],
        filename:     titulo.replace(/[^a-zA-Z0-9áéíóúüÁÉÍÓÚÜñÑ\s-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf',
        image:        { type: 'jpeg', quality: 0.92 },
        html2canvas:  { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff', windowWidth: ManualPDF.ANCHO },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak:    { mode: ['css', 'legacy'], avoid: ['.screenshot-placeholder', 'figure', '.module-card', 'li', 'tr', 'h1', 'h2', 'h3'] }
      };

      // Las opciones se recrean dentro del marco: html2pdf comprueba `instanceof Array` con su propio Array.
      const pdfBlob = await ventana.html2pdf().set(ventana.JSON.parse(JSON.stringify(opt))).from(ventana.document.body).output('blob');

      // Verify PDF has content
      if (!pdfBlob || pdfBlob.size < 1000) {
        throw new Error('El PDF generado está vacío o corrupto');
      }

      updateProgress(100, '¡Listo!');
      await new Promise(r => setTimeout(r, 400));
      await ManualPDF._compartir(pdfBlob, opt.filename, titulo);
    } catch (e) {
      console.error('[PDF] Error:', e);
      App.toastError('Error al generar PDF: ' + e.message);
    } finally {
      if (marco) marco.remove();
      if (loader) loader.remove();
    }
  },

  /** Comparte/guarda el PDF generado. En Capacitor usa Filesystem(CACHE)+Share (las descargas de navegador no funcionan en el WebView). */
  async _compartir(blob, fileName, titulo) {
    // 1) Capacitor nativo: escribir en CACHE y compartir (no requiere permisos)
    try {
      const cap = window.Capacitor;
      const fsPlugin = cap?.Plugins?.Filesystem;
      const sharePlugin = cap?.Plugins?.Share;
      if (fsPlugin && sharePlugin) {
        const dataUri = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
        const result = await fsPlugin.writeFile({ path: fileName, data: dataUri.split(',')[1], directory: 'CACHE' });
        await sharePlugin.share({ title: titulo, text: titulo, url: result.uri, files: [result.uri], dialogTitle: 'Compartir ' + titulo });
        App.toast('PDF listo para compartir', 'success');
        return;
      }
    } catch (e) { console.warn('[Manual Share] falló:', e?.message || e); }
    // 2) File System Access API (escritorio) — selector de carpeta local
    try {
      if (window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({
          suggestedName: fileName,
          types: [{ description: 'Archivo', accept: { 'application/pdf': ['.pdf'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        App.toast('PDF guardado', 'success');
        return;
      }
    } catch (e) { if (e.name === 'AbortError') return; console.warn('[showSaveFilePicker]', e?.message || e); }

    // 3) navigator.share (Web/PWA móvil) — OMITIR en escritorio/Tauri
    try {
      if (navigator.share && !(window.__TAURI__ || window.__TAURI_IPC__)) {
        const file = new File([blob], fileName, { type: 'application/pdf' });
        await navigator.share({ title: titulo, files: [file] });
        return;
      }
    } catch (e) { if (e.name === 'AbortError') return; }
    // 4) Fallback: descarga directa (navegador de escritorio)
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = fileName; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
    App.toast('PDF descargado', 'success');
  },
};

window.ManualPDF = ManualPDF;
