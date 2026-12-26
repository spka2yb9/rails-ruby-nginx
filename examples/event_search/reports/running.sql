WITH daily AS (
  SELECT date(created_at, '+9 hours') AS day,
         COUNT(*) AS total
  FROM reservations
  GROUP BY day
)
SELECT day, total,
       SUM(total) OVER (ORDER BY day) AS running
FROM daily
ORDER BY day;
