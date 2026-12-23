-- 7月10日14時20分の予約。流星群の観測会（イベントID 12）の321件のうち、21件はキャンセル済み。
DROP TABLE IF EXISTS reservations;
CREATE TABLE reservations (
  id BIGINT PRIMARY KEY,
  event_id BIGINT NOT NULL,
  status VARCHAR(255) NOT NULL DEFAULT 'confirmed',
  INDEX index_reservations_on_event_id (event_id)
);
SET SESSION cte_max_recursion_depth = 6000;
INSERT INTO reservations
WITH RECURSIVE numbers AS (SELECT 1 AS id UNION ALL SELECT id + 1 FROM numbers WHERE id < 5321)
SELECT id, IF(id > 5000, 12, 100 + id % 50),
       IF(id > 5000 AND id <= 5271 AND (id - 5011) % 13 = 0 AND id >= 5011, 'cancelled', 'confirmed')
FROM numbers;
ANALYZE TABLE reservations;
