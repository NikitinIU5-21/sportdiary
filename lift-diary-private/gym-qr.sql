CREATE TABLE gym_qr_passports (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 token CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 revoked_at TIMESTAMP NULL DEFAULT NULL,
 active_slot TINYINT GENERATED ALWAYS AS (IF(revoked_at IS NULL,1,NULL)) STORED,
 UNIQUE KEY gym_qr_token (token),
 UNIQUE KEY gym_qr_active (instance_id,active_slot),
 CONSTRAINT gym_qr_instance_fk FOREIGN KEY (instance_id) REFERENCES gym_equipment_instances(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
