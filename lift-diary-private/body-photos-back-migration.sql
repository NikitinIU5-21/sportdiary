-- Apply on staging before enabling rear-photo uploads. Back up the database first.
-- Appending an ENUM member preserves the existing front/side values and primary keys.
ALTER TABLE body_photos MODIFY COLUMN pose ENUM('front','side','back') NOT NULL;
