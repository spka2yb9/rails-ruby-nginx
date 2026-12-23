-- #region compare
SELECT r.status AS restored, n.status AS current_status, h.actions, n.event_id,
       COUNT(*) AS total
FROM events_now.reservations n
LEFT JOIN events_production.reservations r ON r.id = n.id
LEFT JOIN (
  SELECT reservation_id, GROUP_CONCAT(action ORDER BY id) AS actions
  FROM events_now.booking_changes
  WHERE created_at >= '2027-07-10 05:20:00'
  GROUP BY reservation_id
) h ON h.reservation_id = n.id
WHERE NOT (r.status <=> n.status)
GROUP BY r.status, n.status, h.actions, n.event_id
ORDER BY total DESC, n.event_id;
-- #endregion
