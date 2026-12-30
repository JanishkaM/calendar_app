-- Preserve company task rows and all foreign-key relationships while naming
-- the table consistently with the separate user_tasks table.
RENAME TABLE tasks TO company_tasks;

-- Move already-active sessions to the new lifetime; session requests refresh
-- this expiry and the browser cookie for active accounts.
UPDATE auth_sessions
   SET expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 90 DAY)
 WHERE expires_at > UTC_TIMESTAMP();
