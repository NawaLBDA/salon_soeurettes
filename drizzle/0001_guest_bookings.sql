ALTER TABLE accounts ADD COLUMN email TEXT;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE UNIQUE INDEX accounts_email ON accounts(email);
--> statement-breakpoint
CREATE TABLE bookings_v2 (id TEXT PRIMARY KEY, phone TEXT NOT NULL, name TEXT NOT NULL, account_phone TEXT REFERENCES accounts(phone), day TEXT NOT NULL, time TEXT NOT NULL, service TEXT NOT NULL, options TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
--> statement-breakpoint
INSERT INTO bookings_v2 SELECT b.id,b.phone,a.name,b.phone,b.day,b.time,b.service,b.options,b.status,b.created FROM bookings b JOIN accounts a ON a.phone=b.phone;
--> statement-breakpoint
DROP TABLE bookings;
--> statement-breakpoint
ALTER TABLE bookings_v2 RENAME TO bookings;
--> statement-breakpoint
CREATE UNIQUE INDEX confirmed_slot ON bookings(day,time) WHERE status='confirmed';
--> statement-breakpoint
CREATE INDEX active_slot ON bookings(day,time) WHERE status IN ('pending','confirmed');
--> statement-breakpoint
CREATE INDEX bookings_account ON bookings(account_phone,created);
