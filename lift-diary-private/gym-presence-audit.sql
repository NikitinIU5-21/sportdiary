CREATE TABLE IF NOT EXISTS gym_equipment_presence_audit (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 equipment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 actor_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 was_confirmed BOOLEAN NOT NULL,
 is_confirmed BOOLEAN NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 KEY gym_presence_audit_instance (instance_id,id),
 KEY gym_presence_audit_club (gym_id,id),
 CONSTRAINT gym_presence_audit_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_presence_audit_equipment_fk FOREIGN KEY (equipment_id) REFERENCES gym_equipment(id),
 CONSTRAINT gym_presence_audit_instance_fk FOREIGN KEY (instance_id) REFERENCES gym_equipment_instances(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
