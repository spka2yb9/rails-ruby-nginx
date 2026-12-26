-- #region retain
ALTER USER 'events'@'%' IDENTIFIED BY '新しい値' RETAIN CURRENT PASSWORD;
-- #endregion
-- #region discard
ALTER USER 'events'@'%' DISCARD OLD PASSWORD;
-- #endregion
