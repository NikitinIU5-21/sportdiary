CREATE TABLE IF NOT EXISTS body_photo_settings (
 id TINYINT UNSIGNED PRIMARY KEY, enabled TINYINT NOT NULL DEFAULT 1,
 /* Legacy compatibility field - age-based photo deletion is disabled by policy. */
 max_days INT UNSIGNED NOT NULL DEFAULT 0, max_bytes INT UNSIGNED NOT NULL DEFAULT 20000000
) ENGINE=InnoDB;
INSERT IGNORE INTO body_photo_settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS body_photo_access (
 owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 mode ENUM('none','view','full') NOT NULL DEFAULT 'none',
 epoch INT UNSIGNED NOT NULL DEFAULT 0, share_coach TINYINT NOT NULL DEFAULT 0,
 FOREIGN KEY(owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS body_photos (
 owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, day DATE NOT NULL,
 pose ENUM('front','side','back') NOT NULL, content MEDIUMBLOB NOT NULL, bytes INT UNSIGNED NOT NULL,
 PRIMARY KEY(owner,day,pose), FOREIGN KEY(owner,day) REFERENCES body_measurements(owner,day) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS body_photo_audit (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, actor VARCHAR(48) NOT NULL, owner VARCHAR(48) NOT NULL,
 action VARCHAR(32) NOT NULL, reason VARCHAR(255) NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
