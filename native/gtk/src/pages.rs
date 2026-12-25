//! The lock screen and the five sections: Overview, Income, Expenses, Reliefs, Reports.

use crate::ui::{glib_escape, hbox, label, line, mono, money, panel, row, scroller, vbox};
use adw::prelude::*;
use simpletax_core::{format_money, to_kobo, CoreError, Expense, ReliefKind, Session, SourceKind, Summary, Vault};
use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
    rc::{Rc, Weak},
    sync::Arc,
};

thread_local! {
    /// The unlocked app. Locking drops it, and with it the session's data key.
    static CURRENT: RefCell<Option<Rc<App>>> = const { RefCell::new(None) };
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Section {
    Overview,
    Income,
    Expenses,
    Reliefs,
    Reports,
}

const SECTIONS: [(Section, &str, &str); 5] = [
    (Section::Overview, "Overview", "view-grid-symbolic"),
    (Section::Income, "Income", "x-office-spreadsheet-symbolic"),
    (Section::Expenses, "Expenses", "emblem-documents-symbolic"),
    (Section::Reliefs, "Reliefs", "security-high-symbolic"),
    (Section::Reports, "Reports", "x-office-presentation-symbolic"),
];

const CATEGORIES: [(&str, &str); 9] = [
    ("subcontractor", "Subcontractor"),
    ("materials", "Materials"),
    ("software", "Software"),
    ("equipment", "Equipment"),
    ("travel", "Travel"),
    ("internet & phone", "Internet & phone"),
    ("professional fees", "Professional fees"),
    ("bank charges", "Bank charges"),
    ("other", "Other"),
];

const MONTHS: [&str; 12] = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

fn category_label(c: &str) -> String {
    CATEGORIES.iter().find(|(k, _)| *k == c).map(|(_, l)| l.to_string()).unwrap_or_else(|| c.to_string())
}

fn relief_label(k: ReliefKind) -> &'static str {
    match k {
        ReliefKind::Rent => "Rent",
        ReliefKind::LifeAssurance => "Life assurance",
        ReliefKind::Pension => "Pension",
        ReliefKind::Nhf => "National Housing Fund",
        ReliefKind::Nhis => "Health insurance (NHIS)",
        ReliefKind::MortgageInterest => "Mortgage interest",
    }
}

/// "2026-09-20" → "20 Sep 2026".
fn short_date(d: &str) -> String {
    let p: Vec<&str> = d.split('-').collect();
    match (p.first(), p.get(1).and_then(|m| m.parse::<usize>().ok()), p.get(2)) {
        (Some(y), Some(m @ 1..=12), Some(day)) => format!("{} {} {}", day.trim_start_matches('0'), &MONTHS[m - 1][..3], y),
        _ => d.to_string(),
    }
}

fn month_title(d: &str) -> String {
    match (d.get(0..4), d.get(5..7).and_then(|m| m.parse::<usize>().ok())) {
        (Some(y), Some(m @ 1..=12)) => format!("{} {}", MONTHS[m - 1], y),
        _ => "Undated".into(),
    }
}

fn today() -> (i32, String) {
    let now = gtk::glib::DateTime::now_local().expect("local time");
    (now.year(), now.format("%Y-%m-%d").map(|s| s.to_string()).unwrap_or_default())
}

/// A warning when the year's tax rules are missing or unchecked.
fn rules_banner(s: &Summary) -> Option<gtk::Label> {
    if s.tax.config_missing {
        Some(label(&format!("There are no tax rules for {} yet, so this only totals your records.", s.tax_year), &["warning-banner"]))
    } else if !s.tax.verified {
        Some(label("These rates haven't been checked against the final law yet. Treat the figures as an estimate.", &["warning-banner"]))
    } else {
        None
    }
}

/// Plain-text summary for the clipboard or a file. The other apps write the same text.
fn summary_text(s: &Summary, name: &str, currency: &str) -> String {
    let t = &s.tax;
    let m = |v: i64| format_money(v, currency);
    let mut lines = vec![
        format!("SimpleTax summary · {} tax year · {name}", s.tax_year),
        String::new(),
        format!("Income after costs  {}", m(t.total_income)),
        format!("Reliefs             {}", m(t.total_reliefs)),
        format!("Taxable income      {}", m(t.taxable_income)),
        format!("Estimated tax       {}", m(t.tax_due)),
        format!("Already deducted    {}", m(t.tax_already_paid)),
        format!("{:<20}{}", if t.balance >= 0 { "Still to pay" } else { "Overpaid" }, m(t.balance.abs())),
        String::new(),
    ];
    lines.extend(s.sources.iter().map(|x| format!("{}: gross {}, tax share {}", x.source.name, m(x.gross), m(x.tax_share))));
    if !t.verified {
        lines.extend([String::new(), format!("Estimate only: the {} tax bands are not verified yet.", s.tax_year)]);
    }
    lines.join("\n")
}

pub struct App {
    window: adw::ApplicationWindow,
    vault: Arc<Vault>,
    session: Arc<Session>,
    currency: String,
    year: Cell<i32>,
    section: Cell<Section>,
    nav: adw::NavigationView,
    sidebar: gtk::ListBox,
    split: adw::NavigationSplitView,
    toasts: adw::ToastOverlay,
    /// 0 wide, 1 medium, 2 phone (from the window's breakpoints).
    layout: Cell<u8>,
    tiles: RefCell<Option<(gtk::Box, Vec<gtk::Box>)>>,
    me: RefCell<Weak<App>>,
}

