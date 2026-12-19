//! Encrypted local storage (SQLite). Only what's needed to find records stays
//! readable (kind, tax year, source); names, amounts and notes are sealed.

use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{de::DeserializeOwned, Serialize};

use crate::crypto::{self, Key, SALT_LEN};
use crate::model::*;
use crate::money::tax_year_of;
use crate::tax::{allocate, compute_tax, FreelanceInput, TaxInputs};
use crate::CoreError;

const SCHEMA: &str = "
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  salt BLOB NOT NULL,
  wrapped_key BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  id INTEGER PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  tax_year INTEGER,
  source_id INTEGER,
  payload BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS records_by_year ON records(profile_id, kind, tax_year);
";

type Db = Arc<Mutex<Connection>>;

fn lock(db: &Db) -> MutexGuard<'_, Connection> {
    db.lock().unwrap_or_else(|e| e.into_inner())
}

fn valid_passcode(p: &str) -> Result<(), CoreError> {
    if p.len() == 6 && p.bytes().all(|b| b.is_ascii_digit()) {
        Ok(())
    } else {
        Err(CoreError::Invalid { message: "The passcode is 6 digits.".into() })
    }
}

/// The data folder: lists profiles and opens them.
#[cfg_attr(feature = "ffi", derive(uniffi::Object))]
pub struct Vault {
    db: Db,
}

#[cfg_attr(feature = "ffi", uniffi::export)]
impl Vault {
    /// Opens (or creates) the database at `path`. ":memory:" for a throwaway one.
    #[cfg_attr(feature = "ffi", uniffi::constructor)]
    pub fn open(path: String) -> Result<Arc<Self>, CoreError> {
        let conn = Connection::open(&path)?;
        conn.execute_batch(SCHEMA)?;
        Ok(Arc::new(Vault { db: Arc::new(Mutex::new(conn)) }))
    }

    pub fn profiles(&self) -> Result<Vec<Profile>, CoreError> {
        let c = lock(&self.db);
        let mut st = c.prepare_cached("SELECT id, name, currency FROM profiles ORDER BY created_at")?;
        let rows = st.query_map([], |r| Ok(Profile { id: r.get(0)?, name: r.get(1)?, currency: r.get(2)? }))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn create_profile(&self, name: String, currency: String, passcode: String) -> Result<Arc<Session>, CoreError> {
        valid_passcode(&passcode)?;
        let name = name.trim().to_string();
        if name.is_empty() {
            return Err(CoreError::Invalid { message: "Add a name.".into() });
        }
        let id = crypto::random::<8>().iter().map(|b| format!("{b:02x}")).collect::<String>();
        let salt = crypto::random::<SALT_LEN>();
        let data_key: Key = crypto::random();
        let wrapped = crypto::seal(&crypto::derive_key(&passcode, &salt), id.as_bytes(), &data_key);
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
        lock(&self.db).execute(
            "INSERT INTO profiles (id, name, currency, salt, wrapped_key, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![id, name, currency, &salt[..], wrapped, now],
        )?;
        Ok(Arc::new(Session { db: self.db.clone(), profile: Profile { id, name, currency }, key: data_key }))
    }

    /// The passcode unwraps the profile's data key; a wrong one fails the tag check.
    pub fn unlock(&self, profile_id: String, passcode: String) -> Result<Arc<Session>, CoreError> {
        let row = lock(&self.db)
            .query_row("SELECT name, currency, salt, wrapped_key FROM profiles WHERE id = ?1", [&profile_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Vec<u8>>(2)?, r.get::<_, Vec<u8>>(3)?))
            })
            .optional()?
            .ok_or(CoreError::NotFound)?;
        let (name, currency, salt, wrapped) = row;
        let raw = crypto::open(&crypto::derive_key(&passcode, &salt), profile_id.as_bytes(), &wrapped).map_err(|_| CoreError::WrongPasscode)?;
        let key: Key = raw.try_into().map_err(|_| CoreError::Corrupt)?;
        Ok(Arc::new(Session { db: self.db.clone(), profile: Profile { id: profile_id, name, currency }, key }))
    }

    pub fn delete_profile(&self, profile_id: String) -> Result<(), CoreError> {
        lock(&self.db).execute("DELETE FROM profiles WHERE id = ?1", [profile_id])?;
        Ok(())
    }
}

