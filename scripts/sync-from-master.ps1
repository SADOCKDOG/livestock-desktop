# Sync the web frontend from the master repo (LIVESTOCK-MANAGER) into frontend/.
# Only the static web app is copied; Android/Capacitor/agent artifacts are excluded.
# The master repo is treated as read-only (source of truth for the frontend).
#
# IMPORTANTE (capa ERP desktop): los archivos listados en $preservedList son
# PROPIOS de este repo (rediseño ERP, config Free/Premium generada en build).
# El sync NUNCA los borra ni los sobrescribe. Si el maestro cambia alguno de esos
# archivos (p.ej. views/animales-view.js), hay que fusionar a mano: el sync lo
# anuncia con "preservado (desktop)" para que sepas que debes revisar el diff.

param(
    # Escapatoria consciente: sincroniza aunque el maestro este en otra rama.
    # Pensado para casos puntuales; el aviso sigue saliendo.
    [switch]$PermitirCualquierRama,
    [string]$RutaMaestro = $env:LIVESTOCK_MASTER_PATH,
    [string]$CommitMaestro = $env:LIVESTOCK_MASTER_COMMIT
)

$ErrorActionPreference = 'Stop'

# $PSScriptRoot = <repo>\scripts -> la raiz del repo es el padre
$repoRoot = Split-Path -Parent $PSScriptRoot
# Join-Path anidado: compatible con Windows PowerShell 5.1 y PowerShell 7+
if (-not $RutaMaestro) {
    $RutaMaestro = Join-Path (Join-Path $repoRoot '..') 'LIVESTOCK-MANAGER'
}
$masterPath = Resolve-Path -LiteralPath $RutaMaestro -ErrorAction SilentlyContinue

if (-not $masterPath) {
    Write-Error "No se encontro el repo maestro en $RutaMaestro. Puedes indicar su worktree con -RutaMaestro."
    exit 1
}

$src = $masterPath.Path
$dst = Join-Path $repoRoot 'frontend'

# --- Guarda de rama del maestro ---------------------------------------------
# El maestro tiene varias ramas vivas a la vez (master, desktop-mvp, ramas de
# trabajo paradas). Si el checkout hermano se queda en cualquiera de ellas, este
# script sincroniza desde ahi sin avisar y el error no se nota hasta que algo se
# rompe mucho despues. Se aborta salvo que la rama sea una de las previstas.
$ramasPermitidas = @('master', 'desktop-mvp')
# Rama canonica: es la rama por defecto del maestro en GitHub y donde vive el
# trabajo. desktop-mvp se sigue aceptando por compatibilidad, pero es una
# historia distinta y va por detras, asi que NO se sugiere en los avisos.
$ramaCanonica = 'master'
$ramaMaestro = (& git -C $src rev-parse --abbrev-ref HEAD 2>$null)

if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($ramaMaestro)) {
    Write-Error "No se pudo leer la rama de $src. Comprueba que es un repositorio git."
    exit 1
}

$ramaMaestro = $ramaMaestro.Trim()

$revision = & git -C $src rev-parse --verify HEAD
if ($LASTEXITCODE -ne 0) { throw 'No se pudo determinar el commit del maestro.' }
if ($CommitMaestro) {
    if ($CommitMaestro -notmatch '^[a-fA-F0-9]{40}$' -or $revision -ne $CommitMaestro) {
        throw "El HEAD del maestro ($revision) no coincide con el SHA completo solicitado ($CommitMaestro)."
    }
    $cambios = & git -C $src status --porcelain --untracked-files=normal
    if ($LASTEXITCODE -ne 0 -or $cambios) {
        throw 'El worktree del maestro seleccionado para esta revision debe estar limpio.'
    }
}