impl App {
    pub fn start(window: &adw::ApplicationWindow, vault: Arc<Vault>, session: Arc<Session>, screen: &str) {
        let currency = session.profile().currency;
        let (this_year, _) = today();
        // Open on the newest year that has records, so a fresh unlock isn't an empty page.
        let year = session.years(this_year).ok().and_then(|y| y.into_iter().find(|y| *y <= this_year)).unwrap_or(this_year);
        let nav = adw::NavigationView::new();
        let split = adw::NavigationSplitView::builder().min_sidebar_width(220.0).max_sidebar_width(280.0).build();
        let toasts = adw::ToastOverlay::new();
        let app = Rc::new(App { window: window.clone(), vault, session, currency, year: Cell::new(year), section: Cell::new(Section::Overview), nav, sidebar: gtk::ListBox::new(), split, toasts, layout: Cell::new(0), tiles: RefCell::default(), me: RefCell::new(Weak::new()) });
        *app.me.borrow_mut() = Rc::downgrade(&app);
        CURRENT.with(|c| *c.borrow_mut() = Some(app.clone()));
        app.build_shell();

        let start = match screen {
            "income" | "source" | "payout" => Section::Income,
            "expenses" | "add-expense" => Section::Expenses,
            "reliefs" => Section::Reliefs,
            "reports" => Section::Reports,
            _ => Section::Overview,
        };
        app.go(start);
        app.split.set_show_content(true);
        match screen {
            "source" | "payout" => {
                let sources = app.session.sources().unwrap_or_default();
                if let Some(s) = sources.iter().find(|s| s.kind == SourceKind::Freelance) {
                    app.push_source(s.id);
                    if screen == "payout" {
                        if let Some(p) = app.session.payouts(Some(year)).unwrap_or_default().iter().find(|p| p.source_id == s.id) {
                            app.push_payout(p.id);
                        }
                    }
                }
            }
            "add-expense" => app.add_expense_dialog(),
            _ => {}
        }
    }

    fn weak(&self) -> Weak<App> {
        self.me.borrow().clone()
    }

    fn toast(&self, text: &str) {
        self.toasts.add_toast(adw::Toast::builder().title(glib_escape(text)).timeout(3).build());
    }

    fn money_str(&self, minor: i64) -> String {
        format_money(minor, &self.currency)
    }

    fn build_shell(&self) {
        let list = self.sidebar.clone();
        list.add_css_class("navigation-sidebar");
        for (_, name, icon) in SECTIONS {
            let b = hbox(12);
            b.set_margin_top(4);
            b.set_margin_bottom(4);
            b.append(&gtk::Image::from_icon_name(icon));
            b.append(&label(name, &[]));
            list.append(&b);
        }
        list.select_row(list.row_at_index(0).as_ref());
        let w = self.weak();
        list.connect_row_activated(move |_, r| {
            if let Some(app) = w.upgrade() {
                app.go(SECTIONS[r.index() as usize].0);
                app.split.set_show_content(true);
            }
        });

        let profile = self.session.profile();
        let foot = hbox(8);
        foot.set_margin_start(12);
        foot.set_margin_end(8);
        foot.set_margin_bottom(10);
        foot.set_margin_top(6);
        let who = vbox(0);
        who.set_hexpand(true);
        who.append(&label(&profile.name, &["heading"]));
        who.append(&label("Encrypted on this device", &["caption", "dim-label"]));
        foot.append(&who);
        let lock = gtk::Button::builder().icon_name("system-lock-screen-symbolic").tooltip_text("Lock").valign(gtk::Align::Center).build();
        lock.add_css_class("flat");
        let (win, vault) = (self.window.clone(), self.vault.clone());
        lock.connect_clicked(move |_| show_lock(&win, vault.clone()));
        foot.append(&lock);

        let side = adw::ToolbarView::new();
        side.add_top_bar(&adw::HeaderBar::builder().title_widget(&adw::WindowTitle::new("SimpleTax", "")).build());
        side.set_content(Some(&gtk::ScrolledWindow::builder().child(&list).vexpand(true).build()));
        side.add_bottom_bar(&foot);
        self.split.set_sidebar(Some(&adw::NavigationPage::builder().title("SimpleTax").child(&side).build()));
        self.split.set_content(Some(&adw::NavigationPage::builder().title("Records").child(&self.nav).build()));

        self.toasts.set_child(Some(&self.split));
        self.window.set_content(Some(&self.toasts));
        // Only the last matching breakpoint applies, so each one says everything it needs.
        let bp = |cond: &str, collapse: bool| {
            let b = adw::Breakpoint::new(adw::BreakpointCondition::parse(cond).expect("condition"));
            if collapse {
                b.add_setter(&self.split, "collapsed", Some(&true.to_value()));
            }
            self.window.add_breakpoint(b.clone());
            b
        };
        let _medium = bp("max-width: 1240px", false);
        let _collapsed = bp("max-width: 800sp", true);
        let phone = bp("max-width: 540px", true);
        let w = self.weak();
        self.window.connect_current_breakpoint_notify(move |win| {
            let Some(app) = w.upgrade() else { return };
            app.layout.set(match win.current_breakpoint() {
                None => 0,
                Some(b) if b == phone => 2,
                Some(_) => 1,
            });
            app.apply_layout();
        });

        // Ctrl+N: new expense, from anywhere.
        let keys = gtk::ShortcutController::new();
        keys.set_scope(gtk::ShortcutScope::Managed);
        let w = self.weak();
        keys.add_shortcut(gtk::Shortcut::new(
            gtk::ShortcutTrigger::parse_string("<Control>n"),
            Some(gtk::CallbackAction::new(move |_, _| {
                if let Some(app) = w.upgrade() {
                    app.add_expense_dialog();
                }
                gtk::glib::Propagation::Stop
            })),
        ));
        self.window.add_controller(keys);
    }

    fn apply_layout(&self) {
        let mode = self.layout.get();
        if let Some((outer, pairs)) = self.tiles.borrow().as_ref() {
            outer.set_orientation(if mode == 0 { gtk::Orientation::Horizontal } else { gtk::Orientation::Vertical });
            for p in pairs {
                p.set_orientation(if mode == 2 { gtk::Orientation::Vertical } else { gtk::Orientation::Horizontal });
            }
        }
    }

