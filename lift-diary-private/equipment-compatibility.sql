CREATE TABLE movement_patterns (
 id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 name VARCHAR(120) NOT NULL,
 category VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 definition TEXT NOT NULL,
 status ENUM('draft','active','retired') NOT NULL DEFAULT 'draft',
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 KEY movement_patterns_status (status,category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE equipment_profiles (
 id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 manufacturer VARCHAR(120) NOT NULL DEFAULT '',
 model VARCHAR(120) NOT NULL DEFAULT '',
 profile_kind ENUM('manufacturer_model','capability_class') NOT NULL,
 status ENUM('draft','active','retired') NOT NULL DEFAULT 'draft',
 current_revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 KEY equipment_profiles_status (status,profile_kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE equipment_profile_revisions (
 profile_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 revision INT UNSIGNED NOT NULL,
 display_name VARCHAR(160) NOT NULL,
 equipment_class VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 resistance_type VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_data JSON NOT NULL,
 status ENUM('draft','review','approved','retired') NOT NULL DEFAULT 'draft',
 created_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY (profile_id,revision),
 KEY equipment_profile_revisions_status (status,profile_id,revision),
 CONSTRAINT equipment_profile_revisions_profile_fk FOREIGN KEY (profile_id) REFERENCES equipment_profiles(id),
 CONSTRAINT equipment_profile_revisions_creator_fk FOREIGN KEY (created_by) REFERENCES accounts(login) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE equipment_profile_modes (
 profile_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_revision INT UNSIGNED NOT NULL,
 mode_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 name VARCHAR(120) NOT NULL,
 mode_data JSON NOT NULL,
 status ENUM('draft','approved','retired') NOT NULL DEFAULT 'draft',
 PRIMARY KEY (profile_id,profile_revision,mode_id),
 CONSTRAINT equipment_profile_modes_revision_fk FOREIGN KEY (profile_id,profile_revision) REFERENCES equipment_profile_revisions(profile_id,revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE equipment_mode_patterns (
 profile_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_revision INT UNSIGNED NOT NULL,
 mode_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 pattern_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 role ENUM('primary','secondary') NOT NULL,
 PRIMARY KEY (profile_id,profile_revision,mode_id,pattern_id),
 KEY equipment_mode_patterns_pattern (pattern_id),
 CONSTRAINT equipment_mode_patterns_mode_fk FOREIGN KEY (profile_id,profile_revision,mode_id) REFERENCES equipment_profile_modes(profile_id,profile_revision,mode_id),
 CONSTRAINT equipment_mode_patterns_pattern_fk FOREIGN KEY (pattern_id) REFERENCES movement_patterns(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE exercise_movement_patterns (
 owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 exercise_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 pattern_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 role ENUM('primary','secondary') NOT NULL,
 source ENUM('curated','legacy_review') NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 PRIMARY KEY (owner,exercise_id,pattern_id),
 KEY exercise_movement_patterns_pattern (pattern_id),
 CONSTRAINT exercise_movement_patterns_exercise_fk FOREIGN KEY (owner,exercise_id) REFERENCES exercises(owner,id),
 CONSTRAINT exercise_movement_patterns_pattern_fk FOREIGN KEY (pattern_id) REFERENCES movement_patterns(id),
 CONSTRAINT exercise_movement_patterns_global_owner_chk CHECK (owner='')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_equipment_profile_links (
 equipment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_revision INT UNSIGNED NOT NULL,
 status ENUM('suggested','confirmed','rejected','needs_review') NOT NULL DEFAULT 'suggested',
 match_source ENUM('manual','curated','rule_suggested') NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 reviewed_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 reviewed_at DATETIME(6) NULL,
 PRIMARY KEY (equipment_id),
 UNIQUE KEY gym_equipment_profile_link_target (equipment_id,profile_id,profile_revision),
 KEY gym_equipment_profile_link_profile (profile_id,profile_revision),
 CONSTRAINT gym_equipment_profile_link_equipment_fk FOREIGN KEY (equipment_id) REFERENCES gym_equipment(id),
 CONSTRAINT gym_equipment_profile_link_profile_fk FOREIGN KEY (profile_id,profile_revision) REFERENCES equipment_profile_revisions(profile_id,revision),
 CONSTRAINT gym_equipment_profile_link_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES accounts(login) ON DELETE SET NULL ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_equipment_mode_config (
 equipment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_revision INT UNSIGNED NOT NULL,
 mode_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT FALSE,
 reason VARCHAR(500) NOT NULL DEFAULT '',
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 PRIMARY KEY (equipment_id,mode_id),
 CONSTRAINT gym_equipment_mode_config_link_fk FOREIGN KEY (equipment_id,profile_id,profile_revision) REFERENCES gym_equipment_profile_links(equipment_id,profile_id,profile_revision),
 CONSTRAINT gym_equipment_mode_config_mode_fk FOREIGN KEY (profile_id,profile_revision,mode_id) REFERENCES equipment_profile_modes(profile_id,profile_revision,mode_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE exercise_equipment_compatibility (
 owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 exercise_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 profile_revision INT UNSIGNED NOT NULL,
 mode_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 status ENUM('suggested','confirmed','rejected','needs_review') NOT NULL DEFAULT 'suggested',
 match_class ENUM('exact','strong','partial','incompatible','unknown') NOT NULL DEFAULT 'unknown',
 reason_codes JSON NOT NULL,
 evidence JSON NOT NULL,
 provenance ENUM('rule_generated','curator_reviewed','legacy_manual') NOT NULL,
 reviewed_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 reviewed_at DATETIME(6) NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (owner,exercise_id,profile_id,profile_revision,mode_id),
 KEY exercise_equipment_compatibility_mode (profile_id,profile_revision,mode_id,status),
 CONSTRAINT exercise_equipment_compatibility_exercise_fk FOREIGN KEY (owner,exercise_id) REFERENCES exercises(owner,id),
 CONSTRAINT exercise_equipment_compatibility_mode_fk FOREIGN KEY (profile_id,profile_revision,mode_id) REFERENCES equipment_profile_modes(profile_id,profile_revision,mode_id),
 CONSTRAINT exercise_equipment_compatibility_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES accounts(login) ON DELETE SET NULL,
 CONSTRAINT exercise_equipment_compatibility_global_owner_chk CHECK (owner='')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE equipment_catalog_proposals (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 equipment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 proposer_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 proposal_type ENUM('new_profile','profile_change','equipment_mapping','compatibility') NOT NULL,
 payload JSON NOT NULL,
 status ENUM('pending','approved','rejected','withdrawn') NOT NULL DEFAULT 'pending',
 reviewed_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 reviewed_at DATETIME(6) NULL,
 review_reason VARCHAR(1000) NOT NULL DEFAULT '',
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 KEY equipment_catalog_proposals_queue (status,created_at),
 KEY equipment_catalog_proposals_gym (gym_id,status,created_at),
 CONSTRAINT equipment_catalog_proposals_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT equipment_catalog_proposals_equipment_fk FOREIGN KEY (equipment_id) REFERENCES gym_equipment(id),
 CONSTRAINT equipment_catalog_proposals_proposer_fk FOREIGN KEY (proposer_login) REFERENCES accounts(login) ON DELETE SET NULL,
 CONSTRAINT equipment_catalog_proposals_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES accounts(login) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE equipment_catalog_audit (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 actor_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 action VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 entity_type VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 entity_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 previous_revision INT UNSIGNED NULL,
 new_revision INT UNSIGNED NULL,
 reason VARCHAR(1000) NOT NULL DEFAULT '',
 metadata JSON NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 KEY equipment_catalog_audit_entity (entity_type,entity_id,id),
 KEY equipment_catalog_audit_actor (actor_login,id),
 CONSTRAINT equipment_catalog_audit_actor_fk FOREIGN KEY (actor_login) REFERENCES accounts(login) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
