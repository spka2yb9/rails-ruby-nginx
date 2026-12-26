SELECT user, SUBSTRING_INDEX(host, ':', 1) AS server, COUNT(*) AS connections
FROM information_schema.processlist
GROUP BY user, server
ORDER BY connections DESC, server;