    fn go(&self, section: Section) {
        self.section.set(section);
        if let Some(i) = SECTIONS.iter().position(|s| s.0 == section) {
            self.sidebar.select_row(self.sidebar.row_at_index(i as i32).as_ref());
        }
        let page = match section {
            Section::Overview => self.overview_page(),
            Section::Income => self.income_page(),
            Section::Expenses => self.expenses_page(),
            Section::Reliefs => self.reliefs_page(),
            Section::Reports => self.reports_page(),
        };
        self.nav.replace(&[page]);
    }

    /// Rebuilds the open section (after a save or a year change).
    fn refresh(&self) {
        self.go(self.section.get());
    }

    // ---- page chrome --------------------------------------------------------

    fn page(&self, title: &str, subtitle: &str, body: &gtk::Box, root: bool, action: Option<gtk::Button>) -> adw::NavigationPage {
        let header = adw::HeaderBar::builder().title_widget(&adw::WindowTitle::new(title, subtitle)).build();
        if let Some(a) = action {
            header.pack_end(&a);
        }
        if root {
            header.pack_end(&self.year_picker());
        }
        let tv = adw::ToolbarView::new();
        tv.add_top_bar(&header);
        tv.set_content(Some(&scroller(body)));
        adw::NavigationPage::builder().title(title).child(&tv).build()
    }

    fn year_picker(&self) -> gtk::DropDown {
        let years = self.session.years(today().0).unwrap_or_else(|_| vec![self.year.get()]);
        let names: Vec<String> = years.iter().map(|y| y.to_string()).collect();
        let dd = gtk::DropDown::from_strings(&names.iter().map(String::as_str).collect::<Vec<_>>());
        dd.set_tooltip_text(Some("Tax year"));
        dd.set_selected(years.iter().position(|y| *y == self.year.get()).unwrap_or(0) as u32);
        let w = self.weak();
        dd.connect_selected_notify(move |dd| {
            let Some(&y) = years.get(dd.selected() as usize) else { return };
            let w = w.clone();
            // Rebuilding drops this dropdown; do it once the signal is done.
            gtk::glib::idle_add_local_once(move || {
                if let Some(app) = w.upgrade() {
                    app.year.set(y);
                    app.refresh();
                }
            });
        });
        dd
    }

    fn summary(&self) -> Result<Summary, CoreError> {
        self.session.summary(self.year.get())
    }

    fn error_page(&self, title: &str, e: CoreError) -> adw::NavigationPage {
        let b = vbox(0);
        b.append(&adw::StatusPage::builder().icon_name("dialog-warning-symbolic").title("Couldn't load this").description(glib_escape(&e.to_string())).build());
        self.page(title, "", &b, true, None)
    }

    // ---- overview -----------------------------------------------------------

    fn overview_page(&self) -> adw::NavigationPage {
        let s = match self.summary() {
            Ok(s) => s,
            Err(e) => return self.error_page("Overview", e),
        };
        let t = &s.tax;
        let c = &self.currency;
        let body = vbox(18);

        if let Some(b) = rules_banner(&s) {
            body.append(&b);
        }

        // Hero: what the year's tax comes to, and what's left to pay.
        let hero = panel(0);
        let cols = gtk::FlowBox::builder().selection_mode(gtk::SelectionMode::None).min_children_per_line(1).max_children_per_line(2).homogeneous(true).column_spacing(24).row_spacing(20).build();
        let left = vbox(6);
        left.append(&mono(&format!("Estimated tax · {}", s.tax_year)));
        left.append(&money(t.tax_due, c, false, false));
        left.append(&label(&format!("{:.1}% of your income after costs", t.effective_rate * 100.0), &["dim-label"]));
        let right = vbox(6);
        let owe = t.balance >= 0;
        right.append(&mono(if owe { "Still to pay" } else { "Overpaid" }));
        right.append(&money(t.balance.abs(), c, false, owe && t.balance > 0));
        right.append(&label(&format!("After {} already deducted (PAYE and WHT)", self.money_str(t.tax_already_paid)), &["dim-label"]));
        cols.append(&left);
        cols.append(&right);
        hero.append(&cols);
        body.append(&hero);

        // Tiles.
        // Four tiles: one row when wide, 2 × 2 in between, one column on a phone.
        let tiles = hbox(12);
        tiles.set_homogeneous(true);
        let mut pairs = Vec::new();
        for pair in [[("Total income", s.total_gross), ("Costs", s.total_costs)], [("Reliefs", t.total_reliefs), ("Net after tax", s.net_after_tax)]] {
            let hb = hbox(12);
            hb.set_homogeneous(true);
            for (name, v) in pair {
                let p = panel(6);
                p.append(&label(name, &["tile-label"]));
                p.append(&money(v, c, true, false));
                hb.append(&p);
            }
            tiles.append(&hb);
            pairs.push(hb);
        }
        *self.tiles.borrow_mut() = Some((tiles.clone(), pairs));
        self.apply_layout();
        body.append(&tiles);

        // How it's worked out.
        let calc = panel(0);
        calc.append(&label("How it's worked out", &["title-4"]));
        let gap = gtk::Box::new(gtk::Orientation::Vertical, 0);
        gap.set_height_request(8);
        calc.append(&gap);
        calc.append(&line("Employment income", &self.money_str(t.employment_gross), false));
        calc.append(&line("Side income, after costs", &self.money_str(t.side_income_profit), false));
        calc.append(&line("Income after costs", &self.money_str(t.total_income), true));
        calc.append(&line("Pension, NHF and NHIS", &format!("−{}", self.money_str(t.statutory_deductions)), false));
        calc.append(&line("Rent relief", &format!("−{}", self.money_str(t.rent_relief)), false));
        if t.other_reliefs > 0 {
            calc.append(&line("Other reliefs", &format!("−{}", self.money_str(t.other_reliefs)), false));
        }
        calc.append(&line("Taxable income", &self.money_str(t.taxable_income), true));
        for b in t.band_charges.iter().filter(|b| b.amount_in_band > 0) {
            calc.append(&line(&format!("{} at {}%", b.label, (b.rate * 100.0).round()), &self.money_str(b.tax), false));
        }
        calc.append(&line("Tax due", &self.money_str(t.tax_due), true));
        calc.append(&line("Already deducted", &format!("−{}", self.money_str(t.tax_already_paid)), false));
        calc.append(&line(if owe { "Still to pay" } else { "Overpaid" }, &self.money_str(t.balance.abs()), true));
        body.append(&calc);

        // By source.
        let group = adw::PreferencesGroup::builder().title("By source").description("Where the year's income came from, and its share of the tax.").build();
        for sy in &s.sources {
            let kind = if sy.source.kind == SourceKind::Salaried { "Salaried" } else { "Freelance" };
            let r = row(&sy.source.name, &format!("{kind} · {} records · {:.0}% of tax", sy.records, sy.share * 100.0), &self.money_str(sy.gross), &format!("Tax share {}", self.money_str(sy.tax_share)), None, true);
            let (w, id) = (self.weak(), sy.source.id);
            r.connect_activated(move |_| {
                if let Some(app) = w.upgrade() {
                    app.push_source(id);
                }
            });
            group.add(&r);
        }
        if s.sources.is_empty() {
            group.add(&row("No income yet", "Add a job or a business under Income.", "", "", None, false));
        }
        body.append(&group);

        let verified = t.last_verified.as_deref().map(|d| format!(" · rules checked {}", short_date(d))).unwrap_or_default();
        body.append(&label(&format!("{} · {} records{}", t.regime, s.record_count, verified), &["caption", "dim-label"]));
        self.page("Overview", &format!("{} tax year", s.tax_year), &body, true, None)
    }

