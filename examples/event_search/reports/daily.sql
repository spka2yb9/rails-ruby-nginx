SELECT
  date(created_at, '+9 hours') AS day,
  COUNT(*) AS total
FROM reservations
GROUP BY day
ORDER BY day;