if ($ramasPermitidas -notcontains $ramaMaestro -and -not $PermitirCualquierRama -and -not $CommitMaestro) {
    Write-Host ""
    Write-Host "  SYNC ABORTADO" -ForegroundColor Red
    Write-Host "  El maestro esta en la rama '$ramaMaestro', que no es una fuente valida." -ForegroundColor Yellow
    Write-Host "  Ramas permitidas: $($ramasPermitidas -join ', ')"
    Write-Host ""
    Write-Host "  Sincronizar desde otra rama traeria trabajo a medias sin avisar."
    Write-Host "  Deja el maestro en la rama correcta y repite:"
    Write-Host "      git -C `"$src`" checkout $ramaCanonica" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "  Si de verdad quieres sincronizar desde '$ramaMaestro', usa -PermitirCualquierRama."
    Write-Host ""
    exit 1
}

if ($CommitMaestro) {
    Write-Host "  Maestro fijado a $revision ($ramaMaestro)." -ForegroundColor DarkGray
} elseif ($ramasPermitidas -notcontains $ramaMaestro) {
    Write-Host "  AVISO: sincronizando desde '$ramaMaestro' por -PermitirCualquierRama." -ForegroundColor Yellow
} else {
    Write-Host "  Maestro en la rama '$ramaMaestro'." -ForegroundColor DarkGray
}

# --- Guarda de retroceso ----------------------------------------------------
# Estar en una rama permitida NO basta: si el checkout del maestro se quedo
# atras (rama de trabajo parada, o desktop-mvp sincronizada hace semanas), el
# sync copia contenido viejo sobre frontend/ y BORRA trabajo que solo existe en
# la version nueva.
#
# Se comprueba SIEMPRE contra la rama canonica, tambien con
# -PermitirCualquierRama: esa bandera existe justo para forzar el sync, que es
# el caso en el que mas facil es cargarse frontend/ sin querer. Comparar contra
# el remoto de la rama actual no vale: una rama de trabajo puede estar al dia
# con su propio remoto y aun asi ir varios commits por detras de master
# (lm-port: 0 por detras de su rama, 5 por detras de origin/master). Sin bandera
# se aborta; con la bandera se avisa y se pide confirmacion explicita.
$refRemota = "origin/$ramaCanonica"
$detras = (& git -C $src rev-list --count "HEAD..$refRemota" 2>$null)

if ($LASTEXITCODE -ne 0) {
    Write-Warning "No se pudo comprobar si el maestro esta al dia con $refRemota."
} elseif ([int]$detras -gt 0) {
    Write-Host ""
    Write-Host "  ATENCION: el maestro esta $detras commits por detras de $refRemota" -ForegroundColor Yellow
    Write-Host "  Sincronizar copiaria trabajo viejo sobre frontend/ y borraria" -ForegroundColor Yellow
    Write-Host "  lo que solo existe en la version nueva." -ForegroundColor Yellow
    Write-Host "  Actualiza el maestro y repite:"
    Write-Host "      git -C `"$src`" pull --ff-only" -ForegroundColor Cyan

    if ($PermitirCualquierRama) {
        Write-Host ""
        Write-Host "  Continua por -PermitirCualquierRama, pero se pierde ese trabajo." -ForegroundColor Red
        $respuesta = Read-Host "  Escribe 'continuar' para seguir adelante"
        if ($respuesta.Trim().ToLowerInvariant() -ne 'continuar') {
            Write-Host "  Sync cancelado." -ForegroundColor DarkGray
            exit 1
        }
        Write-Host "  Continuando bajo tu responsabilidad." -ForegroundColor DarkGray
    } else {
        Write-Host ""
        Write-Host "  SYNC ABORTADO" -ForegroundColor Red
        Write-Host ""
        exit 1
    }
    Write-Host ""
} else {
    Write-Host "  Maestro al dia con $refRemota." -ForegroundColor DarkGray
}

