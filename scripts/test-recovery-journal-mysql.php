<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/recovery-journal.php';
require __DIR__.'/../lift-diary-private/recovery-schema.php';
function ensureRecovery(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
// This dedicated isolated fixture may already contain the table from the backup tests.
if(recoverySchemaState($db)==='ready'){
 ensureRecovery((int)$db->query('SELECT COUNT(*) FROM recovery_journal')->fetchColumn()===0,'fixture journal must be empty before migration test');
 $db->exec('DROP TABLE recovery_journal');
}
ensureRecovery(runRecoveryMigration($db,false)===['before'=>'pending','after'=>'pending'],'preview must not create table');
ensureRecovery(recoverySchemaState($db)==='pending','table absent after preview');
ensureRecovery(runRecoveryMigration($db,true)===['before'=>'pending','after'=>'ready'],'explicit apply');
ensureRecovery(runRecoveryMigration($db,false)===['before'=>'ready','after'=>'ready'],'metadata preview ready');
assertRecoverySchema($db);
// Deliberately incompatible column in the isolated fixture only.
$db->exec('ALTER TABLE recovery_journal MODIFY revision BIGINT NOT NULL');
try {
 $rejected=false;
 try {runRecoveryMigration($db,false);}catch(RuntimeException $e){$rejected=str_contains($e->getMessage(),'revision');}
 ensureRecovery($rejected,'incompatible revision rejected');
 $rejected=false;
 try {runRecoveryMigration($db,true);}catch(RuntimeException $e){$rejected=str_contains($e->getMessage(),'revision');}
 ensureRecovery($rejected,'apply must refuse incompatible existing schema');
} finally {
 $db->exec('ALTER TABLE recovery_journal MODIFY revision BIGINT UNSIGNED NOT NULL');
}
assertRecoverySchema($db);
$a='recovery-fixture-a';$b='recovery-fixture-b';$day='2026-12-21';
foreach([$a,$b] as $u)query($db,'INSERT INTO accounts(login,hash,temporary) VALUES(?,?,0)',$u,'test-only');
try{
 $data=(object)['sleepMinutes'=>450,'energy'=>4];
 ensureRecovery(writeRecoveryJournal($db,$a,$day,$data,0),'create');
 $before=readRecoveryJournal($db,$a,$day);
 ensureRecovery(runRecoveryMigration($db,true)===['before'=>'ready','after'=>'ready'],'repeat apply no DDL');
 ensureRecovery(readRecoveryJournal($db,$a,$day)===$before,'repeat schema install preserves journal');
 $column=query($db,"SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='recovery_journal' AND COLUMN_NAME='revision'")->fetchColumn();
 ensureRecovery(strtolower((string)$column)==='bigint unsigned','revision schema');
 $rev=$before['revision'];
 ensureRecovery($rev>0,'revision');
 ensureRecovery(readRecoveryJournal($db,$b,$day)===null,'read isolation');
 ensureRecovery(!writeRecoveryJournal($db,$b,$day,$data,$rev),'write isolation');
 ensureRecovery(!deleteRecoveryJournal($db,$b,$day,$rev),'delete isolation');
 ensureRecovery(!writeRecoveryJournal($db,$a,$day,$data,0),'duplicate conflict');
 ensureRecovery(writeRecoveryJournal($db,$a,$day,(object)['energy'=>5],$rev),'update');
 ensureRecovery(!deleteRecoveryJournal($db,$a,$day,$rev),'stale delete');
 ensureRecovery(readRecoveryJournal($db,$a,$day)['data']['energy']===5,'updated data');
 ensureRecovery(deleteRecoveryJournal($db,$a,$day,readRecoveryJournal($db,$a,$day)['revision']),'delete');
 ensureRecovery(readRecoveryJournal($db,$a,$day)===null,'deleted');
 ensureRecovery(writeRecoveryJournal($db,$a,$day,$data,0),'recreate');
 ensureRecovery(!writeRecoveryJournal($db,$a,$day,$data,$rev),'stale update after recreate');
 ensureRecovery(!deleteRecoveryJournal($db,$a,$day,$rev),'stale delete after recreate');
 query($db,'DELETE FROM accounts WHERE login=?',$a);
 ensureRecovery(readRecoveryJournal($db,$a,$day)===null,'cascade');
 echo "RECOVERY_JOURNAL_MYSQL_OK\n";
}finally{foreach([$a,$b] as $u)query($db,'DELETE FROM accounts WHERE login=?',$u);}
