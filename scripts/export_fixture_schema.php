<?php
declare(strict_types=1);
require __DIR__.'/mysql_fixture_schema.php';
require __DIR__.'/mysql_schema_metadata.php';
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
installFixtureSchema($db);
// Include the reviewed deletion-request migration in the expected schema only.
$db->exec(file_get_contents(__DIR__.'/account-deletion-requests.sql'));
try {
    echo json_encode(migrationMetadata($db),JSON_THROW_ON_ERROR);
} finally {
    // CI reuses this synthetic database for onboarding migration tests.
    $db->exec('DROP TABLE account_deletion_requests');
}
