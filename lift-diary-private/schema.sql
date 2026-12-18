CREATE TABLE IF NOT EXISTS accounts (
    login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    display_login VARCHAR(48) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
    login_key VARBINARY(192) NULL,
    UNIQUE KEY accounts_login_key(login_key),
    hash VARCHAR(255) CHARACTER SET ascii NOT NULL,
    admin BOOLEAN NOT NULL DEFAULT FALSE,
    account_type ENUM('athlete','club_admin','super_admin') NOT NULL DEFAULT 'athlete',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    temporary BOOLEAN NOT NULL DEFAULT TRUE,
    generation INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
    token CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires BIGINT UNSIGNED NOT NULL,
    generation INT UNSIGNED NOT NULL,
    FOREIGN KEY (login) REFERENCES accounts(login),
    INDEX sessions_by_login (login),
    INDEX sessions_by_expiry (expires)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_attempts (
    bucket VARCHAR(70) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    expires BIGINT UNSIGNED NOT NULL,
    attempts INT UNSIGNED NOT NULL,
    INDEX attempts_by_expiry (expires)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_guard (
    id TINYINT PRIMARY KEY
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS exercises (
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(100) NOT NULL,
    canonical VARBINARY(1200) NOT NULL,
    muscle VARCHAR(60) NOT NULL,
    description VARCHAR(600) NOT NULL,
    archived TINYINT NOT NULL DEFAULT 0,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    PRIMARY KEY (owner, id),
    UNIQUE KEY exercise_name (owner, canonical),
    INDEX exercise_canonical (canonical)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS records (
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    kind ENUM('workout','plan','template') NOT NULL,
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    data JSON NOT NULL,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    occurrence_plan CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (IF(kind='workout' AND deleted=0, JSON_UNQUOTE(JSON_EXTRACT(data,'$.planId')), NULL)) STORED,
    occurrence_date CHAR(10) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (IF(kind='workout' AND deleted=0, JSON_UNQUOTE(JSON_EXTRACT(data,'$.planDate')), NULL)) STORED,
    PRIMARY KEY (owner, kind, id),
    FOREIGN KEY (owner) REFERENCES accounts(login),
    UNIQUE KEY workout_occurrence (owner, occurrence_plan, occurrence_date)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS achievement_plan_history (
 owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 plan_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 revision INT UNSIGNED NOT NULL,
 effective_until CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 data JSON NOT NULL,
 PRIMARY KEY (owner,plan_id,revision),
 FOREIGN KEY (owner) REFERENCES accounts(login)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS achievement_settings (id TINYINT PRIMARY KEY, thresholds JSON NOT NULL, revision INT UNSIGNED NOT NULL) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS help_catalog (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 revision INT UNSIGNED NOT NULL DEFAULT 0,
 content JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