    // ---- reports ------------------------------------------------------------

    fn reports_page(&self) -> adw::NavigationPage {
        let s = match self.summary() {
            Ok(s) => s,
            Err(e) => return self.error_page("Reports", e),
        };
        let t = &s.tax;
        let text = summary_text(&s, &self.session.profile().name, &self.currency);
        let body = vbox(18);
        if let Some(b) = rules_banner(&s) {
            body.append(&b);
        }

        let head = panel(14);
        let titles = vbox(2);
        titles.append(&label(&format!("Tax summary · {}", s.tax_year), &["title-4"]));
        titles.append(&label("All sources · made on this device", &["dim-label"]));
        head.append(&titles);
        let buttons = hbox(8);
        let copy = gtk::Button::with_label("Copy summary");
        copy.add_css_class("suggested-action");
        let (w, copied) = (self.weak(), text.clone());
        copy.connect_clicked(move |b| {
            b.clipboard().set_text(&copied);
            if let Some(app) = w.upgrade() {
                app.toast("Summary copied");
            }
        });
        let save = gtk::Button::with_label("Save as text…");
        let (w, saved, year) = (self.weak(), text.clone(), s.tax_year);
        save.connect_clicked(move |_| {
            if let Some(app) = w.upgrade() {
                app.save_report(year, &saved);
            }
        });
        buttons.append(&copy);
        buttons.append(&save);
        head.append(&buttons);
        body.append(&head);

        let lines = panel(0);
        lines.append(&mono("In this report"));
        lines.append(&line("Income after costs", &self.money_str(t.total_income), false));
        lines.append(&line("Reliefs", &format!("−{}", self.money_str(t.total_reliefs)), false));
        lines.append(&line("Taxable income", &self.money_str(t.taxable_income), true));
        lines.append(&line("Estimated tax", &self.money_str(t.tax_due), false));
        lines.append(&line("Already deducted", &format!("−{}", self.money_str(t.tax_already_paid)), false));
        lines.append(&line(if t.balance >= 0 { "Still to pay" } else { "Overpaid" }, &self.money_str(t.balance.abs()), true));
        body.append(&lines);

        let preview = panel(0);
        let shown = label(&text, &["report-text"]);
        shown.set_selectable(true);
        shown.set_wrap_mode(gtk::pango::WrapMode::WordChar);
        preview.append(&shown);
        let group = adw::PreferencesGroup::builder().title("Preview").build();
        group.add(&preview);
        body.append(&group);
        body.append(&label("Reports never leave this device. Copy or save one when you choose.", &["caption", "dim-label"]));
        self.page("Reports", &format!("{} tax year", s.tax_year), &body, true, None)
    }

    fn save_report(&self, year: i32, text: &str) {
        let dialog = gtk::FileDialog::builder().title("Save summary").initial_name(format!("SimpleTax {year}.txt")).build();
        let (w, text) = (self.weak(), text.to_string());
        dialog.save(Some(&self.window), gtk::gio::Cancellable::NONE, move |picked| {
            // Closing the dialog is an error here too, and needs no message.
            let (Some(app), Ok(file)) = (w.upgrade(), picked) else { return };
            match file.replace_contents(text.as_bytes(), None, false, gtk::gio::FileCreateFlags::NONE, gtk::gio::Cancellable::NONE) {
                Ok(_) => app.toast(&format!("Saved {}", file.basename().unwrap_or_default().display())),
                Err(e) => app.toast(&format!("Couldn't save: {}", e.message())),
            }
        });
    }

    // ---- income -------------------------------------------------------------

