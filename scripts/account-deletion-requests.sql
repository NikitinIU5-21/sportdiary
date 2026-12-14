-- Additive, reviewed migration. Apply only through the release procedure.
CREATE TABLE account_deletion_requests (
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;