# --- Archivos propios del desktop (rutas relativas a frontend/) --------------
$preservedList = @(
    'index.html',                    # Sidebar ERP, links css/js ERP, chrome desktop
    'js\boot',                      # Scripts de arranque extraidos de index.html por la CSP (no existen en el maestro: sin esto, Prune-Tree los borraria)
    'js\app-version.js',            # Version del paquete MSIX, distinta de la de Android del maestro
    'js\mode-config.js',             # Generado por build:pago / build:demo
    # 'js\erp-data-table.js',          # UNIFICADO en el maestro: delega el CSV en ExportService.descargar (selector de carpeta + toast) y hereda estado entre repintados; la copia preservada de desktop hacia descarga blob silenciosa
    'js\icons-desktop.js',           # Iconos extra desktop: chevronArriba, sortNeutral
    'js\app.js',                     # Handlers sidebar ERP (_setupSidebar, etc.)
    'js\guide-manager.js',           # Motor de guías: remap carrusel→sidebar (preserva targets ocultos)
    'js\module-colors.js',           # Mapa de colores ERP (sin neon)
    'js\purchase-manager.js',       # Emite 'premiumChanged' para el indicador Free/Premium del sidebar
    'js\services\soporte-store.js', # Módulo nuevo: Store ID key y revalidacion de soporte Windows
    # --- Portados al maestro en PR #173 (licencia/correo) y completados en
    #     LIVESTOCK-MANAGER#179 (avisos de cambio de estado, GastosView.render(options),
    #     deep-link de informes, showSaveFilePicker). Verificado 17 oct 2026: las copias
    #     de desktop y del maestro son idénticas → el sync las trae desde el maestro. ---
    # 'js\soporte-panel.js',           # UNIFICADO en el maestro (PR #179): avisarCambiosDeEstado + badge «Estado actualizado»
    # 'js\services\support-api.js',    # UNIFICADO en el maestro (PR #179): estados vistos por ticket (marcarEstadoVisto/tieneEstadoNuevo)
    # 'js\views\explotacion-view.js',  # UNIFICADO en el maestro (PR #179): GastosView.render(options) + enlaces #/informes?cat=…
    # 'js\views\importar-zonas-view.js', # UNIFICADO en el maestro (PR #178): botón «Manual Exportación PDF SIGPAC» en lugar de la guía rápida; la razón del preserve (_actualizarBotonGuardar sin omitidas) ya estaba en ambos
    # 'js\views\rebanos-view.js',    # UNIFICADA: idéntica en los dos repos (16 dic 2026). Antes: zonaId numérico coherente con zonaActual (solo desktop) + huecos de acciones
    # 'js\views\animales-view.js',     # UNIFICADA en el maestro (fase 3 lote 9): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable; nav móvil preservada (sin fab-container, usa CTA cabecera)
    # 'js\views\compradores-view.js', # UNIFICADA en el maestro (fase 3 lote 17): cromo ERP (erp-action-group + toggle Tarjetas/Tabla + tabla ErpDataTable solo módulo compradores); dualidad compradores/contratos intacta; FAB local de compradores eliminado (erp-solo-movil)
    # 'js\views\proveedores-view.js',     # UNIFICADA en el maestro (fase 3 lote 8): cromo ERP neutro + erp-action-group + toggle Tarjetas/Tabla + tabla ErpDataTable + fix _setVistaModo render lista en cards; FAB móvil eliminado (CTA duplicado en erp-action-group)
    # 'js\views\transportistas-view.js', # UNIFICADA en el maestro (fase 3 lote 10): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable; FAB móvil duplicado eliminado (erp-solo-movil)
    # 'js\views\gastos-view.js',         # UNIFICADA en el maestro (fase 3 lote 18): cromo ERP (erp-action-group + erp-filtros + erp-column-selector + toggle Tarjetas/Tabla + tabla ErpDataTable); FAB móvil conservado vía App._abrirFormularioGasto()
    # 'js\views\contratos-view.js',      # UNIFICADA en el maestro (fase 3 lote 19): cromo ERP (erp-action-group + erp-filtros + toggle Tarjetas/Tabla + tabla ErpDataTable); FAB móvil duplicado eliminado (erp-solo-movil)
    # 'js\views\documentos-view.js',     # UNIFICADA en el maestro (fase 3 lote 21): cromo ERP (erp-action-group Acciones de Registro + toggle Tarjetas/Tabla + erp-filtros + tabla ErpDataTable); panel "Accesos y Acciones" fusionado en el erp-action-group; sin FAB móvil que preservar
    # 'js\views\fitosanitarios-view.js', # UNIFICADA en el maestro (fase 3 lote 16): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable + erp-filtros; FAB móvil duplicado eliminado (erp-solo-movil)
    # 'js\views\comercializacion-view.js', # UNIFICADA en el maestro (fase 3 lote 3): cromo ERP neutro + erp-action-group + erp-filtros + data-ver-mas (sin nav móvil que preservar)
    'js\views\manuales-view.js',      # Visor de manuales embebido en #app-content (no overlay full-screen)
    # --- Estandarización de botones / limpieza de FAB y sub-tabs (piel ERP) ---
    # 'js\views\agenda-view.js',         # UNIFICADA en el maestro (fase 3 piloto): CTA cabecera + erp-action-group + erp-filtros; fab-container móvil CONSERVADO
    # 'js\views\botiquin-view.js',         # UNIFICADA en el maestro (fase 3 lote 11): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable + data-ver-mas; FAB móvil duplicado eliminado (erp-solo-movil)
    # 'js\views\dashboard-view.js',      # UNIFICADA en el maestro (fase 3 piloto): FAB "Nueva Actividad" + renderGuideFab; nav móvil intacta
    # 'js\views\explotacion-lactea-view.js', # UNIFICADA en el maestro (fase 3 lote 3): erp-action-group + erp-filtros + data-ver-mas en analíticas/movimientos; botones editar/borrar intactos; +Ordeño/+Tanque re-añadidos
    # 'js\views\informes-view.js',         # UNIFICADA en el maestro (fase 3 lote 2): _sectionActionsHTML como fieldset erp-action-group; nav cat/tab móvil conservada (sync la trae del maestro)
    # 'js\views\instalaciones-view.js', # UNIFICADA en el maestro (fase 3 lote 7): cromo ERP neutro + erp-action-group + erp-filtros + toggle Tarjetas/Tabla + tabla ErpDataTable; FAB móvil eliminado (CTA duplicado en erp-action-group)
    'js\views\produccion-view.js',       # NO unificable: ProduccionView es huérfano (nunca se renderiza por ruta/nav; solo provee _abrirOpcionesRegistro a explotacion/gastos). Se mantiene preservado (desktop conserva su versión con FAB).
    # 'js\views\saneamientos-view.js',     # UNIFICADA en el maestro (fase 3 lote 15): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable + erp-filtros; FAB móvil duplicado eliminado (erp-solo-movil)
    # 'js\views\silos-view.js',         # UNIFICADA en el maestro (fase 3 lote 6): cromo ERP neutro + erp-action-group + erp-filtros + toggle Tarjetas/Tabla + tabla ErpDataTable; FAB móvil eliminado (CTA duplicado en erp-action-group)
    # 'js\views\subexplotaciones-view.js', # UNIFICADA en el maestro (fase 3 lote 12): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable; FAB móvil eliminado (CTA duplicado en erp-action-group)
    # 'js\views\tanques-view.js',        # UNIFICADA en el maestro (fase 3 piloto): erp-action-group + erp-filtros + data-ver-mas
    # 'js\views\zonas-view.js',            # UNIFICADA en el maestro (fase 3 lote 13): cromo ERP neutro + erp-action-group (CTA cabecera movida) + toggle Tarjetas/Tabla + tabla ErpDataTable + erp-filtros; FAB móvil conservado (App.renderGuideFab)
    # 'js\views\sanidad-view.js',          # UNIFICADA en el maestro (fase 3 lote 20): cromo ERP (erp-action-group Acciones de Registro + erp-filtros + toggle Tarjetas/Tabla + tabla ErpDataTable); FAB móvil duplicado eliminado (erp-solo-movil)
    # 'js\views\patrimonio-view.js',       # UNIFICADA en el maestro (fase 3 lote 4): cromo ERP neutro + erp-action-group + toggle Tarjetas/Tabla + data-ver-mas + tabla ErpDataTable; Accesos directos móviles conservados
    # 'js\views\cuaderno-view.js',       # UNIFICADA en el maestro (fase 3 lote 1): fieldset erp-action-group (exportar PDF/CSV/imprimir)
    # 'js\views\albaranes-ventas-view.js', # UNIFICADA en el maestro (fase 3 lote 22): cromo ERP (erp-action-group Acciones de Registro + erp-vista-toggle + erp-filtros + toggle Tarjetas/Tabla + tabla ErpDataTable); FAB flotante eliminado (duplicaba el CTA del erp-action-group)
    # 'js\views\ajustes-view.js',        # UNIFICADA en el maestro (fase 3 lote 1): chips de alta + feature Zonas/Parcelas conservada
    'js\guides\inicio-dashboard.js',  # Guía del Inicio/Dashboard (propia del desktop; el maestro no la trae)
    # --- Guías re-apuntadas a la piel ERP (sidebar / erp-action-group). Sin esto, el
    #     sync desde el mástro revertiría el re-apuntado (el mástro usa targets de carrusel). ---
    'js\guides\comer-carne.js',
    'js\guides\comer-compradores.js',
    'js\guides\comer-contratos.js',
    'js\guides\comer-leche.js',
    'js\guides\comer-panoramica.js',
    'js\guides\comer-transportistas.js',
    'js\guides\expro-explotacion.js',
    'js\guides\expro-fitosanitarios.js',
    'js\guides\expro-gastos.js',
    'js\guides\expro-lacteo.js',
    'js\guides\expro-panoramica.js',
    'js\guides\expro-proveedores.js',
    'js\guides\expro-silos.js',
    'js\guides\expro-tramites.js',
    'js\guides\gegan-animales.js',
    'js\guides\gegan-panoramica.js',
    'js\guides\gegan-patrimonio.js',
    'js\guides\gegan-rebanos.js',
    'js\guides\gegan-zonas.js',
    'js\guides\onboarding-primeros-pasos.js',
    'css\design-tokens.css',         # Paleta ERP profesional
    'css\erp-sidebar.css',           # Sidebar colapsable (solo desktop)
    # 'css\erp-data-table.css',        # UNIFICADO en el maestro (superconjunto: estado activo del conmutador Tarjetas/Tabla y bloque móvil)
    'css\erp-overrides.css'          # Neutraliza neon legado de styles.css (solo desktop)
)
$preserved = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($p in $preservedList) { [void]$preserved.Add($p) }

