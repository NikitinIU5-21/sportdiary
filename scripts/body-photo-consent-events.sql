-- Additive, reviewed migration only. No production execution by this PR.
CREATE TABLE body_photo_consent_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    event ENUM('pending','grant','withdraw','move-local','resume-server') CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    document_version VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
    document_revision CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    document_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    source ENUM('registration','settings','transfer','manual') CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY owner_event (owner,id),
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;