/// An unlocked profile. Dropping it locks the profile again: the data key
/// only lives here.
#[cfg_attr(feature = "ffi", derive(uniffi::Object))]
pub struct Session {
    db: Db,
    profile: Profile,
    key: Key,
}

const SOURCE: &str = "source";
const PAYSLIP: &str = "payslip";
const PAYOUT: &str = "payout";
const EXPENSE: &str = "expense";
const RELIEF: &str = "relief";

// Generic sealed-record plumbing (not exported).
impl Session {
    fn aad(&self, kind: &str) -> Vec<u8> {
        format!("{}:{}", self.profile.id, kind).into_bytes()
    }

    fn seal<T: Serialize>(&self, kind: &str, rec: &T) -> Result<Vec<u8>, CoreError> {
        let json = serde_json::to_vec(rec).map_err(|e| CoreError::Invalid { message: e.to_string() })?;
        Ok(crypto::seal(&self.key, &self.aad(kind), &json))
    }

    fn unseal<T: DeserializeOwned>(&self, kind: &str, payload: &[u8]) -> Result<T, CoreError> {
        let json = crypto::open(&self.key, &self.aad(kind), payload)?;
        serde_json::from_slice(&json).map_err(|_| CoreError::Corrupt)
    }

    fn put<T: Serialize>(&self, kind: &str, id: i64, year: Option<i32>, source: Option<i64>, rec: &T) -> Result<i64, CoreError> {
        let payload = self.seal(kind, rec)?;
        let c = lock(&self.db);
        if id == 0 {
            c.prepare_cached("INSERT INTO records (profile_id, kind, tax_year, source_id, payload) VALUES (?1, ?2, ?3, ?4, ?5)")?
                .execute(params![self.profile.id, kind, year, source, payload])?;
            Ok(c.last_insert_rowid())
        } else {
            let n = c
                .prepare_cached("UPDATE records SET tax_year = ?1, source_id = ?2, payload = ?3 WHERE id = ?4 AND profile_id = ?5 AND kind = ?6")?
                .execute(params![year, source, payload, id, self.profile.id, kind])?;
            if n == 0 {
                return Err(CoreError::NotFound);
            }
            Ok(id)
        }
    }

    fn rows(&self, kind: &str, year: Option<i32>) -> Result<Vec<(i64, Vec<u8>)>, CoreError> {
        let c = lock(&self.db);
        let mut st = c.prepare_cached(
            "SELECT id, payload FROM records WHERE profile_id = ?1 AND kind = ?2 AND (?3 IS NULL OR tax_year = ?3) ORDER BY id",
        )?;
        let rows = st.query_map(params![self.profile.id, kind, year], |r| Ok((r.get(0)?, r.get(1)?)))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    fn all<T: DeserializeOwned>(&self, kind: &str, year: Option<i32>, set_id: impl Fn(&mut T, i64)) -> Result<Vec<T>, CoreError> {
        self.rows(kind, year)?
            .into_iter()
            .map(|(id, p)| {
                let mut t: T = self.unseal(kind, &p)?;
                set_id(&mut t, id);
                Ok(t)
            })
            .collect()
    }

    fn one<T: DeserializeOwned>(&self, kind: &str, id: i64, set_id: impl Fn(&mut T, i64)) -> Result<T, CoreError> {
        let p: Vec<u8> = lock(&self.db)
            .query_row("SELECT payload FROM records WHERE id = ?1 AND profile_id = ?2 AND kind = ?3", params![id, self.profile.id, kind], |r| r.get(0))
            .optional()?
            .ok_or(CoreError::NotFound)?;
        let mut t: T = self.unseal(kind, &p)?;
        set_id(&mut t, id);
        Ok(t)
    }

    fn remove(&self, kind: &str, id: i64) -> Result<(), CoreError> {
        let n = lock(&self.db).execute("DELETE FROM records WHERE id = ?1 AND profile_id = ?2 AND kind = ?3", params![id, self.profile.id, kind])?;
        if n == 0 {
            Err(CoreError::NotFound)
        } else {
            Ok(())
        }
    }

    fn year_of(date: &str) -> Result<i32, CoreError> {
        tax_year_of(date).ok_or_else(|| CoreError::Invalid { message: format!("'{date}' is not a date like 2026-09-24.") })
    }

    fn check_source(&self, id: i64) -> Result<Source, CoreError> {
        self.one(SOURCE, id, |s: &mut Source, id| s.id = id)
    }
}

#[cfg_attr(feature = "ffi", uniffi::export)]
impl Session {
    pub fn profile(&self) -> Profile {
        self.profile.clone()
    }

