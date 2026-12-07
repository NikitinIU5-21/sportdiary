<?php
declare(strict_types=1);
require __DIR__.'/migration_engine.php';
function check(bool $ok,string $msg):void { if (!$ok) throw new RuntimeException($msg); }
function rejects(callable $f,string $expected):void {
    try {$f();} catch (RuntimeException $e) {check(str_contains($e->getMessage(),$expected),'Wrong failure: '.$expected); return;}
    throw new RuntimeException('Expected refusal: '.$expected);
}
// Dedicated ephemeral GitHub Actions service only; no host/user/db inputs accepted.
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
$m=[['id'=>'202612080001_fixture','table'=>'accounts','column'=>'fixture_note','type'=>'VARCHAR(64)']];
$engine=new MigrationEngine($db);
if (($argv[1]??'')==='verify-restored') {
    check($engine->preview($m)===[],'Restored migration ledger mismatch');
    check($db->query("SELECT fixture_note FROM accounts WHERE login='fixture'")->fetchColumn()==='synthetic only','Restored fixture row mismatch');
    echo "SYNTHETIC_MYSQL_RESTORE_OK\n"; exit;
}
$dir=__DIR__.'/../lift-diary-private/';
foreach (['schema.sql','shared-templates.sql','achievements.sql','body.sql','body-photos.sql','body-drafts.sql','coach.sql','exercise-media.sql','help.sql','push.sql','rest-settings.sql','anatomy-extra/install.sql','smart-editor.sql'] as $file) {
    foreach (explode(';',file_get_contents($dir.$file)) as $sql) if(trim($sql)!=='') $db->exec($sql);
}
$contract=json_decode(file_get_contents(__DIR__.'/schema-contract.json'),true,flags:JSON_THROW_ON_ERROR);
$rows=$db->query("SELECT t.TABLE_NAME,t.ENGINE,c.COLUMN_NAME FROM information_schema.TABLES t JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA=t.TABLE_SCHEMA AND c.TABLE_NAME=t.TABLE_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
$observed=[];
foreach($rows as [$table,$storage,$col]) if($storage==='InnoDB') $observed[$table][$col]=true;
foreach($contract as $table=>$cols) foreach($cols as $col) check(isset($observed[$table][$col]),'Fixture schema missing '.$table.'.'.$col);
check($engine->preview($m)===[$m[0]['id']],'Preview should show pending');
check(!$db->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='lift_schema_migrations'")->fetchColumn(),'Preview wrote ledger');
$db->exec("INSERT INTO accounts(login,hash) VALUES ('fixture','synthetic')");
check($engine->apply($m)===[$m[0]['id']],'Apply failed');
check($engine->apply($m)===[],'Reapply not idempotent');
check($engine->preview($m)===[],'Applied migration still pending');
$changed=$m; $changed[0]['type']='JSON';
rejects(fn()=>$engine->preview($changed),'checksum or order drift');
$bad=$m; $bad[0]['type']='DROP TABLE accounts';
rejects(fn()=>$engine->preview($bad),'Unsupported');
$existing=$m; $existing[]=['id'=>'202612080002_existing','table'=>'accounts','column'=>'display_login','type'=>'VARCHAR(64)'];
rejects(fn()=>$engine->preview($existing),'Unregistered existing column');
$db->exec("UPDATE lift_schema_migrations SET status='running'");
rejects(fn()=>$engine->apply($m),'Interrupted migration');
$db->exec("UPDATE lift_schema_migrations SET status='applied'");
$db->exec("UPDATE accounts SET fixture_note='synthetic only' WHERE login='fixture'");
check($db->query("SELECT fixture_note FROM accounts WHERE login='fixture'")->fetchColumn()==='synthetic only','Existing record damaged');
echo "MIGRATION_PREVIEW_APPLY_IDEMPOTENCY_DRIFT_AND_INTERRUPTION_OK\n";
