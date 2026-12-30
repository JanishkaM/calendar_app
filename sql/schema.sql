-- Starter MariaDB/MySQL schema for accounts and calendar tasks.
CREATE TABLE companies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  email VARCHAR(255) NOT NULL,
  code CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY companies_email_uq (email),
  UNIQUE KEY companies_code_uq (code),
  CONSTRAINT companies_code_six_letters_chk
    CHECK (code REGEXP '^[A-Z]{6}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  company_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY users_email_uq (email),
  UNIQUE KEY users_id_company_id_uq (id, company_id),
  INDEX users_company_id_idx (company_id),
  CONSTRAINT users_company_id_fk
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auth_email_registry (
  email VARCHAR(255) NOT NULL PRIMARY KEY,
  account_type ENUM('user', 'company') NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auth_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  account_type ENUM('user', 'company') NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX auth_sessions_account_idx (account_type, account_id),
  INDEX auth_sessions_expiry_idx (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NULL,
  UNIQUE KEY user_tasks_id_user_id_uq (id, user_id),
  UNIQUE KEY user_tasks_client_uq (user_id, client_id),
  INDEX user_tasks_user_date_idx (user_id, task_date),
  CONSTRAINT user_tasks_user_id_fk
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_task_status_updates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  task_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  client_update_id VARCHAR(64) NOT NULL,
  status ENUM('pending', 'in_progress', 'shift', 'done') NOT NULL,
  message TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY user_task_status_updates_client_uq (user_id, client_update_id),
  INDEX user_task_status_updates_task_created_idx (task_id, created_at),
  CONSTRAINT user_task_status_updates_task_user_fk
    FOREIGN KEY (task_id, user_id)
    REFERENCES user_tasks(id, user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE company_tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  client_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'low',
  task_date DATE NOT NULL,
  start_time TIME NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY company_tasks_id_company_id_uq (id, company_id),
  UNIQUE KEY company_tasks_company_client_uq (company_id, client_id),
  INDEX company_tasks_company_date_idx (company_id, task_date),
  CONSTRAINT company_tasks_company_id_fk
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE task_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  task_id BIGINT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  status ENUM('pending', 'in_progress', 'shift', 'done') NOT NULL DEFAULT 'pending',
  assigned_at DATETIME(3) NOT NULL,
  UNIQUE KEY task_assignments_id_company_id_uq (id, company_id),
  UNIQUE KEY task_assignments_task_user_uq (task_id, user_id),
  INDEX task_assignments_user_status_idx (user_id, status),
  CONSTRAINT task_assignments_task_company_fk
    FOREIGN KEY (task_id, company_id)
    REFERENCES company_tasks(id, company_id) ON DELETE CASCADE,
  CONSTRAINT task_assignments_user_company_fk
    FOREIGN KEY (user_id, company_id)
    REFERENCES users(id, company_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE task_status_updates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  assignment_id BIGINT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  changed_by_user_id BIGINT UNSIGNED NOT NULL,
  client_update_id VARCHAR(64) NOT NULL,
  status ENUM('pending', 'in_progress', 'shift', 'done') NOT NULL,
  message TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX task_status_updates_assignment_idx (assignment_id, created_at),
  UNIQUE KEY task_status_updates_client_uq (assignment_id, client_update_id),
  CONSTRAINT task_status_updates_assignment_company_fk
    FOREIGN KEY (assignment_id, company_id)
    REFERENCES task_assignments(id, company_id) ON DELETE CASCADE,
  CONSTRAINT task_status_updates_user_company_fk
    FOREIGN KEY (changed_by_user_id, company_id)
    REFERENCES users(id, company_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE company_task_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  task_id BIGINT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  client_message_id VARCHAR(64) NOT NULL,
  message TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY company_task_messages_client_uq (company_id, client_message_id),
  INDEX company_task_messages_task_created_idx (task_id, created_at),
  CONSTRAINT company_task_messages_task_company_fk
    FOREIGN KEY (task_id, company_id)
    REFERENCES company_tasks(id, company_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
