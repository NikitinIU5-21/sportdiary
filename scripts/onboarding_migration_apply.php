<?php
declare(strict_types=1);
// CLI only, called after a checked production backup by the dedicated release operation.
require __DIR__.'/migration_engine.php';
try {
    if(PHP_SAPI!=='cli'||$argc!==2)throw new RuntimeException('CLI only');
    $manifest=json_decode(file_get_contents(__DIR__.'/migrations.json'),true,flags:JSON_THROW_ON_ERROR);
    $expected=[['id'=>'202612130001_onboarding_data','table'=>'accounts','column'=>'onboarding_data','type'=>'JSON']];
    if($manifest!==$expected)throw new RuntimeException('Unexpected manifest');
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    $engine=new MigrationEngine($db);
    $applied=$engine->apply($manifest);
    if($engine->preview($manifest)!==[])throw new RuntimeException('Migration incomplete');
    echo json_encode(['ready'=>true,'applied'=>$applied],JSON_THROW_ON_ERROR);
} catch(Throwable $e){exit(1);}