# Frontend essentials only (mirrors what the PWA snapshot published).
$items = @(
    'index.html',
    'sw.js',
    'manifest.webmanifest',
    'privacy-policy.html',
    'css',
    'js',
    'icons',
    'manual',
    'assets'
)

function Copy-FrontendFile($sourceFile, $destination) {
    # Los clones pueden usar LF o CRLF. Una copia equivalente conserva el formato de Desktop.
    if ((Test-Path -LiteralPath $destination -PathType Leaf) -and
        $sourceFile.Extension -in @('.js', '.css', '.html') -and
        $sourceFile.Length -ne (Get-Item -LiteralPath $destination).Length) {
        # Mapeo de un byte por carácter para comparar también BOM y cualquier codificación original.
        $bytesComoTexto = [Text.Encoding]::GetEncoding(28591)
        $sourceText = $bytesComoTexto.GetString([IO.File]::ReadAllBytes($sourceFile.FullName))
        $destText = $bytesComoTexto.GetString([IO.File]::ReadAllBytes($destination))
        if ([string]::Equals($sourceText.Replace("`r`n", "`n"), $destText.Replace("`r`n", "`n"), [StringComparison]::Ordinal)) {
            return
        }
    }
    Copy-Item -LiteralPath $sourceFile.FullName -Destination $destination -Force
}

