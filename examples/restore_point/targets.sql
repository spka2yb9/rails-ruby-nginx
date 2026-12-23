-- #region targets
SELECT n.id
FROM events_now.reservations n
JOIN events_production.reservations r ON r.id = n.id
WHERE n.event_id = 12
  AND r.status = 'confirmed' AND n.status = 'cancelled'
  AND NOT EXISTS (
    SELECT 1 FROM events_now.booking_changes h
    WHERE h.reservation_id = n.id AND h.created_at >= '2027-07-10 05:20:00'
  )
ORDER BY n.id;
-- #endregion
