use tauri::webview::WebviewWindowBuilder;

#[cfg(not(dev))]
use tauri::WebviewUrl;

#[cfg(not(dev))]
const BUNDLED_LOCALHOST_PORT: u16 = 14321;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // Bundled WKWebViews treat tauri:// -> http:// requests as mixed content. Serving the
    // static bundle from loopback preserves the browser transport used by the server contract.
    #[cfg(not(dev))]
    let builder =
        builder.plugin(tauri_plugin_localhost::Builder::new(BUNDLED_LOCALHOST_PORT).build());

    builder
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let window_config = app.config().app.windows[0].clone();
            #[cfg(not(dev))]
            let window_config = {
                let mut window_config = window_config;
                let url = format!("http://localhost:{BUNDLED_LOCALHOST_PORT}")
                    .parse()
                    .expect("valid bundled localhost URL");
                window_config.url = WebviewUrl::External(url);
                window_config
            };
            WebviewWindowBuilder::from_config(app.handle(), &window_config)?.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
