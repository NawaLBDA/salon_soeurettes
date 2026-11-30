DROP INDEX confirmed_slot;
--> statement-breakpoint
CREATE UNIQUE INDEX confirmed_slot ON bookings(day,time) WHERE status='confirmed' AND day<>'' AND time<>'';
