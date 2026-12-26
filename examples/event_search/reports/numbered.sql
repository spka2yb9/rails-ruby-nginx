SELECT event_id, name, created_at,
       ROW_NUMBER() OVER (
         PARTITION BY event_id
         ORDER BY created_at DESC, id DESC
       ) AS position
FROM reservations
ORDER BY event_id, position;
