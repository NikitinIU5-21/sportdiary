-- Additive migration; apply only with reviewed backup/deployment procedure.
CREATE TABLE external_registration_consents (
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    provider VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    documents JSON NOT NULL,
    accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;
