CREATE TABLE gym_club_staff (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 account_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 role ENUM('club_admin') CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'club_admin',
 granted_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 granted_at DATETIME(6) NOT NULL,
 revoked_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 revoked_at DATETIME(6) NULL,
 active_slot TINYINT GENERATED ALWAYS AS (IF(revoked_at IS NULL, 1, NULL)) STORED,
 PRIMARY KEY (id),
 UNIQUE KEY gym_club_staff_active (gym_id, account_login, active_slot),
 KEY gym_club_staff_account (account_login, revoked_at),
 KEY gym_club_staff_granted_by (granted_by),
 KEY gym_club_staff_revoked_by (revoked_by),
 CONSTRAINT gym_club_staff_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_club_staff_account_fk FOREIGN KEY (account_login) REFERENCES accounts(login),
 CONSTRAINT gym_club_staff_granted_by_fk FOREIGN KEY (granted_by) REFERENCES accounts(login),
 CONSTRAINT gym_club_staff_revoked_by_fk FOREIGN KEY (revoked_by) REFERENCES accounts(login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_access_codes (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 code_hash BINARY(32) NOT NULL,
 code_hint CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 issued_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 issued_at DATETIME(6) NOT NULL,
 expires_at DATETIME(6) NOT NULL,
 redeemed_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 redeemed_at DATETIME(6) NULL,
 revoked_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
 revoked_at DATETIME(6) NULL,
 PRIMARY KEY (id),
 UNIQUE KEY gym_access_code_hash (code_hash),
 UNIQUE KEY gym_access_code_id_gym (id, gym_id),
 KEY gym_access_codes_gym_issued (gym_id, issued_at),
 KEY gym_access_codes_gym_expiry (gym_id, expires_at),
 KEY gym_access_codes_gym_state (gym_id, redeemed_at, revoked_at),
 KEY gym_access_codes_issued_by (issued_by),
 KEY gym_access_codes_redeemed_by (redeemed_by),
 KEY gym_access_codes_revoked_by (revoked_by),
 CONSTRAINT gym_access_codes_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_access_codes_issued_by_fk FOREIGN KEY (issued_by) REFERENCES accounts(login),
 CONSTRAINT gym_access_codes_redeemed_by_fk FOREIGN KEY (redeemed_by) REFERENCES accounts(login),
 CONSTRAINT gym_access_codes_revoked_by_fk FOREIGN KEY (revoked_by) REFERENCES accounts(login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_memberships (
 id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 account_login VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 status ENUM('active','suspended') CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'active',
 activated_at DATETIME(6) NOT NULL,
 source_code_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at DATETIME(6) NOT NULL,
 updated_at DATETIME(6) NOT NULL,
 PRIMARY KEY (id),
 UNIQUE KEY gym_membership_gym_account (gym_id, account_login),
 KEY gym_membership_account (account_login),
 KEY gym_membership_source_code (source_code_id, gym_id),
 CONSTRAINT gym_membership_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 CONSTRAINT gym_membership_account_fk FOREIGN KEY (account_login) REFERENCES accounts(login),
 CONSTRAINT gym_membership_source_fk FOREIGN KEY (source_code_id, gym_id) REFERENCES gym_access_codes(id, gym_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE gym_access_challenges (
 challenge_hash BINARY(32) NOT NULL,
 access_code_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 expires_at DATETIME(6) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 PRIMARY KEY (challenge_hash),
 KEY gym_access_challenges_code_expiry (access_code_id, expires_at),
 CONSTRAINT gym_access_challenges_code_fk FOREIGN KEY (access_code_id) REFERENCES gym_access_codes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
