CREATE TABLE gym_qr_passports (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 category VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 token CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 revoked_at TIMESTAMP NULL DEFAULT NULL,
 active_slot TINYINT GENERATED ALWAYS AS (IF(revoked_at IS NULL,1,NULL)) STORED,
 UNIQUE KEY gym_qr_token (token),
 UNIQUE KEY gym_qr_active (instance_id,active_slot),
 UNIQUE KEY gym_qr_category_active (gym_id,category,active_slot),
 CONSTRAINT gym_qr_target_check CHECK ((instance_id IS NOT NULL AND gym_id IS NULL AND category IS NULL) OR (instance_id IS NULL AND gym_id IS NOT NULL AND category IS NOT NULL AND category IN ('dumbbell','standard_loadable_plate'))),
 CONSTRAINT gym_qr_category_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_qr_instance_fk FOREIGN KEY (instance_id) REFERENCES gym_equipment_instances(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
