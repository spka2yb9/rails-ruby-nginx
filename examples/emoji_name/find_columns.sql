SELECT table_name, column_name, column_type, collation_name
FROM information_schema.COLUMNS
WHERE table_schema = DATABASE() AND character_set_name IN ('utf8', 'utf8mb3');
