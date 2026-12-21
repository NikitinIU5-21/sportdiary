<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/body.php';
require __DIR__.'/../lift-diary-private/body-photos.php';
require __DIR__.'/../lift-diary-private/personal-backup.php';
function checkBackup(bool $v,string $m):void{if(!$v)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec(file_get_contents(__DIR__.'/../lift-diary-private/recovery-journal.sql'));
$a='backup-source';$b='backup-target';$c='backup-other';$id='backup-fixture-press';$wid='5b00a100-0000-4000-8000-000000000001';$day='2025-01-02';
foreach([$a,$b,$c] as $u)query($db,'INSERT INTO accounts(login,hash,temporary) VALUES(?,?,0)',$u,'test-only');
try{
 query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description) VALUES(?,?,?,?,?,?)',$a,$id,'Backup fixture press','backup fixture press','Грудь','Synthetic');
 $row=['id'=>$wid,'name'=>'Тестовая тренировка','date'=>$day,'items'=>[['id'=>$id,'sets'=>[['kg'=>40,'reps'=>10,'completed'=>true]],'difficulty'=>4,'comment'=>'Заметка']],'effort'=>'hard','createdAt'=>'2025-01-02T10:00:00.000Z'];
 query($db,"INSERT INTO records(owner,kind,id,data) VALUES(?,'workout',?,?)",$a,$wid,encodeJson($row));
 query($db,'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)',$a,$day,encodeJson(['weight'=>80,'waist'=>82,'_comment'=>'test']));
 query($db,'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)',$c,$day,encodeJson(['weight'=>99]));
 checkBackup(writeRecoveryJournal($db,$a,$day,(object)['sleepMinutes'=>450],0),'Journal seed');
 checkBackup(writeRecoveryJournal($db,$c,$day,(object)['sleepMinutes'=>300],0),'Other journal seed');
 $export=personalBackupExport($db,$a,false);checkBackup(count($export['records'])===1&&count($export['measurements'])===1&&count($export['exercises'])===1,'Export scope');
 checkBackup(count($export['recoveryJournal'])===1&&$export['recoveryJournal'][0]['data']->sleepMinutes===450,'Journal export scope');
 $payload=json_decode(encodeJson($export));$preview=personalBackupRestore($db,$b,$payload,false);checkBackup($preview['add']['workout']===1&&$preview['add']['measurements']===1,'Preview counts');
 checkBackup((int)query($db,'SELECT COUNT(*) FROM records WHERE owner=?',$b)->fetchColumn()===0,'Preview wrote records');
 checkBackup($preview['add']['recoveryJournal']===1&&readRecoveryJournal($db,$b,$day)===null,'Journal preview');
 $applied=personalBackupRestore($db,$b,$payload,true);checkBackup($applied===$preview,'Apply mismatch');
 checkBackup(readRecoveryJournal($db,$b,$day)['data']['sleepMinutes']===450,'Journal restored');
 $restored=personalBackupExport($db,$b,false);foreach(['records','exercises','measurements'] as $k)checkBackup(encodeJson($export[$k])===encodeJson($restored[$k]),'Round trip '.$k);
 $again=personalBackupRestore($db,$b,$payload,true);checkBackup(array_sum($again['add'])===0&&$again['skip']['workout']===1,'Duplicate');
 checkBackup($again['skip']['recoveryJournal']===1,'Journal duplicate');
 $conflict=personalBackupRestore($db,$c,$payload,true);checkBackup($conflict['conflict']['measurements']===1,'Date conflict');
 checkBackup($conflict['conflict']['recoveryJournal']===1&&readRecoveryJournal($db,$c,$day)['data']['sleepMinutes']===300,'Journal conflict preserves data');
 checkBackup(json_decode(query($db,'SELECT data FROM body_measurements WHERE owner=? AND day=?',$c,$day)->fetchColumn(),true)['weight']===99,'Overwrote existing measurement');
 $bad=json_decode(encodeJson($export));$bad->records[]=$bad->records[0];try{personalBackupRestore($db,$b,$bad,true);throw new LogicException('Expected duplicate rejection');}catch(DomainException $e){}
 $changed=json_decode(encodeJson($export));$changed->records[0]->record->name='Изменённая копия';
 $diff=personalBackupRestore($db,$b,$changed,true);checkBackup($diff['conflict']['workout']===1,'Changed ID conflict');
 $raw=photoDecode('UklGRjgAAABXRUJQVlA4ICwAAADwAQCdASoQABAAAUAmJaACdLoB+AAETAAA/vAb3/8btxhvwXf770BvAwAAAA==');
 query($db,"INSERT INTO body_photo_access(owner,mode) VALUES(?,'full'),(?,'full')",$a,$b);
 query($db,'INSERT INTO body_photos(owner,day,pose,content,bytes) VALUES(?,?,?,?,?)',$a,$day,'front',$raw,strlen($raw));
 $withPhotos=json_decode(encodeJson(personalBackupExport($db,$a,true)));
 checkBackup(count($withPhotos->photos)===1,'Photo export');
 checkBackup(personalBackupRestore($db,$b,$withPhotos,false)['add']['photos']===1,'Photo preview');
 checkBackup((int)query($db,'SELECT COUNT(*) FROM body_photos WHERE owner=?',$b)->fetchColumn()===0,'Photo preview wrote');
 checkBackup(personalBackupRestore($db,$b,$withPhotos,true)['add']['photos']===1,'Photo restore');
 checkBackup(query($db,'SELECT content FROM body_photos WHERE owner=? AND day=? AND pose=?',$b,$day,'front')->fetchColumn()===$raw,'Photo bytes');
 checkBackup(personalBackupRestore($db,$b,$withPhotos,true)['skip']['photos']===1,'Duplicate photo');
 checkBackup(personalBackupRestore($db,$c,$withPhotos,true)['conflict']['photos']===1,'Photo policy/date conflict');
 checkBackup(personalBackupExport($db,$a,false)['photos']===[],'Opt-out');
 try{personalBackupExport($db,$c,true);throw new LogicException('Expected blocked photos');}catch(DomainException $e){}
 echo "PERSONAL_BACKUP_ROUNDTRIP_AND_PHOTOS_OK\n";
}finally{foreach([$a,$b,$c] as $u){query($db,'DELETE FROM records WHERE owner=?',$u);query($db,'DELETE FROM exercises WHERE owner=?',$u);query($db,'DELETE FROM accounts WHERE login=?',$u);}}
