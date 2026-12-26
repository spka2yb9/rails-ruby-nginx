WITH ranked AS (
  SELECT event_id, name, created_at,
         ROW_NUMBER() OVER (
           PARTITION BY event_id
           ORDER BY created_at DESC, id DESC
         ) AS position
  FROM reservations
)
SELECT event_id, name, created_at
FROM ranked
WHERE position = 1
ORDER BY event_id;
