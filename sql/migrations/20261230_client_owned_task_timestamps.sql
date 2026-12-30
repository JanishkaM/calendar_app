SET time_zone = '+00:00';

ALTER TABLE user_tasks
  MODIFY created_at DATETIME(3) NOT NULL,
  MODIFY updated_at DATETIME(3) NULL;

ALTER TABLE user_task_status_updates
  MODIFY created_at DATETIME(3) NOT NULL;

ALTER TABLE company_tasks
  MODIFY created_at DATETIME(3) NOT NULL;

ALTER TABLE task_assignments
  MODIFY assigned_at DATETIME(3) NOT NULL;

ALTER TABLE task_status_updates
  MODIFY created_at DATETIME(3) NOT NULL;

ALTER TABLE company_task_messages
  MODIFY created_at DATETIME(3) NOT NULL;
