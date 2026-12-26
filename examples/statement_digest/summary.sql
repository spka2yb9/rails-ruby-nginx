-- #region analysis
SELECT query, exec_count, total_latency, avg_latency, rows_examined_avg
FROM sys.statement_analysis
LIMIT 4;
-- #endregion
