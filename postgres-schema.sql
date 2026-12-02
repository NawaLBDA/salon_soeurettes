CREATE TABLE IF NOT EXISTS accounts (
  phone TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL,
  password TEXT NOT NULL, email TEXT UNIQUE, phone_verified INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, phone TEXT NOT NULL REFERENCES accounts(phone), expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS limits (
  key TEXT PRIMARY KEY, "window" BIGINT NOT NULL, hits INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id=1), data TEXT NOT NULL, revision INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, name TEXT NOT NULL,
  account_phone TEXT REFERENCES accounts(phone), day TEXT NOT NULL, time TEXT NOT NULL,
  service TEXT NOT NULL, options TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created BIGINT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS confirmed_slot ON bookings(day,time) WHERE status='confirmed' AND day<>'' AND time<>'';
CREATE INDEX IF NOT EXISTS active_slot ON bookings(day,time) WHERE status IN ('pending','confirmed');
CREATE INDEX IF NOT EXISTS bookings_account ON bookings(account_phone,created);
