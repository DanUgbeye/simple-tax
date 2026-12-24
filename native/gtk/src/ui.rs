//! Small building blocks shared by the pages.

use adw::prelude::*;
use simpletax_core::money_parts;

pub const CSS: &str = r#"
@define-color accent_bg_color #2454DB;
@define-color accent_color #2454DB;
.mono-label { font-family: "IBM Plex Mono", "DejaVu Sans Mono", monospace; font-size: 11px; font-weight: 500; letter-spacing: 1px; opacity: 0.62; }
.money-major { font-size: 40px; font-weight: 700; font-feature-settings: "tnum"; }
.money-major.medium { font-size: 26px; }
.money-minor { font-size: 22px; font-weight: 600; opacity: 0.5; }
.money-minor.medium { font-size: 15px; }
.tnum { font-feature-settings: "tnum"; }
.accent-text { color: @accent_color; }
.panel { padding: 20px; border-radius: 12px; }
.line { padding: 6px 0; }
.line.total { border-top: 1px solid alpha(currentColor, 0.15); padding-top: 12px; margin-top: 4px; font-weight: 700; }
.credit { background: alpha(currentColor, 0.05); border-radius: 8px; padding: 10px 12px; }
.warning-banner { background: alpha(@warning_color, 0.14); color: @warning_color; border-radius: 10px; padding: 10px 14px; }
.tile-label { font-size: 13px; opacity: 0.62; }
.report-text { font-family: "IBM Plex Mono", "DejaVu Sans Mono", monospace; font-size: 13px; }
.page-title { font-size: 28px; font-weight: 700; }
"#;

pub fn label(text: &str, classes: &[&str]) -> gtk::Label {
    let l = gtk::Label::builder().label(text).xalign(0.0).wrap(true).build();
    for c in classes {
        l.add_css_class(c);
    }
    l
}

pub fn mono(text: &str) -> gtk::Label {
    label(&text.to_uppercase(), &["mono-label"])
}

/// "₦" · "1,141,800" · ".00", with the symbol and decimals smaller.
pub fn money(minor: i64, currency: &str, medium: bool, accent: bool) -> gtk::Box {
    let p = money_parts(minor, currency);
    let b = gtk::Box::builder().orientation(gtk::Orientation::Horizontal).spacing(2).baseline_position(gtk::BaselinePosition::Bottom).build();
    let minor_label = |t: &str| {
        let l = gtk::Label::new(Some(t));
        l.add_css_class("money-minor");
        if medium {
            l.add_css_class("medium");
        }
        l.set_valign(gtk::Align::BaselineFill);
        l
    };
    b.append(&minor_label(&format!("{}{}", if p.negative { "−" } else { "" }, p.symbol)));
    let major = gtk::Label::new(Some(&p.whole));
    major.add_css_class("money-major");
    if medium {
        major.add_css_class("medium");
    }
    if accent {
        major.add_css_class("accent-text");
    }
    major.set_valign(gtk::Align::BaselineFill);
    b.append(&major);
    b.append(&minor_label(&p.fraction));
    b
}

/// A rounded panel ("card") with vertical content.
pub fn panel(spacing: i32) -> gtk::Box {
    let b = gtk::Box::builder().orientation(gtk::Orientation::Vertical).spacing(spacing).build();
    b.add_css_class("card");
    b.add_css_class("panel");
    b
}

/// "Label ............ value" with an optional total rule.
pub fn line(text: &str, value: &str, total: bool) -> gtk::Box {
    let b = gtk::Box::builder().orientation(gtk::Orientation::Horizontal).spacing(12).build();
    b.add_css_class("line");
    if total {
        b.add_css_class("total");
    }
    let l = label(text, if total { &[] } else { &["dim-label"] });
    l.set_hexpand(true);
    b.append(&l);
    b.append(&label(value, &["tnum"]));
    b
}

/// A list row: title, subtitle, and an amount (with a smaller note under it) on the right.
pub fn row(title: &str, subtitle: &str, value: &str, value_note: &str, icon: Option<&str>, activatable: bool) -> adw::ActionRow {
    let r = adw::ActionRow::builder().title(glib_escape(title)).subtitle(glib_escape(subtitle)).activatable(activatable).build();
    if let Some(i) = icon {
        let img = gtk::Image::from_icon_name(i);
        img.add_css_class("dim-label");
        r.add_prefix(&img);
    }
    if !value.is_empty() || !value_note.is_empty() {
        let v = gtk::Box::builder().orientation(gtk::Orientation::Vertical).valign(gtk::Align::Center).build();
        let a = gtk::Label::builder().label(value).xalign(1.0).build();
        a.add_css_class("tnum");
        v.append(&a);
        if !value_note.is_empty() {
            let n = gtk::Label::builder().label(value_note).xalign(1.0).build();
            n.add_css_class("caption");
            n.add_css_class("dim-label");
            v.append(&n);
        }
        r.add_suffix(&v);
    }
    if activatable {
        r.add_suffix(&gtk::Image::from_icon_name("go-next-symbolic"));
    }
    r
}

/// Row titles are Pango markup; record text is the user's own, so escape it.
pub fn glib_escape(s: &str) -> String {
    gtk::glib::markup_escape_text(s).to_string()
}

/// A scrolling page with its content clamped to a readable width.
pub fn scroller(content: &impl IsA<gtk::Widget>) -> gtk::ScrolledWindow {
    let clamp = adw::Clamp::builder().maximum_size(920).tightening_threshold(600).child(content).build();
    clamp.set_margin_top(12);
    clamp.set_margin_bottom(32);
    clamp.set_margin_start(16);
    clamp.set_margin_end(16);
    gtk::ScrolledWindow::builder().hscrollbar_policy(gtk::PolicyType::Never).child(&clamp).vexpand(true).build()
}

pub fn vbox(spacing: i32) -> gtk::Box {
    gtk::Box::builder().orientation(gtk::Orientation::Vertical).spacing(spacing).build()
}

pub fn hbox(spacing: i32) -> gtk::Box {
    gtk::Box::builder().orientation(gtk::Orientation::Horizontal).spacing(spacing).build()
}
