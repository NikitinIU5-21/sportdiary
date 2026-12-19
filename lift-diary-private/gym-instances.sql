CREATE TABLE gym_equipment_instances (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 equipment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 inventory_no BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 batch_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 batch_pos SMALLINT UNSIGNED NOT NULL,
 zone VARCHAR(100) NOT NULL DEFAULT '',
 archived BOOLEAN NOT NULL DEFAULT FALSE,
 presence_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY gym_instance_inventory (inventory_no),
 UNIQUE KEY gym_instance_batch (equipment_id,batch_key,batch_pos),
 INDEX gym_instance_active (equipment_id,archived),
 CONSTRAINT gym_instance_equipment_fk FOREIGN KEY (equipment_id) REFERENCES gym_equipment(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE gym_qr_gym_policy (
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 allowed BOOLEAN NOT NULL DEFAULT FALSE,
 reviewed_revision INT UNSIGNED NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 CONSTRAINT gym_qr_policy_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE gym_qr_model_policy (
 equipment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 text_allowed BOOLEAN NOT NULL DEFAULT FALSE,
 photos_allowed BOOLEAN NOT NULL DEFAULT FALSE,
 reviewed_revision INT UNSIGNED NOT NULL,
 gym_policy_revision INT UNSIGNED NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 CONSTRAINT gym_qr_policy_model_fk FOREIGN KEY (equipment_id) REFERENCES gym_equipment(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
