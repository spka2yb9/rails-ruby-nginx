SELECT waiting_pid, blocking_pid
FROM sys.schema_table_lock_waits
WHERE waiting_query LIKE 'ALTER TABLE%' AND blocking_pid <> waiting_pid;
