//! SimpleTax for Linux: GTK4 + libadwaita on the shared Rust core.
//!
//! Test hooks (env):
//!   SIMPLETAX_DATA=dir      keep the database somewhere else
//!   SIMPLETAX_DEMO=1        create (if needed) and unlock the example profile, passcode 246810
//!   SIMPLETAX_SCREEN=name   start on overview|income|source|payout|expenses|add-expense|reliefs|reports|lock
//!   SIMPLETAX_DARK=1        force the dark style
//!   SIMPLETAX_SIZE=390x844  window size
//!   SIMPLETAX_CAPTURE=png   render the window to a PNG, print timings, quit

mod pages;
mod ui;

use adw::prelude::*;
use simpletax_core::{CoreError, Profile, Vault};
use std::{path::PathBuf, sync::Arc, time::Instant};

pub const APP_ID: &str = "ng.simpletax.SimpleTax";
pub const DEMO_PASSCODE: &str = "246810";

fn data_path() -> PathBuf {
    let dir = std::env::var_os("SIMPLETAX_DATA").map(PathBuf::from).unwrap_or_else(|| gtk::glib::user_data_dir().join("simpletax"));
    std::fs::create_dir_all(&dir).ok();
    dir.join("simpletax.db")
}

fn env_on(name: &str) -> bool {
    std::env::var(name).map(|v| !v.is_empty() && v != "0").unwrap_or(false)
}

fn main() -> gtk::glib::ExitCode {
    let started = Instant::now();
    let app = adw::Application::builder().application_id(APP_ID).flags(gtk::gio::ApplicationFlags::NON_UNIQUE).build();

    app.connect_startup(|_| {
        let css = gtk::CssProvider::new();
        css.load_from_string(ui::CSS);
        gtk::style_context_add_provider_for_display(&gtk::gdk::Display::default().expect("a display"), &css, gtk::STYLE_PROVIDER_PRIORITY_APPLICATION);
        if env_on("SIMPLETAX_DARK") {
            adw::StyleManager::default().set_color_scheme(adw::ColorScheme::ForceDark);
        }
    });

    app.connect_activate(move |app| {
        let (w, h) = std::env::var("SIMPLETAX_SIZE").ok().and_then(|v| v.split_once('x').and_then(|(w, h)| Some((w.parse().ok()?, h.parse().ok()?)))).unwrap_or((1120, 780));
        let window = adw::ApplicationWindow::builder().application(app).title("SimpleTax").default_width(w).default_height(h).width_request(360).height_request(480).build();
        let vault = match Vault::open(data_path().to_string_lossy().into_owned()) {
            Ok(v) => v,
            Err(e) => {
                window.set_content(Some(&adw::StatusPage::builder().icon_name("dialog-error-symbolic").title("Can't open your records").description(ui::glib_escape(&e.to_string())).build()));
                window.present();
                return;
            }
        };
        let screen = std::env::var("SIMPLETAX_SCREEN").unwrap_or_default();
        if env_on("SIMPLETAX_DEMO") && screen != "lock" {
            match demo_session(&vault) {
                Ok(session) => pages::App::start(&window, vault.clone(), session, &screen),
                Err(e) => eprintln!("demo profile: {e}"),
            }
        } else {
            if env_on("SIMPLETAX_DEMO") {
                let _ = demo_session(&vault);
            }
            pages::show_lock(&window, vault.clone());
        }
        window.present();
        if let Some(path) = std::env::var_os("SIMPLETAX_CAPTURE") {
            capture(&window, PathBuf::from(path), started);
        }
    });

    app.run_with_args::<&str>(&[])
}

/// The example profile, created and filled the first time.
fn demo_session(vault: &Arc<Vault>) -> Result<Arc<simpletax_core::Session>, CoreError> {
    let profiles: Vec<Profile> = vault.profiles()?;
    match profiles.iter().find(|p| p.name == "Ada Obi") {
        Some(p) => vault.unlock(p.id.clone(), DEMO_PASSCODE.into()),
        None => {
            let s = vault.create_profile("Ada Obi".into(), "NGN".into(), DEMO_PASSCODE.into())?;
            s.seed_demo()?;
            Ok(s)
        }
    }
}

/// Waits for the first painted frame, then renders the window to a PNG and quits.
fn capture(window: &adw::ApplicationWindow, path: PathBuf, started: Instant) {
    let window = window.clone();
    let delay = std::env::var("SIMPLETAX_CAPTURE_DELAY_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(700);
    let clock_window = window.clone();
    gtk::glib::idle_add_local_once(move || {
        if let Some(clock) = clock_window.frame_clock() {
            let fired = std::rc::Rc::new(std::cell::Cell::new(false));
            clock.connect_after_paint(move |_| {
                if !fired.replace(true) {
                    println!("first frame: {:.1} ms after launch", started.elapsed().as_secs_f64() * 1000.0);
                }
            });
        }
    });
    gtk::glib::timeout_add_local_once(std::time::Duration::from_millis(delay), move || {
        let (w, h) = (window.width() as f64, window.height() as f64);
        let paintable = gtk::WidgetPaintable::new(Some(&window));
        let snapshot = gtk::Snapshot::new();
        paintable.snapshot(&snapshot, w, h);
        // Dialogs live in the window's own overlay, so the paintable already includes them.
        if let (Some(node), Some(renderer)) = (snapshot.to_node(), window.renderer()) {
            let texture = renderer.render_texture(node, Some(&gtk::graphene::Rect::new(0.0, 0.0, w as f32, h as f32)));
            match texture.save_to_png(&path) {
                Ok(()) => println!("captured {} ({}x{})", path.display(), w, h),
                Err(e) => eprintln!("capture failed: {e}"),
            }
        }
        window.application().map(|a| a.quit());
    });
}