    // ---- sources ------------------------------------------------------------

    pub fn sources(&self) -> Result<Vec<Source>, CoreError> {
        self.all(SOURCE, None, |s: &mut Source, id| s.id = id)
    }

    pub fn save_source(&self, source: Source) -> Result<Source, CoreError> {
        if source.name.trim().is_empty() {
            return Err(CoreError::Invalid { message: "Add a name.".into() });
        }
        let id = self.put(SOURCE, source.id, None, None, &source)?;
        Ok(Source { id, ..source })
    }

    /// Only a source with no records can be deleted; archive the others.
    pub fn delete_source(&self, id: i64) -> Result<(), CoreError> {
        let used: i64 = lock(&self.db).query_row("SELECT COUNT(*) FROM records WHERE profile_id = ?1 AND source_id = ?2", params![self.profile.id, id], |r| r.get(0))?;
        if used > 0 {
            return Err(CoreError::Invalid { message: "This source has records. Archive it instead.".into() });
        }
        self.remove(SOURCE, id)
    }

    // ---- payslips -----------------------------------------------------------

    pub fn payslips(&self, tax_year: Option<i32>) -> Result<Vec<Payslip>, CoreError> {
        self.all(PAYSLIP, tax_year, |s: &mut Payslip, id| s.id = id)
    }

    pub fn save_payslip(&self, p: Payslip) -> Result<Payslip, CoreError> {
        if self.check_source(p.source_id)?.kind != SourceKind::Salaried {
            return Err(CoreError::Invalid { message: "Payslips belong to a salaried source.".into() });
        }
        let id = self.put(PAYSLIP, p.id, Some(p.tax_year), Some(p.source_id), &p)?;
        Ok(Payslip { id, ..p })
    }

    pub fn delete_payslip(&self, id: i64) -> Result<(), CoreError> {
        self.remove(PAYSLIP, id)
    }

    // ---- payouts ------------------------------------------------------------

    pub fn payouts(&self, tax_year: Option<i32>) -> Result<Vec<Payout>, CoreError> {
        let mut v = self.all(PAYOUT, tax_year, |s: &mut Payout, id| s.id = id)?;
        v.sort_by(|a, b| b.date.cmp(&a.date));
        Ok(v)
    }

    pub fn save_payout(&self, p: Payout) -> Result<Payout, CoreError> {
        if self.check_source(p.source_id)?.kind != SourceKind::Freelance {
            return Err(CoreError::Invalid { message: "Payouts belong to a freelance source.".into() });
        }
        let id = self.put(PAYOUT, p.id, Some(Self::year_of(&p.date)?), Some(p.source_id), &p)?;
        Ok(Payout { id, ..p })
    }

    /// Its linked costs stay, as overheads.
    pub fn delete_payout(&self, id: i64) -> Result<(), CoreError> {
        for mut e in self.expenses(None)?.into_iter().filter(|e| e.payout_id == Some(id)) {
            e.payout_id = None;
            self.save_expense(e)?;
        }
        self.remove(PAYOUT, id)
    }

