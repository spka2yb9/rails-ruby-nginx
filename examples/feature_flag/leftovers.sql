SELECT name, percentage, updated_at FROM features
WHERE percentage = 100 AND updated_at < NOW() - INTERVAL 14 DAY;
