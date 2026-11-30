CREATE TABLE accounts (phone TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, phone TEXT NOT NULL REFERENCES accounts(phone), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, hits INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL, revision INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE bookings (id TEXT PRIMARY KEY, phone TEXT NOT NULL REFERENCES accounts(phone), day TEXT NOT NULL, time TEXT NOT NULL, service TEXT NOT NULL, options TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX confirmed_slot ON bookings(day,time) WHERE status='confirmed';
--> statement-breakpoint
CREATE UNIQUE INDEX pending_customer_slot ON bookings(phone,day,time) WHERE status IN ('pending','confirmed');
