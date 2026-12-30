ALTER TABLE tasks
  ADD COLUMN client_id VARCHAR(64) NULL AFTER company_id;

UPDATE tasks
   SET client_id = CONCAT('company:legacy-', id)
 WHERE client_id IS NULL;

ALTER TABLE tasks
  MODIFY client_id VARCHAR(64) NOT NULL,
  ADD UNIQUE KEY tasks_company_client_uq (company_id, client_id);

CREATE TABLE user_tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  client_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  status ENUM('pending', 'in_progress', 'shift', 'done') NOT NULL DEFAULT 'pending',
  task_date DATE NOT NULL,
  start_time TIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY user_tasks_client_uq (user_id, client_id),
  INDEX user_tasks_user_date_idx (user_id, task_date),
  CONSTRAINT user_tasks_user_id_fk
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE task_status_updates
  ADD COLUMN client_update_id VARCHAR(64) NULL AFTER changed_by_user_id;

UPDATE task_status_updates
   SET client_update_id = UUID()
 WHERE client_update_id IS NULL;

ALTER TABLE task_status_updates
  MODIFY client_update_id VARCHAR(64) NOT NULL,
  ADD UNIQUE KEY task_status_updates_client_uq (assignment_id, client_update_id);