function Copy-Tree($srcPath, $dstPath, $relBase) {
    foreach ($entry in Get-ChildItem -LiteralPath $srcPath) {
        $rel = if ($relBase) { "$relBase\$($entry.Name)" } else { $entry.Name }
        $target = Join-Path $dstPath $entry.Name
        if ($entry.PSIsContainer) {
            if (-not (Test-Path -LiteralPath $target)) { New-Item -ItemType Directory -Path $target | Out-Null }
            Copy-Tree $entry.FullName $target $rel
        } elseif ($preserved.Contains($rel)) {
            Write-Host "  preservado (desktop): $rel"
        } else {
            Copy-FrontendFile $entry $target
        }
    }
}

function Prune-Tree($srcPath, $dstPath, $relBase) {
    if (-not (Test-Path -LiteralPath $dstPath)) { return }
    foreach ($entry in Get-ChildItem -LiteralPath $dstPath) {
        $rel = if ($relBase) { "$relBase\$($entry.Name)" } else { $entry.Name }
        $source = Join-Path $srcPath $entry.Name
        if (-not (Test-Path -LiteralPath $source)) {
            if ($preserved.Contains($rel)) {
                Write-Host "  preservado (desktop): $rel"
            } else {
                Remove-Item -LiteralPath $entry.FullName -Recurse -Force
                Write-Host "  eliminado (ausente en maestro): $rel"
            }
        } elseif ($entry.PSIsContainer) {
            Prune-Tree $source $entry.FullName $rel
        }
    }
}

