-- #region messages
SELECT state, COUNT(*) AS total
FROM outbound_messages
WHERE created_at >= '2027-07-10 03:00:00'
GROUP BY state
ORDER BY total DESC;
-- #endregion
-- #region payments
SELECT state, COUNT(*) AS total
FROM payments
WHERE created_at >= '2027-07-10 03:00:00'
GROUP BY state
ORDER BY total DESC;
-- #endregion
-- #region pairs
SELECT r.status, p.state, COUNT(*) AS total
FROM payments p
JOIN reservations r ON r.id = p.reservation_id
WHERE p.created_at >= '2027-07-10 03:00:00'
GROUP BY r.status, p.state
ORDER BY r.status DESC, total DESC;
-- #endregion
-- #region twice
SELECT r.account_id, GROUP_CONCAT(r.id ORDER BY r.id) AS reservation_ids,
       GROUP_CONCAT(p.state ORDER BY r.id) AS states
FROM payments p
JOIN reservations r ON r.id = p.reservation_id
WHERE r.event_id = 12 AND p.state NOT IN ('failed', 'refunded')
GROUP BY r.account_id
HAVING COUNT(*) > 1;
-- #endregion
