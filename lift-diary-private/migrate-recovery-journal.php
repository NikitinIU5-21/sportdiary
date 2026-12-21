<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/storage.php';
$db=connectDatabase(require __DIR__.'/config.php');
$sql=file_get_contents(__DIR__.'/recovery-journal.sql');
if ($sql===false) throw new RuntimeException('Missing recovery schema');
$db->exec($sql);
require_once __DIR__.'/recovery-schema.php';
assertRecoverySchema($db);
echo "MIGRATION_OK\n";