    pub fn payout_detail(&self, id: i64) -> Result<PayoutDetail, CoreError> {
        let payout: Payout = self.one(PAYOUT, id, |s: &mut Payout, id| s.id = id)?;
        let linked_expenses: Vec<Expense> = self.expenses(None)?.into_iter().filter(|e| e.payout_id == Some(id)).collect();
        let linked_total = linked_expenses.iter().map(|e| e.amount).sum();
        Ok(PayoutDetail { net: payout.gross_amount - linked_total, payout, linked_expenses, linked_total })
    }

    // ---- expenses -----------------------------------------------------------

    pub fn expenses(&self, tax_year: Option<i32>) -> Result<Vec<Expense>, CoreError> {
        let mut v = self.all(EXPENSE, tax_year, |s: &mut Expense, id| s.id = id)?;
        v.sort_by(|a, b| b.date.cmp(&a.date));
        Ok(v)
    }

    pub fn save_expense(&self, e: Expense) -> Result<Expense, CoreError> {
        self.check_source(e.source_id)?;
        if e.description.trim().is_empty() {
            return Err(CoreError::Invalid { message: "Say what the cost was for.".into() });
        }
        if let Some(p) = e.payout_id {
            let payout: Payout = self.one(PAYOUT, p, |s: &mut Payout, id| s.id = id)?;
            if payout.source_id != e.source_id {
                return Err(CoreError::Invalid { message: "A linked payout must be from the same source.".into() });
            }
        }
        let id = self.put(EXPENSE, e.id, Some(Self::year_of(&e.date)?), Some(e.source_id), &e)?;
        Ok(Expense { id, ..e })
    }

    pub fn delete_expense(&self, id: i64) -> Result<(), CoreError> {
        self.remove(EXPENSE, id)
    }

    // ---- reliefs ------------------------------------------------------------

    pub fn reliefs(&self, tax_year: Option<i32>) -> Result<Vec<Relief>, CoreError> {
        self.all(RELIEF, tax_year, |s: &mut Relief, id| s.id = id)
    }

    pub fn save_relief(&self, r: Relief) -> Result<Relief, CoreError> {
        let id = self.put(RELIEF, r.id, Some(r.tax_year), None, &r)?;
        Ok(Relief { id, ..r })
    }

    pub fn delete_relief(&self, id: i64) -> Result<(), CoreError> {
        self.remove(RELIEF, id)
    }

    // ---- years and summary --------------------------------------------------

    /// Years with records, newest first; always includes `current_year`.
    pub fn years(&self, current_year: i32) -> Result<Vec<i32>, CoreError> {
        let c = lock(&self.db);
        let mut st = c.prepare_cached("SELECT DISTINCT tax_year FROM records WHERE profile_id = ?1 AND tax_year IS NOT NULL")?;
        let mut years: Vec<i32> = st.query_map([&self.profile.id], |r| r.get(0))?.collect::<Result<_, _>>()?;
        if !years.contains(&current_year) {
            years.push(current_year);
        }
        years.sort_unstable_by(|a, b| b.cmp(a));
        Ok(years)
    }

    /// The year's tax position and each source's part in it (records.service.ts computeSummary).
    pub fn summary(&self, tax_year: i32) -> Result<Summary, CoreError> {
        let sources = self.sources()?;
        let payouts = self.payouts(Some(tax_year))?;
        let expenses = self.expenses(Some(tax_year))?;
        let payslips = self.payslips(Some(tax_year))?;
        let reliefs = self.reliefs(Some(tax_year))?;
        Ok(summarize(tax_year, &sources, &payouts, &expenses, &payslips, &reliefs))
    }

