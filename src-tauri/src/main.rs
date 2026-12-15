#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod store_winrt;

/// Acuna la Store ID key que el backend necesita para verificar la compra.
/// Se ejecuta en un hilo aparte: `get()` bloquea, y bloquear el hilo principal
/// congela la ventana.
#[tauri::command]
async fn obtener_store_id_key(
    ventana: tauri::Window,
    ticket: String,
    publisher_user_id: String,
    para_compras: bool,
) -> Result<String, String> {
    // `hwnd()` solo existe en Windows. Fuera de el no hay ventana que pasarle a
    // la Store, y la implementacion de `store_winrt` ya devuelve el error.
    #[cfg(windows)]
    let hwnd = ventana
        .hwnd()
        .map_err(|e| format!("No se pudo obtener la ventana: {e}"))?
        .0 as isize;
    #[cfg(not(windows))]
    let hwnd = {
        let _ = &ventana;
        0isize
    };
    tauri::async_runtime::spawn_blocking(move || {
        store_winrt::imp::obtener_clave(hwnd, &ticket, &publisher_user_id, para_compras)
    })
    .await
    .map_err(|e| format!("Fallo interno al pedir la clave: {e}"))?
}

/// Abre el dialogo de compra de la Store para el complemento indicado.
///
/// El WebView2 de Tauri no es una app instalada desde la Store, asi que la
/// Digital Goods API rechaza con «unsupported context»: la unica via de compra
/// disponible aqui es WinRT.
#[tauri::command]
async fn comprar_complemento(ventana: tauri::Window, store_id: String) -> Result<String, String> {
    #[cfg(windows)]
    let hwnd = ventana
        .hwnd()
        .map_err(|e| format!("No se pudo obtener la ventana: {e}"))?
        .0 as isize;
    #[cfg(not(windows))]
    let hwnd = {
        let _ = &ventana;
        0isize
    };
    tauri::async_runtime::spawn_blocking(move || {
        store_winrt::imp::comprar_complemento(hwnd, &store_id)
    })
    .await
    .map_err(|e| format!("Fallo interno al abrir la compra: {e}"))?
}

/// Direccion de la PWA que publicaba la Store antes de esta aplicacion. Es fija:
/// el frontend solo puede pedir que se abra, nunca elegir que se abre.
#[cfg(windows)]
const URL_VERSION_ANTERIOR: &str = "https://sadockdog.github.io/livestock-pwa-msix/?trasladar=1";

/// Edge estable, donde la Store instalaba la PWA. `start msedge` no sirve: si el
/// equipo tiene tambien Edge Beta o Dev puede abrir ese, que guarda sus datos aparte.
#[cfg(windows)]
fn edge_estable() -> Option<std::path::PathBuf> {
    ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|base| std::path::PathBuf::from(base).join(r"Microsoft\Edge\Application\msedge.exe"))
        .find(|ruta| ruta.is_file())
}

/// Abre la version anterior en Microsoft Edge para que el usuario descargue su copia.
///
/// La PWA de la Store guardaba los datos en el perfil «Default» de Edge, asi que
/// se pide ese perfil: en el ultimo usado podrian no estar.
#[tauri::command]
fn abrir_version_anterior() -> Result<(), String> {
    #[cfg(windows)]
    {
        let edge = edge_estable().ok_or("No se encontro Microsoft Edge")?;
        // Sin esperar: Edge puede seguir abierto mucho despues.
        std::process::Command::new(edge)
            .args(["--profile-directory=Default", URL_VERSION_ANTERIOR])
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("No se pudo abrir Microsoft Edge: {e}"))
    }
    #[cfg(not(windows))]
    Err("Solo disponible en Windows".into())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            obtener_store_id_key,
            comprar_complemento,
            abrir_version_anterior
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
