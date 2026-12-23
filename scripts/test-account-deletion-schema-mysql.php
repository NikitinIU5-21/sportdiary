<?php
declare(strict_types=1);
require __DIR__.'/account-deletion-schema.php';
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::MYSQL_ATTR_USE_BUFFERED_QUERY=>true]);
$check=$db->query('SELECT DATABASE()');
$database=$check->fetchColumn();
$check->closeCursor();
if(PHP_SAPI!=='cli'||$database!=='lift_fixture')throw new RuntimeException('Fixture only');
// Metadata export already installs the fixture in this CI job.
// Do not replay historical SQL against an initialized database.
function expectDeletionState(PDO $db,string $expected):void {
    $actual=deletionSchemaState($db);
    if($actual!==$expected)throw new RuntimeException("Expected $expected, got $actual");
}
expectDeletionState($db,'PENDING');
$db->exec(file_get_contents(__DIR__.'/account-deletion-requests.sql'));
try {
    expectDeletionState($db,'READY');
    expectDeletionState($db,'READY');
    $db->exec('ALTER TABLE account_deletion_requests ADD COLUMN fixture_extra INT NULL');
    expectDeletionState($db,'BLOCKED');
    $db->exec('ALTER TABLE account_deletion_requests DROP COLUMN fixture_extra');
    expectDeletionState($db,'READY');
    $db->exec("ALTER TABLE account_deletion_requests ALTER COLUMN requested_at SET DEFAULT '2020-01-01 00:00:00'");
    expectDeletionState($db,'BLOCKED');
} finally {
    $db->exec('DROP TABLE account_deletion_requests');
}
expectDeletionState($db,'PENDING');
echo "ACCOUNT_DELETION_SCHEMA_MYSQL_OK\n";
