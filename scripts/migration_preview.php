<?php
declare(strict_types=1);
require __DIR__.'/migration_engine.php';
require __DIR__.'/mysql_schema_metadata.php';
try {
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    $mode=$argv[2]??'preview';
    if (!in_array($mode,['preview','apply'],true)) throw new RuntimeException('Invalid mode');
    if ($mode==='preview') $db->exec('START TRANSACTION READ ONLY');
    $manifest=json_decode(file_get_contents(__DIR__.'/migrations.json'),true,flags:JSON_THROW_ON_ERROR);
    if (!is_array($manifest) || !array_is_list($manifest)) throw new RuntimeException('Invalid manifest');
    $engine=new MigrationEngine($db);
    $pending=$engine->preview($manifest);
    $applied=[];
    if ($mode==='apply') {
        $expected=json_decode(file_get_contents(__DIR__.'/approved-pending.json'),true,flags:JSON_THROW_ON_ERROR);
        if ($pending!==$expected) throw new RuntimeException('Pending migrations changed');
        $applied=$engine->apply($manifest);
        if ($applied!==$expected) throw new RuntimeException('Applied migrations differ from approved list');
        $pending=$engine->preview($manifest);
    }
    echo json_encode(['metadata'=>migrationMetadata($db),'pending'=>$pending,'applied'=>$applied],JSON_THROW_ON_ERROR);
    if ($mode==='preview') $db->rollBack();
} catch (Throwable $e) {
    // No DB names, exception details, credentials, or row values in logs.
    exit(1);
}
