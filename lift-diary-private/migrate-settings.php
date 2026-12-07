<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/storage.php';
$db=connectDatabase(require __DIR__.'/config.php');
$db->exec('CREATE TABLE IF NOT EXISTS achievement_settings (id TINYINT PRIMARY KEY, thresholds JSON NOT NULL, revision INT UNSIGNED NOT NULL) ENGINE=InnoDB');
$columns=query($db,"SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts'")->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('display_login',$columns,true)) $db->exec('ALTER TABLE accounts ADD COLUMN display_login VARCHAR(48) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL');
if (!in_array('login_key',$columns,true)) $db->exec('ALTER TABLE accounts ADD COLUMN login_key VARBINARY(192) NULL');
$db->exec('UPDATE accounts SET display_login=login, login_key=LOWER(login) WHERE login_key IS NULL');
$indexes=query($db,"SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts'")->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('accounts_login_key',$indexes,true)) $db->exec('ALTER TABLE accounts ADD UNIQUE KEY accounts_login_key(login_key)');
echo "MIGRATION_OK\n";
