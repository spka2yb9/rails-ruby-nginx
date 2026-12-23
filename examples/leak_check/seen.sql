-- 時刻はUTC。2027-07-12 13:41:20 は、日本時間の7月12日22時41分20秒。
-- #region logins
SELECT id, account_id, expires_at - INTERVAL 2 HOUR AS logged_in_at
FROM logins
WHERE account_id = 4 AND expires_at >= '2027-07-08 12:12:00'
ORDER BY id;
-- #endregion

-- #region now
SELECT COUNT(*) AS people
FROM reservations
WHERE event_id = 12 AND status = 'confirmed';
-- #endregion

-- #region seen
SELECT COUNT(DISTINCT r.id) AS people
FROM reservations r
JOIN booking_changes b
  ON b.reservation_id = r.id AND b.action = 'booked'
LEFT JOIN booking_changes c
  ON c.reservation_id = r.id AND c.action = 'cancelled'
WHERE r.event_id = 12
  AND b.created_at <= '2027-07-12 13:41:20'
  AND (r.status = 'confirmed' OR c.created_at > '2027-07-12 13:41:20');
-- #endregion
