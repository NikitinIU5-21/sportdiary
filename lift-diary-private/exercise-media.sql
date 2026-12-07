CREATE TABLE IF NOT EXISTS exercise_media_blobs (
    hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    bytes MEDIUMBLOB NOT NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS exercise_media_links (
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    exercise_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    position TINYINT UNSIGNED NOT NULL,
    hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    caption VARCHAR(120) NOT NULL,
    PRIMARY KEY(owner, exercise_id, position),
    FOREIGN KEY(owner,exercise_id) REFERENCES exercises(owner,id) ON DELETE CASCADE,
    FOREIGN KEY(hash) REFERENCES exercise_media_blobs(hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
