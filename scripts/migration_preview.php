<?php
declare(strict_types=1);
require __DIR__.'/migration_engine.php';
require __DIR__.'/mysql_schema_metadata.php';
try {
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    $db->exec('START TRANSACTION READ ONLY');
    $manifest=json_decode(file_get_contents(__DIR__.'/migrations.json'),true,flags:JSON_THROW_ON_ERROR);
    if (!is_array($manifest) || !array_is_list($manifest)) throw new RuntimeException('Invalid manifest');
    $pending=(new MigrationEngine($db))->preview($manifest);
    echo json_encode(['metadata'=>migrationMetadata($db),'pending'=>$pending],JSON_THROW_ON_ERROR);
    $db->rollBack();
} catch (Throwable $e) {
    // No DB names, exception details, credentials, or row values in logs.
    exit(1);
}
