CREATE TABLE gym_floor_levels (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 name VARCHAR(100) NOT NULL,
 sort_order INT NOT NULL DEFAULT 0,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 archived_at DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 UNIQUE KEY gym_floor_level_id_gym (id,gym_id),
 KEY gym_floor_levels_order (gym_id,archived_at,sort_order),
 CONSTRAINT gym_floor_levels_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_floor_rooms (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 floor_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 name VARCHAR(120) NOT NULL,
 origin_x_m DECIMAL(10,3) NOT NULL DEFAULT 0,
 origin_y_m DECIMAL(10,3) NOT NULL DEFAULT 0,
 rotation_deg DECIMAL(7,3) NOT NULL DEFAULT 0,
 sort_order INT NOT NULL DEFAULT 0,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 archived_at DATETIME(6) NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 UNIQUE KEY gym_floor_room_id_gym_floor (id,gym_id,floor_id),
 KEY gym_floor_rooms_order (gym_id,floor_id,archived_at,sort_order),
 CONSTRAINT gym_floor_rooms_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_floor_rooms_floor_fk FOREIGN KEY (floor_id,gym_id) REFERENCES gym_floor_levels(id,gym_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_floor_plans (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 floor_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 room_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 name VARCHAR(120) NOT NULL,
 layout_json JSON NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 updated_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 UNIQUE KEY gym_floor_plans_room (room_id),
 KEY gym_floor_plans_tenant_room (gym_id,floor_id,room_id),
 CONSTRAINT gym_floor_plans_room_fk FOREIGN KEY (room_id,gym_id,floor_id) REFERENCES gym_floor_rooms(id,gym_id,floor_id),
 CONSTRAINT gym_floor_plans_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_floor_plans_updated_by_fk FOREIGN KEY (updated_by) REFERENCES accounts(login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_floor_plan_revisions (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 plan_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 revision INT UNSIGNED NOT NULL,
 layout_json JSON NOT NULL,
 created_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at DATETIME(6) NOT NULL,
 published_at DATETIME(6) NULL,
 published_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 PRIMARY KEY (id),
 UNIQUE KEY gym_floor_plan_revision_number (plan_id,revision),
 KEY gym_floor_plan_revisions_created (plan_id,created_at),
 CONSTRAINT gym_floor_plan_revisions_plan_fk FOREIGN KEY (plan_id) REFERENCES gym_floor_plans(id),
 CONSTRAINT gym_floor_plan_revisions_created_by_fk FOREIGN KEY (created_by) REFERENCES accounts(login),
 CONSTRAINT gym_floor_plan_revisions_published_by_fk FOREIGN KEY (published_by) REFERENCES accounts(login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_equipment_placements (
 instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 floor_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 room_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 x_m DECIMAL(10,3) NOT NULL,
 y_m DECIMAL(10,3) NOT NULL,
 width_m DECIMAL(10,3) NOT NULL,
 depth_m DECIMAL(10,3) NOT NULL,
 rotation_deg DECIMAL(7,3) NOT NULL DEFAULT 0,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 updated_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (instance_id),
 KEY gym_equipment_placements_room (gym_id,floor_id,room_id),
 CONSTRAINT gym_equipment_placements_instance_fk FOREIGN KEY (instance_id) REFERENCES gym_equipment_instances(id),
 CONSTRAINT gym_equipment_placements_room_fk FOREIGN KEY (room_id,gym_id,floor_id) REFERENCES gym_floor_rooms(id,gym_id,floor_id),
 CONSTRAINT gym_equipment_placements_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_equipment_placements_updated_by_fk FOREIGN KEY (updated_by) REFERENCES accounts(login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_floor_map_revisions (
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 revision INT UNSIGNED NOT NULL,
 snapshot_json JSON NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY (gym_id,revision),
 CONSTRAINT gym_floor_map_revisions_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_floor_map_state (
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 draft_revision INT UNSIGNED NOT NULL DEFAULT 1,
 published_revision INT UNSIGNED NULL,
 PRIMARY KEY (gym_id),
 CONSTRAINT gym_floor_map_state_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_floor_map_state_revision_fk FOREIGN KEY (gym_id,published_revision) REFERENCES gym_floor_map_revisions(gym_id,revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
