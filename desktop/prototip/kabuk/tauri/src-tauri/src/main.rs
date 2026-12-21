// Tauri kabuğu (PROTOTİP). Ölçülen: süreç başlangıcından ortak arayüzün "hazır" bildirmesine kadar.
// Arayüz (Künye çekirdeği, atıf motoru) web görünümünde Electron'dakiyle aynı pakettir.
// Veri katmanı burada Rust'ta (rusqlite) yeniden yazılmak zorundadır; prototip yalnız FTS5'in
// gömülü SQLite'ta çalıştığını ve boyut maliyetini gösterir.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::time::Instant;
use std::sync::OnceLock;

static T0: OnceLock<Instant> = OnceLock::new();

fn mark(event: &str, extra: &str) {
    let ms = T0.get().map(|t| t.elapsed().as_millis()).unwrap_or(0);
    let line = format!("KUNYE {{\"event\":\"{}\",\"ms\":{}{}}}", event, ms, extra);
    println!("{}", line);
    // Windows'ta GUI uygulamasının konsolu yok: ölçüm aracı işaretleri dosyadan okur.
    if let Ok(path) = std::env::var("KUNYE_OLCUM_DOSYA") {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(f, "{}", line);
        }
    }
}

#[tauri::command]
fn hazir(rapor: String) {
    mark("hazir", &format!(",\"rapor\":{}", rapor));
    if std::env::var("KUNYE_OLCUM").is_ok() {
        let wait: u64 = std::env::var("KUNYE_BEKLE").ok().and_then(|v| v.parse().ok()).unwrap_or(3000);
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(wait));
            mark("kararli", "");
            if std::env::var("KUNYE_KAPAT").is_ok() { std::process::exit(0); }
        });
    }
}

fn sqlite_check() -> String {
    let db = rusqlite::Connection::open_in_memory().expect("sqlite");
    db.execute_batch("CREATE VIRTUAL TABLE s USING fts5(t, tokenize='trigram'); INSERT INTO s VALUES('ihya ulumiddin');").expect("fts5");
    let n: i64 = db.query_row("SELECT count(*) FROM s WHERE s MATCH 'ulum'", [], |r| r.get(0)).expect("sorgu");
    let v: String = db.query_row("SELECT sqlite_version()", [], |r| r.get(0)).expect("sürüm");
    format!(",\"sqlite\":\"{}\",\"fts5\":{}", v, n)
}

fn main() {
    // Süreç başlangıcı: /proc/self/stat yerine ilk satır (ölçüm aracı ayrıca dış saati kullanır).
    T0.set(Instant::now()).ok();
    mark("main", &sqlite_check());
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![hazir])
        .setup(|_app| { mark("setup", ""); Ok(()) })
        .run(tauri::generate_context!())
        .expect("Tauri başlatılamadı");
}
