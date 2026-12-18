CREATE TABLE IF NOT EXISTS club_admin_audit (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 actor_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 actor_display_login VARCHAR(48) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 target_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 target_display_login VARCHAR(48) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 clubs JSON NOT NULL,
 action ENUM('create','disable','enable','reset_password') NOT NULL,
 created_at DATETIME(6) NOT NULL,
 INDEX club_admin_audit_target (target_login,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
