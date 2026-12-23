BEGIN;
UPDATE reservations SET status = 'cancelled' WHERE event_id = 12;
 AND id IN (5187, 5203);
ROLLBACK;