    fn income_page(&self) -> adw::NavigationPage {
        let s = match self.summary() {
            Ok(s) => s,
            Err(e) => return self.error_page("Income", e),
        };
        let body = vbox(18);
        let head = panel(6);
        head.append(&mono(&format!("Income · {}", s.tax_year)));
        head.append(&money(s.total_gross, &self.currency, false, false));
        head.append(&label(&format!("{} after costs · {} already deducted", self.money_str(s.tax.total_income), self.money_str(s.tax.tax_already_paid)), &["dim-label"]));
        body.append(&head);

        for (kind, title, desc) in [(SourceKind::Salaried, "Jobs", "Salaried work. PAYE is taken before you're paid."), (SourceKind::Freelance, "Businesses and side income", "Freelance work and side hustles. Costs reduce the taxable profit.")] {
            let group = adw::PreferencesGroup::builder().title(title).description(desc).build();
            let mut any = false;
            for sy in s.sources.iter().filter(|sy| sy.source.kind == kind) {
                any = true;
                let detail = sy.source.detail.clone().unwrap_or_default();
                let paid = if kind == SourceKind::Salaried { "PAYE" } else { "WHT" };
                let sub = [detail, format!("{} records", sy.records), format!("{paid} {}", self.money_str(sy.credits))].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" · ");
                let r = row(&sy.source.name, &sub, &self.money_str(sy.gross), &format!("Net {}", self.money_str(sy.net)), Some(if kind == SourceKind::Salaried { "x-office-spreadsheet-symbolic" } else { "emblem-documents-symbolic" }), true);
                let (w, id) = (self.weak(), sy.source.id);
                r.connect_activated(move |_| {
                    if let Some(app) = w.upgrade() {
                        app.push_source(id);
                    }
                });
                group.add(&r);
            }
            if !any {
                group.add(&row("Nothing here this year", "", "", "", None, false));
            }
            body.append(&group);
        }
        self.page("Income", &format!("{} tax year", s.tax_year), &body, true, None)
    }

    fn push_source(&self, id: i64) {
        let year = self.year.get();
        let (s, sources) = match (self.summary(), self.session.sources()) {
            (Ok(s), Ok(src)) => (s, src),
            (Err(e), _) | (_, Err(e)) => return self.toast(&e.to_string()),
        };
        let Some(source) = sources.into_iter().find(|x| x.id == id) else { return };
        let sy = s.sources.iter().find(|x| x.source.id == id);
        let body = vbox(18);
        let salaried = source.kind == SourceKind::Salaried;

        let head = panel(0);
        head.append(&mono(&format!("{} · {}", if salaried { "Salaried" } else { "Freelance" }, year)));
        let g = sy.map(|x| x.gross).unwrap_or(0);
        let m = money(g, &self.currency, false, false);
        m.set_margin_top(6);
        m.set_margin_bottom(10);
        head.append(&m);
        if let Some(sy) = sy {
            head.append(&line(if salaried { "Gross pay" } else { "Payouts" }, &self.money_str(sy.gross), false));
            if salaried {
                head.append(&line("Pension, NHF and NHIS", &format!("−{}", self.money_str(sy.gross - sy.contribution)), false));
            } else {
                head.append(&line("Costs", &format!("−{}", self.money_str(sy.deductible_costs)), false));
            }
            head.append(&line("Counts towards income", &self.money_str(sy.contribution), true));
            head.append(&line(if salaried { "PAYE deducted" } else { "WHT deducted" }, &self.money_str(sy.credits), false));
            head.append(&line("Share of the year's tax", &format!("{} ({:.0}%)", self.money_str(sy.tax_share), sy.share * 100.0), false));
        }
        body.append(&head);

        if salaried {
            let group = adw::PreferencesGroup::builder().title("Payslips").build();
            let slips = self.session.payslips(Some(year)).unwrap_or_default();
            for p in slips.iter().filter(|p| p.source_id == id) {
                let sub = format!("PAYE {} · pension {}", self.money_str(p.paye_deducted), self.money_str(p.pension));
                group.add(&row(&p.period_label, &sub, &self.money_str(p.gross_pay), "", None, false));
            }
            body.append(&group);
        } else {
            let group = adw::PreferencesGroup::builder().title("Payouts").description("Open one to see the costs linked to it.").build();
            let payouts = self.session.payouts(Some(year)).unwrap_or_default();
            for p in payouts.iter().filter(|p| p.source_id == id) {
                let sub = [Some(short_date(&p.date)), p.description.clone()].into_iter().flatten().collect::<Vec<_>>().join(" · ");
                let note = if p.gross_amount == 0 { "No amount yet".to_string() } else if p.wht_deducted > 0 { format!("WHT {}", self.money_str(p.wht_deducted)) } else { String::new() };
                let amount = if p.gross_amount == 0 { "—".to_string() } else { self.money_str(p.gross_amount) };
                let r = row(&p.client, &sub, &amount, &note, None, true);
                let (w, pid) = (self.weak(), p.id);
                r.connect_activated(move |_| {
                    if let Some(app) = w.upgrade() {
                        app.push_payout(pid);
                    }
                });
                group.add(&r);
            }
            body.append(&group);
        }

        let costs: Vec<Expense> = self.session.expenses(Some(year)).unwrap_or_default().into_iter().filter(|e| e.source_id == id).collect();
        if !costs.is_empty() {
            let group = adw::PreferencesGroup::builder().title("Costs").description(if salaried { "Tracked only: a job's costs don't reduce PAYE income." } else { "" }).build();
            for e in &costs {
                group.add(&row(&e.description, &format!("{} · {}", short_date(&e.date), category_label(&e.category)), &self.money_str(e.amount), "", None, false));
            }
            body.append(&group);
        }
        let detail = source.detail.clone().unwrap_or_default();
        self.nav.push(&self.page(&source.name, &detail, &body, false, None));
    }

    fn push_payout(&self, id: i64) {
        let d = match self.session.payout_detail(id) {
            Ok(d) => d,
            Err(e) => return self.toast(&e.to_string()),
        };
        let p = &d.payout;
        let body = vbox(18);
        let head = panel(0);
        head.append(&mono(&format!("Payout · {}", short_date(&p.date))));
        let m = money(d.net, &self.currency, false, false);
        m.set_margin_top(6);
        head.append(&m);
        let l = label("kept after the costs linked to this job", &["dim-label"]);
        l.set_margin_bottom(10);
        head.append(&l);
        head.append(&line("Gross received", &self.money_str(p.gross_amount), false));
        head.append(&line("Linked job costs", &format!("−{}", self.money_str(d.linked_total)), false));
        head.append(&line("Net kept", &self.money_str(d.net), true));
        head.append(&line("Withholding credit (offsets your tax bill, not subtracted)", &self.money_str(p.wht_deducted), false));
        body.append(&head);
        if let Some(desc) = &p.description {
            body.append(&label(desc, &["dim-label"]));
        }
        let group = adw::PreferencesGroup::builder().title("Linked costs").description("Costs incurred for this job. They still count once, against the business.").build();
        for e in &d.linked_expenses {
            let sub = [Some(short_date(&e.date)), e.vendor.clone(), Some(category_label(&e.category))].into_iter().flatten().collect::<Vec<_>>().join(" · ");
            group.add(&row(&e.description, &sub, &self.money_str(e.amount), "", None, false));
        }
        if d.linked_expenses.is_empty() {
            group.add(&row("No costs linked", "Link one when you add an expense.", "", "", None, false));
        }
        body.append(&group);
        self.nav.push(&self.page(&p.client, &short_date(&p.date), &body, false, None));
    }

    // ---- expenses -----------------------------------------------------------

    fn expenses_page(&self) -> adw::NavigationPage {
        let year = self.year.get();
        let (mut list, sources) = match (self.session.expenses(Some(year)), self.session.sources()) {
            (Ok(e), Ok(s)) => (e, s),
            (Err(e), _) | (_, Err(e)) => return self.error_page("Expenses", e),
        };
        list.sort_by(|a, b| b.date.cmp(&a.date).then(b.id.cmp(&a.id)));
        let names: HashMap<i64, String> = sources.iter().map(|s| (s.id, s.name.clone())).collect();
        let total: i64 = list.iter().map(|e| e.amount).sum();

        let body = vbox(18);
        let head = panel(6);
        head.append(&mono(&format!("Costs · {year}")));
        head.append(&money(total, &self.currency, false, false));
        head.append(&label(&format!("{} expenses. A business's costs reduce its taxable profit.", list.len()), &["dim-label"]));
        body.append(&head);

        let mut month = String::new();
        let mut group: Option<adw::PreferencesGroup> = None;
        for e in &list {
            let m = month_title(&e.date);
            if m != month {
                if let Some(g) = group.take() {
                    body.append(&g);
                }
                let sum: i64 = list.iter().filter(|x| month_title(&x.date) == m).map(|x| x.amount).sum();
                let g = adw::PreferencesGroup::builder().title(&m).build();
                g.set_header_suffix(Some(&label(&self.money_str(sum), &["tnum", "dim-label"])));
                group = Some(g);
                month = m;
            }
            let sub = [Some(short_date(&e.date)), names.get(&e.source_id).cloned(), e.vendor.clone(), Some(category_label(&e.category))].into_iter().flatten().collect::<Vec<_>>().join(" · ");
            let note = if e.payout_id.is_some() { "Linked to a payout" } else { "" };
            group.as_ref().unwrap().add(&row(&e.description, &sub, &self.money_str(e.amount), note, None, false));
        }
        if let Some(g) = group {
            body.append(&g);
        }
        if list.is_empty() {
            body.append(&adw::StatusPage::builder().icon_name("emblem-documents-symbolic").title("No expenses this year").description("Add what you spend to run a business. Ctrl+N works anywhere.").build());
        }

        let add = gtk::Button::builder().icon_name("list-add-symbolic").tooltip_text("Add expense (Ctrl+N)").build();
        add.add_css_class("suggested-action");
        let w = self.weak();
        add.connect_clicked(move |_| {
            if let Some(app) = w.upgrade() {
                app.add_expense_dialog();
            }
        });
        self.page("Expenses", &format!("{year} tax year"), &body, true, Some(add))
    }

    fn add_expense_dialog(&self) {
        let sources = self.session.sources().unwrap_or_default().into_iter().filter(|s| !s.archived).collect::<Vec<_>>();
        if sources.is_empty() {
            return self.toast("Add a job or a business first.");
        }
        let (_, today) = today();
        let dialog = adw::Dialog::builder().title("New expense").content_width(480).build();

        let what = adw::EntryRow::builder().title("What was it for").build();
        let amount = adw::EntryRow::builder().title(format!("Amount ({})", simpletax_core::money::currency_symbol(&self.currency))).input_purpose(gtk::InputPurpose::Number).build();
        let date = adw::EntryRow::builder().title("Date").text(&today).build();
        let vendor = adw::EntryRow::builder().title("Paid to (optional)").build();
        // Enter in any field saves.
        for e in [&what, &amount, &date, &vendor] {
            e.set_activates_default(true);
        }

        let source_names: Vec<String> = sources.iter().map(|s| s.name.clone()).collect();
        let source_row = adw::ComboRow::builder().title("Business").model(&gtk::StringList::new(&source_names.iter().map(String::as_str).collect::<Vec<_>>())).build();
        if let Some(i) = sources.iter().position(|s| s.kind == SourceKind::Freelance) {
            source_row.set_selected(i as u32);
        }
        let cat_row = adw::ComboRow::builder().title("Category").model(&gtk::StringList::new(&CATEGORIES.iter().map(|c| c.1).collect::<Vec<_>>())).build();
        let payout_row = adw::ComboRow::builder().title("For a payout").subtitle("Optional: the job this cost was for").build();
        let payout_ids: Rc<RefCell<Vec<Option<i64>>>> = Rc::default();

        let fill_payouts = {
            let (session, sources, payout_row, ids, cur) = (self.session.clone(), sources.clone(), payout_row.clone(), payout_ids.clone(), self.currency.clone());
            move |idx: u32| {
                let sid = sources.get(idx as usize).map(|s| s.id).unwrap_or(0);
                let payouts: Vec<_> = session.payouts(None).unwrap_or_default().into_iter().filter(|p| p.source_id == sid).collect();
                let mut labels = vec!["None".to_string()];
                let mut v = vec![None];
                for p in payouts.iter().rev() {
                    labels.push(format!("{} · {} · {}", p.client, short_date(&p.date), format_money(p.gross_amount, &cur)));
                    v.push(Some(p.id));
                }
                payout_row.set_sensitive(v.len() > 1);
                payout_row.set_model(Some(&gtk::StringList::new(&labels.iter().map(String::as_str).collect::<Vec<_>>())));
                payout_row.set_selected(0);
                *ids.borrow_mut() = v;
            }
        };
        fill_payouts(source_row.selected());
        source_row.connect_selected_notify(move |r| fill_payouts(r.selected()));

        let g1 = adw::PreferencesGroup::new();
        g1.add(&what);
        g1.add(&amount);
        g1.add(&date);
        let g2 = adw::PreferencesGroup::new();
        g2.add(&source_row);
        g2.add(&cat_row);
        g2.add(&payout_row);
        g2.add(&vendor);
        let error = label("", &["error"]);
        error.set_visible(false);
        let page = adw::PreferencesPage::new();
        page.add(&g1);
        page.add(&g2);
        let content = vbox(0);
        content.append(&page);
        error.set_margin_start(24);
        error.set_margin_end(24);
        error.set_margin_bottom(16);
        content.append(&error);

        let cancel = gtk::Button::with_label("Cancel");
        let save = gtk::Button::with_label("Save");
        save.add_css_class("suggested-action");
        let header = adw::HeaderBar::builder().show_start_title_buttons(false).show_end_title_buttons(false).build();
        header.pack_start(&cancel);
        header.pack_end(&save);
        let tv = adw::ToolbarView::new();
        tv.add_top_bar(&header);
        tv.set_content(Some(&content));
        dialog.set_child(Some(&tv));
        dialog.set_default_widget(Some(&save));
        dialog.set_focus(Some(&what));

        let d = dialog.clone();
        cancel.connect_clicked(move |_| {
            d.close();
        });
        let (w, d) = (self.weak(), dialog.clone());
        save.connect_clicked(move |_| {
            let Some(app) = w.upgrade() else { return };
            let fail = |m: &str| {
                error.set_label(m);
                error.set_visible(true);
            };
            let cleaned: String = amount.text().chars().filter(|c| c.is_ascii_digit() || *c == '.').collect();
            let Ok(naira) = cleaned.parse::<f64>() else { return fail("Enter the amount, like 18,000.") };
            if naira <= 0.0 {
                return fail("The amount has to be more than zero.");
            }
            let description = what.text().trim().to_string();
            if description.is_empty() {
                return fail("Say what the expense was for.");
            }
            let v = vendor.text().trim().to_string();
            let e = Expense {
                id: 0,
                source_id: sources[source_row.selected() as usize].id,
                date: date.text().trim().to_string(),
                description,
                vendor: (!v.is_empty()).then_some(v),
                amount: to_kobo(naira),
                category: CATEGORIES[cat_row.selected() as usize].0.to_string(),
                payout_id: payout_ids.borrow().get(payout_row.selected() as usize).copied().flatten(),
            };
            match app.session.save_expense(e) {
                Ok(saved) => {
                    d.close();
                    if let Some(y) = simpletax_core::tax_year_of(&saved.date) {
                        app.year.set(y);
                    }
                    app.go(Section::Expenses);
                    app.toast(&format!("Saved {}", app.money_str(saved.amount)));
                }
                Err(err) => fail(&err.to_string()),
            }
        });
        dialog.present(Some(&self.window));
    }

    // ---- reliefs ------------------------------------------------------------

    fn reliefs_page(&self) -> adw::NavigationPage {
        let year = self.year.get();
        let (s, reliefs) = match (self.summary(), self.session.reliefs(Some(year))) {
            (Ok(s), Ok(r)) => (s, r),
            (Err(e), _) | (_, Err(e)) => return self.error_page("Reliefs", e),
        };
        let t = &s.tax;
        let body = vbox(18);
        let head = panel(0);
        head.append(&mono(&format!("Reliefs · {year}")));
        let m = money(t.total_reliefs, &self.currency, false, false);
        m.set_margin_top(6);
        head.append(&m);
        let l = label("taken off your income before tax is worked out", &["dim-label"]);
        l.set_margin_bottom(10);
        head.append(&l);
        head.append(&line("Pension, NHF and NHIS", &self.money_str(t.statutory_deductions), false));
        head.append(&line("Rent relief", &self.money_str(t.rent_relief), false));
        head.append(&line("Other reliefs", &self.money_str(t.other_reliefs), false));
        head.append(&line("Total", &self.money_str(t.total_reliefs), true));
        body.append(&head);

        let group = adw::PreferencesGroup::builder().title("What you've claimed").description("Rent relief is a share of the rent you paid, up to a cap.").build();
        for r in &reliefs {
            let note = if r.kind == ReliefKind::Rent { format!("Relief {}", self.money_str(t.rent_relief)) } else { String::new() };
            let title = if r.kind == ReliefKind::Rent { "Rent paid".to_string() } else { relief_label(r.kind).to_string() };
            group.add(&row(&title, &r.detail, &self.money_str(r.amount), &note, None, false));
        }
        if reliefs.is_empty() {
            group.add(&row("No reliefs this year", "Rent, life assurance and mortgage interest can lower your tax.", "", "", None, false));
        }
        body.append(&group);
        self.page("Reliefs", &format!("{year} tax year"), &body, true, None)
    }
}

