# Livestock Desktop

App de escritorio nativa (**Tauri v2**) para Livestock Manager, distribuida como
paquete **MSIX** en Microsoft Store. El frontend no se escribe aquí: se
sincroniza desde `LIVESTOCK-MANAGER` (solo lectura) con `npm run sync`.

- Producto en la Store: **Livestock Manager PREMIUM**
- Identificador del paquete: `SdogFarmSoftwareFactory.LIVESTOCKMANAGER`
- Versión actual: la de `src-tauri/tauri.conf.json` (fuente única; `package.json`
  no se usa para versionar el producto)
- Coste: gratuita y sin límites de fincas ni animales (`FREE_MODE = false`). El nombre «PREMIUM» de la ficha designa la edición completa, no un pago.
- Soporte técnico con IA: complemento opcional con suscripción mensual renovable; la aplicación funciona completa sin comprarlo.

### Los tres paquetes de la Store (leído en Partner Center, 16 oct 2026)

En Microsoft Store hay **tres** paquetes activos, y no son tres versiones de lo
mismo. Confundirlos es el error más fácil de cometer con este proyecto:

| Paquete | Versión | Arquitectura | Qué es |
|---|---|---|---|
| `Livestock Manager PREMIUM_4.11.24.0.msixbundle` | 4.11.24.0 | x64 | **Esta app de escritorio** (Tauri). Va en el paquete de complemento «Activación Licencia de Soporte», en el canal de **vuelo** (subido y **publicado** el 26 oct 2026; trae los fixes de exportaciones del maestro PR #188). |
| `LIVESTOCK MANAGER PREMIUM.msixbundle` | 4.10.526.0 | neutral | **La PWA**, servida desde GitHub Pages y empaquetada por PWABuilder. Es lo que ve el público en el listado. |
| `LIVESTOCK MANAGER PREMIUM.classic.appxbundle` | 4.10.525.0 | x86 | La misma PWA en la variante antigua de escritorio, para el listado público. |

Consecuencias prácticas:

- **Este repo solo produce el primero.** Los dos de 4.10.x salen de
  `livestock-pwa-msix` con PWABuilder, no de aquí.
- La compra de la licencia (`support_unlock`) vive en el paquete de complemento
  del 4.11.x. Por eso el Tauri se distribuye en **vuelo** y el público
  instala la PWA: son dos canales, no dos pasos del mismo listing.
- Antes de subir un `.msixbundle` nuevo, comprobar que su versión es **mayor**
  que 4.11.21.0; si no, Partner Center lo rechaza. El vuelo 4.11.24.0 ya la supera.

## Gobernanza con la Factoría (Software Factory) y Autorización de Propietario

Esta distribución de escritorio (Tauri/MSIX) forma parte de la **Sdog Farm Software Factory**:

- El frontend se sincroniza desde `LIVESTOCK-MANAGER`; la gobernanza de tareas, agentes y autorización de integración de Pull Requests corresponde al repositorio Factory (`Autonomous-AI-Dev-Infrastructure`).
- Fuentes de verdad del diseño: [Owner Authorization](https://github.com/SADOCKDOG/Autonomous-AI-Dev-Infrastructure/blob/main/docs/OWNER_AUTHORIZATION.md), [Dev Operations Intermediary](https://github.com/SADOCKDOG/Autonomous-AI-Dev-Infrastructure/blob/main/docs/security/DEV_OPERATIONS_INTERMEDIARY.md) y [especificaciones DOI](https://github.com/SADOCKDOG/Autonomous-AI-Dev-Infrastructure/tree/main/docs/specifications/doi/).

> **Estado de capacidades (fase D2-C, documentación):** este cambio es exclusivamente de documentación. No constituye DOI operativo, activación de Apps, credenciales, permisos, autorización operativa del propietario ni capacidad operativa de integración.

**Estado:** Owner Authorization/DOI es diseño documentado; integración del desarrollo pendiente de revisión; validación operativa pendiente. Esta PR es solo documental: no implementa ni corrige capacidades ni valida la seguridad de Console. El gap de comportamiento específico está documentado en [Console #1](https://github.com/SADOCKDOG/Console-AI-Dev-Infrastructure/pull/1).

---

## Estructura

```
livestock-desktop/
├── frontend/                     # Copia sincronizada desde LIVESTOCK-MANAGER (NO editar a mano)
│   └── js/
│       ├── boot/                 # Scripts de arranque sacados de index.html por la CSP
│       ├── mode-config.js        # Generado por los prebuild; no tocar
│       ├── mode-config-con-pago.js  # window.FREE_MODE = true
│       ├── mode-config-sin-pago.js  # window.FREE_MODE = false
│       └── services/
│           ├── soporte-store.js  # Compra del complemento vía WinRT
│           └── support-api.js    # Cliente del Worker de soporte
├── src-tauri/
│   ├── src/main.rs               # Comandos expuestos al WebView
│   ├── src/store_winrt.rs        # Store ID key y diálogo de compra (WinRT)
│   ├── gen/windows/bundle.config.json  # Publisher y firma del MSIX
│   └── tauri.conf.json           # productName, identifier y versión
├── scripts/
│   ├── sync-from-master.ps1      # Trae el frontend del máster
│   └── firma-local.inf           # Plantilla de certificado para firmar en local
└── cypress/                      # E2E y validación visual
```

## Cómo se compra el soporte

El soporte es un complemento opcional de suscripción mensual renovable. Lo que sigue describe solo ese flujo de compra.

El WebView2 de Tauri **no** es una app instalada desde la Store, así que la
Digital Goods API rechaza la compra con «unsupported context». La única vía
disponible es **WinRT**, desde el proceso nativo. `src-tauri/src/main.rs` expone
dos comandos, ambos en un hilo aparte porque las llamadas de la Store bloquean y
bloquear el hilo principal congela la ventana:

| Comando | Para qué |
|---|---|
| `obtener_store_id_key(ticket, publisher_user_id)` | Acuña la Store ID key que el backend necesita para verificar la compra |
| `comprar_complemento(store_id)` | Abre el diálogo de compra del complemento |

El ticket de Entra ID lo acuña el backend (`POST /auth/ms/ticket` en
`livestock-manager-support-api`); la Store ID key resultante viaja a
`POST /auth/verify-purchase` con `plataforma: "windows"`. La app **nunca**
decide por su cuenta si la licencia es válida.

## Content Security Policy

La política vive en `src-tauri/tauri.conf.json` (`app.security.csp`) y **no** se
duplica como `<meta http-equiv>` en el HTML: Tauri sirve la suya con un nonce
propio para el script IPC que inyecta, y un meta paralelo se aplicaría aparte y
bloquearía ese script.

Lo que aporta hoy: `default-src 'self'` (nada se carga de fuera), `connect-src`
limitado a la propia app, al IPC y al Worker de soporte —ninguna otra red—,
`object-src 'none'`, `base-uri 'self'`, `form-action 'none'`, y **sin**
`'unsafe-eval'`. Los tres usos de `new Function` del árbol (html5-qrcode y las
dos copias de pdf.js) son detección de capacidades envuelta en `try/catch` con
alternativa, así que no lo necesitan.

### Por qué `script-src` lleva todavía `'unsafe-inline'`

Porque quitarlo rompe la aplicación entera. Una `script-src` sin
`'unsafe-inline'` bloquea **todo manejador en atributo**, y las vistas emiten
unos 410 atributos `on*=` (y algún `javascript:`) dentro del HTML que construyen
con `innerHTML`, repartidos por unos 50 ficheros. Comprobado sirviendo el
frontend con la política estricta: los clics quedan muertos y la consola llena
de «Executing inline event handler violates...».

Además, 43 de esos ficheros son vistas que llegan del maestro con
`npm run sync`: arreglarlos aquí no serviría de nada porque el siguiente sync
los pisa. Endurecer `script-src` exige migrarlos a delegación **en
LIVESTOCK-MANAGER** primero.

`index.html` sí quedó limpio de código en línea, que era el requisito previo:

- Los scripts de arranque viven en `frontend/js/boot/` y se cargan con
  `<script src>` en el orden exacto que tenían.
- Los manejadores del chrome (logo, campana, viñeta de finca, sidebar,
  desplegable del header, buscador) están en `frontend/js/boot/chrome-handlers.js`
  como delegación en `document`. La delegación conserva lo que hacía el atributo:
  no exige que el elemento exista ni que `App` esté cargada cuando se registra,
  porque el destino se busca en el propio clic.
- `js\boot` figura en `$preservedList` de `sync-from-master.ps1`. No existe en el
  maestro, y sin esa entrada `Prune-Tree` lo borraría en cada `npm run sync`.

Asignar `el.onclick = fn` **desde JavaScript** sí está permitido aunque se quite
`'unsafe-inline'` — la CSP solo bloquea la forma de atributo en el HTML. Lo
mismo con `style.display` frente a `style="..."`.

### Validar un cambio de política

Se sirve `frontend/` con un servidor que mande la política exacta como cabecera
`Content-Security-Policy` y se recorre la app. Ojo: **arrancar sin violaciones no
prueba nada**. Los atributos `on*=` solo violan la política cuando se pulsan, así
que hay que pulsar de verdad, y en varias vistas. La forma fiable de contarlas:

```js
window.__viol = [];
document.addEventListener('securitypolicyviolation',
  e => window.__viol.push(e.violatedDirective + ' :: ' + e.blockedURI));
```

## Compilar

```bash
npm install
npm run sync          # trae el frontend desde LIVESTOCK-MANAGER
npm run dev           # desarrollo
```

### Modos de compilación

`mode-config.js` se **genera** en cada build a partir de uno de los dos ficheros
versionados. Los nombres de los scripts son históricos y engañan, así que lo que
manda es el valor de `FREE_MODE`:

| Script | Copia | Resultado |
|---|---|---|
| `npm run build:pago` / `build:free` | `mode-config-con-pago.js` | `FREE_MODE = true` |
| `npm run build:demo` / `build:premium` | `mode-config-sin-pago.js` | `FREE_MODE = false` |

### Paquete MSIX para la Store

```bash
npm run build:msix
```

Encadena `sync` → `prebuild:premium` (`FREE_MODE = false`) → limpieza de
`src-tauri/target/msix` → `tauri-windows-bundle build`. La limpieza previa no es
opcional: sin ella el empaquetado podía terminar sin producir ningún paquete y
aun así salir con código 0. `npm run postbuild:msix` comprueba que existe un
`.msixbundle` y falla si no.

El paquete que sale de aquí es el que se sube **al vuelo** en Partner Center. Ese
canal es distinto del de producción, que todavía sirve la PWA: son dos pantallas
diferentes y no se deben confundir.

### Firmar en local para probar el MSIX

El paquete que se sube a la Store lo firma Microsoft. Para instalarlo en la
propia máquina hace falta un certificado propio cuyo `Subject` coincida
**exactamente** con el `publisher` de `bundle.config.json`
(`CN=6DF46B94-A3DE-4E7D-97CE-9E29B31B5629`).

`New-SelfSignedCertificate` no sirve: genera la clave con un proveedor que
`signtool` no acepta. Hay que usar `certreq` con la plantilla incluida:

```bash
certreq -new scripts/firma-local.inf firma-local.req
```

Y al firmar desde un shell tipo MSYS/Git Bash hay que desactivar la conversión
de rutas, o `signtool` recibe la ruta traducida y falla:

```bash
MSYS_NO_PATHCONV=1 signtool sign /fd SHA256 /sha1 <huella> paquete.msixbundle
```

`signtool.exe` y `makeappx.exe` están en el SDK de Windows, bajo
`C:\Program Files (x86)\Windows Kits\10\bin\<version>\x64\`.

Los campos `signing.pfx` y `signing.pfxPassword` de `bundle.config.json` están a
`null` a propósito y deben seguir así: el fichero está versionado, y por eso
`.gitignore` bloquea `*.pfx`, `*.cer` y `*.p12`.

## Sincronizar el frontend

```bash
npm run sync
```

En `scripts/sync-from-master.ps1`, una línea **activa** significa que ese fichero
se **preserva** (no se pisa con el del máster); comentada significa que se
sincroniza. Es al revés de lo que sugiere la intuición.

Antes de copiar, el script ejecuta las pruebas de Desktop de compatibilidad del historial
de auditoría (v1/v2) y del contrato de soporte contra el frontend de origen. Para reproducir
una compilación desde un worktree explícito, indica la ruta y el SHA completo previamente
revisado. La sincronización comprobará que el worktree está limpio, que su HEAD coincide
y copiará los ficheros versionados de ese commit. Las variables se heredan también en los
pasos de sincronización de `build:msix` y de Tauri.

```powershell
$env:LIVESTOCK_MASTER_PATH = 'C:\ruta\al\LIVESTOCK-MANAGER'
$env:LIVESTOCK_MASTER_COMMIT = '<SHA completo revisado>'
npm run sync
```

## Pruebas

```bash
npm run serve        # sirve frontend/ en http://localhost:8089
npm run test:e2e     # Cypress
node scripts/val-visual.cjs   # validación visual con capturas reales
```

### Validación visual

`scripts/val-visual.cjs` arranca Chrome a 1440x900, siembra los datos demo,
recarga para que la finca quede activa y captura Dashboard → Gastos → Dashboard.

**No se valida por hash.** Un hash distinto entre capturas no prueba que sean
vistas distintas: en una ejecución defectuosa las tres retrataron la pantalla de
bienvenida con una guía encima y aun así tenían hashes distintos. El script
exige, antes de cada captura, una **condición de contenido** del DOM:

- **Dashboard**: sidebar del ERP visible (ancho real por `getBoundingClientRect`
  más estilo calculado) y ruta de Inicio.
- **Gastos**: `#gasto-content` fuera del estado de carga y con filas reales
  (`.card-registro` o `tbody tr`), ruta `#/explotacion?tab=gastos`.
- **Dashboard (vuelta)**: sidebar visible y ruta de Inicio.

Si una captura no cumple su condición, la validación **se aborta** en vez de
producir una captura falsa en verde. Los SHA-256 se imprimen solo como
referencia para detectar regresiones de render.

## Nota histórica: el bug de Cypress

Los flags `--smoke-test` y `--ping` que rompían Cypress venían de una instalación
global obsoleta. Se resolvió borrando las cachés (`%LOCALAPPDATA%/Cypress`,
`%APPDATA%/Cypress`), `node_modules` y `package-lock.json`, fijando
`cypress@13.17.0` como dependencia de desarrollo y migrando la configuración a
`defineConfig` con `supportFile: false`.

## Maestro primero

Todo desarrollo entra antes en LIVESTOCK-MANAGER y de ahí pasa a Desktop. El sync no copia los archivos propios de la piel ERP, así que al terminar ejecuta `scripts/paridad-maestro.cjs`: compara esos archivos función a función y detiene el empaquetado si hay diferencias sin revisar en cualquiera de los dos sentidos.

Si una diferencia es propia de Windows o de la piel, se da por revisada con `node scripts/paridad-maestro.cjs <ruta-maestro> --aceptar "motivo"` y queda anotada en `scripts/paridad-maestro.json`.
