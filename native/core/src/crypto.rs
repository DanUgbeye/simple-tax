//! The passcode never touches disk. Argon2id turns it into a key that wraps a
//! random data key; every record is sealed with that data key (AES-256-GCM),
//! with the profile and record kind as associated data so a sealed record
//! can't be moved to another profile or read as another kind.

use aes_gcm::aead::{Aead, Payload};
use aes_gcm::{Aes256Gcm, KeyInit, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use rand::RngCore;

use crate::CoreError;

pub const KEY_LEN: usize = 32;
const NONCE_LEN: usize = 12;
pub const SALT_LEN: usize = 16;

pub type Key = [u8; KEY_LEN];

/// OWASP's Argon2id baseline: 19 MiB, 2 passes, 1 lane.
pub fn derive_key(passcode: &str, salt: &[u8]) -> Key {
    let params = Params::new(19 * 1024, 2, 1, Some(KEY_LEN)).expect("valid argon2 params");
    let mut key = [0u8; KEY_LEN];
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(passcode.as_bytes(), salt, &mut key)
        .expect("argon2 output length");
    key
}

pub fn random<const N: usize>() -> [u8; N] {
    let mut b = [0u8; N];
    rand::rngs::OsRng.fill_bytes(&mut b);
    b
}

/// nonce ‖ ciphertext+tag
pub fn seal(key: &Key, aad: &[u8], plaintext: &[u8]) -> Vec<u8> {
    let nonce = random::<NONCE_LEN>();
    let ct = Aes256Gcm::new(key.into()).encrypt(Nonce::from_slice(&nonce), Payload { msg: plaintext, aad }).expect("aes-gcm seal");
    let mut out = Vec::with_capacity(NONCE_LEN + ct.len());
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);
    out
}

pub fn open(key: &Key, aad: &[u8], sealed: &[u8]) -> Result<Vec<u8>, CoreError> {
    if sealed.len() < NONCE_LEN {
        return Err(CoreError::Corrupt);
    }
    let (nonce, ct) = sealed.split_at(NONCE_LEN);
    Aes256Gcm::new(key.into()).decrypt(Nonce::from_slice(nonce), Payload { msg: ct, aad }).map_err(|_| CoreError::Corrupt)
}