function Sync-Frontend($origen) {
    # Las suites del consumidor prueban los archivos de la fuente antes de tocar frontend/.
    $frontendPruebasAnterior = $env:LIVESTOCK_TEST_FRONTEND
    try {
        $env:LIVESTOCK_TEST_FRONTEND = $origen
        & node --test (Join-Path $PSScriptRoot 'audit-hash-compat.test.cjs') (Join-Path $PSScriptRoot 'support-api.test.cjs')
        if ($LASTEXITCODE -ne 0) {
            throw 'El maestro no satisface el contrato de auditoria v1/v2 y soporte de Desktop. Se cancela la copia.'
        }
    } finally {
        $env:LIVESTOCK_TEST_FRONTEND = $frontendPruebasAnterior
    }

    if (-not (Test-Path $dst)) { New-Item -ItemType Directory -Path $dst | Out-Null }
    foreach ($item in $items) {
        $s = Join-Path $origen $item
        $d = Join-Path $dst $item
        if (-not (Test-Path -LiteralPath $s)) {
            Write-Warning "No presente en el maestro (se omite): $item"
            continue
        }
        if ((Get-Item -LiteralPath $s).PSIsContainer) {
            if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d | Out-Null }
            Copy-Tree $s $d $item
            Prune-Tree $s $d $item
            Write-Host "Synced: $item"
        } else {
            if ($preserved.Contains($item)) {
                Write-Host "  preservado (desktop): $item"
            } else {
                Copy-FrontendFile (Get-Item -LiteralPath $s) $d
                Write-Host "Synced: $item"
            }
        }
    }

    # Los archivos propios no se copian: sin esto, un desarrollo hecho en un solo lado pasaba inadvertido.
    & node (Join-Path $PSScriptRoot 'paridad-maestro.cjs') $origen
    if ($LASTEXITCODE -ne 0) {
        throw 'Hay diferencias con el maestro sin revisar. El frontend se ha sincronizado, pero no se debe empaquetar.'
    }
}

if ($CommitMaestro) {
    # Usar el arbol Git inmutable evita copiar archivos ignorados o un cambio concurrente de checkout.
    $tempRaiz = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    $snapshot = Join-Path $tempRaiz ('livestock-sync-' + [Guid]::NewGuid().ToString('N'))
    $null = New-Item -ItemType Directory -Path $snapshot -ErrorAction Stop
    try {
        $archivo = Join-Path $snapshot 'fuente.zip'
        & git -C $src archive --format=zip --output=$archivo $revision -- $items
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar el snapshot Git del maestro.' }
        $extraido = Join-Path $snapshot 'fuente'
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($archivo, $extraido)
        Sync-Frontend $extraido
    } finally {
        $directorioTemporal = Get-Item -LiteralPath $snapshot
        if ($directorioTemporal.Parent.FullName -eq $tempRaiz.TrimEnd('\', '/') -and $directorioTemporal.Name -match '^livestock-sync-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $directorioTemporal.FullName -Recurse -Force
        }
    }
} else {
    Sync-Frontend $src
}

Write-Host "`nSync desde LIVESTOCK-MANAGER $revision completado -> frontend/ (capa ERP desktop preservada)"