// ---- lock screen ------------------------------------------------------------

fn lock_frame(window: &adw::ApplicationWindow, status: adw::StatusPage) {
    let tv = adw::ToolbarView::new();
    let header = adw::HeaderBar::new();
    header.set_show_title(false);
    tv.add_top_bar(&header);
    tv.set_content(Some(&gtk::ScrolledWindow::builder().child(&status).vexpand(true).hscrollbar_policy(gtk::PolicyType::Never).build()));
    window.set_content(Some(&tv));
}

fn form_column(groups: &[&gtk::Widget]) -> adw::Clamp {
    let b = vbox(18);
    for g in groups {
        b.append(*g);
    }
    adw::Clamp::builder().maximum_size(380).child(&b).build()
}

pub fn show_lock(window: &adw::ApplicationWindow, vault: Arc<Vault>) {
    // Drop any unlocked session first.
    CURRENT.with(|c| c.borrow_mut().take());
    let profiles = vault.profiles().unwrap_or_default();
    if profiles.is_empty() {
        return show_create(window, vault, false);
    }

    let group = adw::PreferencesGroup::new();
    let picker = adw::ComboRow::builder().title("Profile").model(&gtk::StringList::new(&profiles.iter().map(|p| p.name.as_str()).collect::<Vec<_>>())).build();
    if profiles.len() > 1 {
        group.add(&picker);
    }
    let pass = adw::PasswordEntryRow::builder().title("Passcode").input_purpose(gtk::InputPurpose::Pin).build();
    group.add(&pass);
    let error = label("", &["error"]);
    error.set_visible(false);
    error.set_xalign(0.5);
    let unlock = gtk::Button::with_label("Unlock");
    unlock.add_css_class("pill");
    unlock.add_css_class("suggested-action");
    unlock.set_halign(gtk::Align::Center);
    let other = gtk::Button::with_label("New profile");
    other.add_css_class("flat");
    other.set_halign(gtk::Align::Center);

    let title = if profiles.len() == 1 { format!("Welcome back, {}", profiles[0].name.split(' ').next().unwrap_or("")) } else { "Welcome back".into() };
    let status = adw::StatusPage::builder()
        .icon_name(crate::APP_ID)
        .title(glib_escape(&title))
        .description("Your records are locked. Enter your 6-digit passcode to open them.")
        .child(&form_column(&[group.upcast_ref(), error.upcast_ref(), unlock.upcast_ref(), other.upcast_ref()]))
        .build();

    let attempt = {
        let (window, vault, pass, error) = (window.clone(), vault.clone(), pass.clone(), error.clone());
        Rc::new(move || {
            let p = &profiles[picker.selected() as usize];
            match vault.unlock(p.id.clone(), pass.text().to_string()) {
                Ok(session) => App::start(&window, vault.clone(), session, ""),
                Err(e) => {
                    pass.set_text("");
                    error.set_label(&e.to_string());
                    error.set_visible(true);
                    pass.grab_focus();
                }
            }
        })
    };
    let a = attempt.clone();
    unlock.connect_clicked(move |_| a());
    pass.connect_entry_activated(move |_| attempt());
    let (w, v) = (window.clone(), vault.clone());
    other.connect_clicked(move |_| show_create(&w, v.clone(), true));
    lock_frame(window, status);
    pass.grab_focus();
}