    /// Fills this profile with the board's example data (scripts/seed-demo.mts).
    pub fn seed_demo(&self) -> Result<(), CoreError> {
        crate::demo::seed(self)
    }
}

pub(crate) fn summarize(tax_year: i32, sources: &[Source], payouts: &[Payout], expenses: &[Expense], payslips: &[Payslip], reliefs: &[Relief]) -> Summary {
    let freelance: HashSet<i64> = sources.iter().filter(|s| s.kind == SourceKind::Freelance).map(|s| s.id).collect();
    let relief = |k: ReliefKind| reliefs.iter().filter(|r| r.kind == k).map(|r| r.amount).sum::<i64>();
    let linked: i64 = expenses.iter().filter(|e| e.payout_id.is_some()).map(|e| e.amount).sum();
    let overhead: i64 = expenses.iter().filter(|e| e.payout_id.is_none() && freelance.contains(&e.source_id)).map(|e| e.amount).sum();
    let sum = |f: fn(&Payslip) -> i64| payslips.iter().map(f).sum::<i64>();

    let tax = compute_tax(&TaxInputs {
        tax_year,
        employment_gross: sum(|p| p.gross_pay),
        paye_already_paid: sum(|p| p.paye_deducted),
        pension: sum(|p| p.pension) + relief(ReliefKind::Pension),
        nhf: sum(|p| p.nhf) + relief(ReliefKind::Nhf),
        nhis: sum(|p| p.nhis) + relief(ReliefKind::Nhis),
        life_assurance: relief(ReliefKind::LifeAssurance),
        side_income_gross: payouts.iter().map(|p| p.gross_amount).sum(),
        linked_expenses: linked,
        overhead_expenses: overhead,
        freelance: Some(
            sources
                .iter()
                .filter(|s| s.kind == SourceKind::Freelance)
                .map(|s| FreelanceInput {
                    gross: payouts.iter().filter(|p| p.source_id == s.id).map(|p| p.gross_amount).sum(),
                    deductible_expenses: expenses.iter().filter(|e| e.source_id == s.id).map(|e| e.amount).sum(),
                })
                .collect(),
        ),
        wht_already_paid: payouts.iter().map(|p| p.wht_deducted).sum(),
        annual_rent: relief(ReliefKind::Rent),
        mortgage_interest: relief(ReliefKind::MortgageInterest),
    });

    let mut rows: Vec<SourceYear> = sources
        .iter()
        .map(|s| {
            let pay: Vec<&Payslip> = payslips.iter().filter(|x| x.source_id == s.id).collect();
            let outs: Vec<&Payout> = payouts.iter().filter(|x| x.source_id == s.id).collect();
            let spent: Vec<&Expense> = expenses.iter().filter(|x| x.source_id == s.id).collect();
            let salaried = s.kind == SourceKind::Salaried;
            let gross = if salaried { pay.iter().map(|x| x.gross_pay).sum() } else { outs.iter().map(|x| x.gross_amount).sum::<i64>() };
            let costs: i64 = spent.iter().map(|x| x.amount).sum();
            let deductible = if salaried { 0 } else { costs };
            SourceYear {
                source: s.clone(),
                gross,
                costs,
                deductible_costs: deductible,
                net: gross - costs,
                contribution: if salaried { gross } else { (gross - deductible).max(0) },
                credits: if salaried { pay.iter().map(|x| x.paye_deducted).sum() } else { outs.iter().map(|x| x.wht_deducted).sum() },
                records: (pay.len() + outs.len() + spent.len()) as u32,
                tax_share: 0,
                share: 0.0,
            }
        })
        .filter(|r| !r.source.archived || r.records > 0)
        .collect();
    let shares = allocate(tax.tax_due, &rows.iter().map(|r| r.contribution).collect::<Vec<_>>());
    let total: i64 = rows.iter().map(|r| r.contribution).sum();
    for (r, s) in rows.iter_mut().zip(shares) {
        r.tax_share = s;
        r.share = if total > 0 { r.contribution as f64 / total as f64 } else { 0.0 };
    }

    let total_gross = rows.iter().map(|r| r.gross).sum();
    let total_costs = rows.iter().map(|r| r.costs).sum();
    let net: i64 = rows.iter().map(|r| r.net).sum();
    Summary {
        tax_year,
        net_after_tax: net - tax.tax_due,
        total_reliefs_claimed: reliefs.iter().map(|r| r.amount).sum(),
        record_count: (payouts.len() + expenses.len() + payslips.len() + reliefs.len()) as u32,
        tax,
        sources: rows,
        total_gross,
        total_costs,
    }
}
