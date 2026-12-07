<?php
declare(strict_types=1);
// Called only against a fresh synthetic CI fixture, never a production config.
require __DIR__.'/migration_engine.php';
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
$m=json_decode(file_get_contents(__DIR__.'/migrations.json'),true,flags:JSON_THROW_ON_ERROR);
$contract=json_decode(file_get_contents(__DIR__.'/schema-contract.json'),true,flags:JSON_THROW_ON_ERROR);
if(!is_array($m)||!array_is_list($m)) throw new RuntimeException('Invalid manifest');
foreach($m as $item) {
    if(!isset($contract[$item['table']]) || in_array($item['column'],$contract[$item['table']],true)) throw new RuntimeException('Invalid manifest target');
}
$engine=new MigrationEngine($db);
$pending=$engine->preview($m);
if($engine->apply($m)!==$pending || $engine->preview($m)!==[] || $engine->apply($m)!==[]) throw new RuntimeException('Manifest integration test failed');
echo 'PRODUCTION_MANIFEST_TESTED_ON_FIXTURE='.count($m).PHP_EOL;
