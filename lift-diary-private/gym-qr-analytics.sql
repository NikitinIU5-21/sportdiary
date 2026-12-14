CREATE TABLE gym_qr_daily (
 instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 day DATE NOT NULL,
 opens BIGINT UNSIGNED NOT NULL DEFAULT 0,
 signup_clicks BIGINT UNSIGNED NOT NULL DEFAULT 0,
 registrations BIGINT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY (instance_id,day),
 INDEX gym_qr_daily_day (day),
 CONSTRAINT gym_qr_daily_instance_fk FOREIGN KEY (instance_id) REFERENCES gym_equipment_instances(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
