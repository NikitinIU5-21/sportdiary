<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/body.php';
require __DIR__.'/../lift-diary-private/body-photos.php';
require __DIR__.'/../lift-diary-private/personal-backup.php';
function checkBackup(bool $v,string $m):void{if(!$v)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$a='backup-source';$b='backup-target';$c='backup-other';$id='backup-fixture-press';$wid='5b00a100-0000-4000-8000-000000000001';$day='2025-01-02';
foreach([$a,$b,$c] as $u)query($db,'INSERT INTO accounts(login,hash,temporary) VALUES(?,?,0)',$u,'test-only');
try{
 query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description) VALUES(?,?,?,?,?,?)',$a,$id,'Backup fixture press','backup fixture press','Грудь','Synthetic');
 $row=['id'=>$wid,'name'=>'Тестовая тренировка','date'=>$day,'items'=>[['id'=>$id,'sets'=>[['kg'=>40,'reps'=>10,'completed'=>true]],'difficulty'=>4,'comment'=>'Заметка']],'effort'=>'hard','createdAt'=>'2025-01-02T10:00:00.000Z'];
 query($db,"INSERT INTO records(owner,kind,id,data) VALUES(?,'workout',?,?)",$a,$wid,encodeJson($row));
 query($db,'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)',$a,$day,encodeJson(['weight'=>80,'waist'=>82,'_comment'=>'test']));
 query($db,'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)',$c,$day,encodeJson(['weight'=>99]));
 $export=personalBackupExport($db,$a,false);checkBackup(count($export['records'])===1&&count($export['measurements'])===1&&count($export['exercises'])===1,'Export scope');
 $payload=json_decode(encodeJson($export));$preview=personalBackupRestore($db,$b,$payload,false);checkBackup($preview['add']['workout']===1&&$preview['add']['measurements']===1,'Preview counts');
 checkBackup((int)query($db,'SELECT COUNT(*) FROM records WHERE owner=?',$b)->fetchColumn()===0,'Preview wrote records');
 $applied=personalBackupRestore($db,$b,$payload,true);checkBackup($applied===$preview,'Apply mismatch');
 $restored=personalBackupExport($db,$b,false);foreach(['records','exercises','measurements'] as $k)checkBackup(encodeJson($export[$k])===encodeJson($restored[$k]),'Round trip '.$k);
 $again=personalBackupRestore($db,$b,$payload,true);checkBackup(array_sum($again['add'])===0&&$again['skip']['workout']===1,'Duplicate');
 $conflict=personalBackupRestore($db,$c,$payload,true);checkBackup($conflict['conflict']['measurements']===1,'Date conflict');
 checkBackup(json_decode(query($db,'SELECT data FROM body_measurements WHERE owner=? AND day=?',$c,$day)->fetchColumn(),true)['weight']===99,'Overwrote existing measurement');
 $bad=json_decode(encodeJson($export));$bad->records[]=$bad->records[0];try{personalBackupRestore($db,$b,$bad,true);throw new LogicException('Expected duplicate rejection');}catch(DomainException $e){}
 echo "PERSONAL_BACKUP_ROUNDTRIP_OK\n";
}finally{foreach([$a,$b,$c] as $u){query($db,'DELETE FROM records WHERE owner=?',$u);query($db,'DELETE FROM exercises WHERE owner=?',$u);query($db,'DELETE FROM accounts WHERE login=?',$u);}}
