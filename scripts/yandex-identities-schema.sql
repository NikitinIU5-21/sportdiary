-- Reviewed additive schema for Yandex ID. Run only on an isolated fixture
-- or via a separately approved backed-up production migration.
CREATE TABLE external_identities (
    provider VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    subject VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (provider, subject),
    UNIQUE KEY external_identity_owner (owner, provider),
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;