fn show_create(window: &adw::ApplicationWindow, vault: Arc<Vault>, can_go_back: bool) {
    let group = adw::PreferencesGroup::new();
    let name = adw::EntryRow::builder().title("Your name").build();
    let pass = adw::PasswordEntryRow::builder().title("6-digit passcode").input_purpose(gtk::InputPurpose::Pin).build();
    let again = adw::PasswordEntryRow::builder().title("Passcode again").input_purpose(gtk::InputPurpose::Pin).build();
    group.add(&name);
    group.add(&pass);
    group.add(&again);
    let extras = adw::PreferencesGroup::new();
    let demo = adw::SwitchRow::builder().title("Add example data").subtitle("A salary, a design studio and some costs to look around with").build();
    extras.add(&demo);
    let error = label("", &["error"]);
    error.set_visible(false);
    error.set_xalign(0.5);
    let create = gtk::Button::with_label("Create profile");
    create.add_css_class("pill");
    create.add_css_class("suggested-action");
    create.set_halign(gtk::Align::Center);
    let mut items: Vec<gtk::Widget> = vec![group.clone().upcast(), extras.upcast(), error.clone().upcast(), create.clone().upcast()];
    let back = gtk::Button::with_label("Back to unlock");
    back.add_css_class("flat");
    back.set_halign(gtk::Align::Center);
    if can_go_back {
        items.push(back.clone().upcast());
    }
    let status = adw::StatusPage::builder()
        .icon_name(crate::APP_ID)
        .title("Welcome to SimpleTax")
        .description("Keep your income, costs and reliefs in one place and see your tax as you go. Everything stays on this device, encrypted with your passcode.")
        .child(&form_column(&items.iter().collect::<Vec<_>>()))
        .build();

    let (w, v, focus) = (window.clone(), vault.clone(), name.clone());
    create.connect_clicked(move |_| {
        let fail = |m: &str| {
            error.set_label(m);
            error.set_visible(true);
        };
        let n = name.text().trim().to_string();
        let p = pass.text().to_string();
        if n.is_empty() {
            return fail("Add your name.");
        }
        if p.len() != 6 || !p.chars().all(|c| c.is_ascii_digit()) {
            return fail("The passcode is 6 digits.");
        }
        if p != again.text().as_str() {
            return fail("The two passcodes don't match.");
        }
        match v.create_profile(n, "NGN".into(), p) {
            Ok(session) => {
                if demo.is_active() {
                    if let Err(e) = session.seed_demo() {
                        return fail(&e.to_string());
                    }
                }
                App::start(&w, v.clone(), session, "");
            }
            Err(e) => fail(&e.to_string()),
        }
    });
    let (w, v) = (window.clone(), vault);
    back.connect_clicked(move |_| show_lock(&w, v.clone()));
    lock_frame(window, status);
    focus.grab_focus();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summary_text_matches_the_records() {
        let dir = std::env::temp_dir().join(format!("simpletax-report-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let vault = Vault::open(dir.join("t.db").to_string_lossy().into_owned()).unwrap();
        let session = vault.create_profile("Ada".into(), "NGN".into(), "246810".into()).unwrap();
        session.seed_demo().unwrap();
        let s = session.summary(2026).unwrap();
        let text = summary_text(&s, "Ada", "NGN");
        std::fs::remove_dir_all(&dir).ok();

        assert!(text.starts_with("SimpleTax summary · 2026 tax year · Ada\n\nIncome after costs  ₦"), "{text}");
        assert!(text.contains(&format!("\nEstimated tax       {}\n", format_money(s.tax.tax_due, "NGN"))), "{text}");
        assert!(text.contains(&format!("\nStill to pay        {}\n", format_money(s.tax.balance, "NGN"))), "{text}");
        for x in &s.sources {
            assert!(text.contains(&format!("{}: gross {}", x.source.name, format_money(x.gross, "NGN"))), "{text}");
        }
    }
}
