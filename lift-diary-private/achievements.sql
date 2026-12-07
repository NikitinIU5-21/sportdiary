CREATE TABLE IF NOT EXISTS achievement_plan_history (
 owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 plan_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 revision INT UNSIGNED NOT NULL,
 effective_until CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 data JSON NOT NULL,
 PRIMARY KEY (owner,plan_id,revision),
 FOREIGN KEY (owner) REFERENCES accounts(login)
) ENGINE=InnoDB;
