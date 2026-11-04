import path from "node:path";

/**
 * The data directory holds your SQLite database and uploaded receipts.
 * Override with the DATA_DIR env var; by default it resolves to the
 * `<repo>/data` folder so your records survive restructures.
 */
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, "..", "..", "..", "data");

export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

export const PORT = Number(process.env.PORT) || 3001;

/** Generated PDF reports, encrypted with the owning profile's key. */
export const EXPORT_DIR = path.join(DATA_DIR, "exports");

/** Browser origins allowed to call the API (the web app). Comma-separated WEB_ORIGINS overrides. */
export const WEB_ORIGINS = (process.env.WEB_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000").split(",").map((s) => s.trim());
