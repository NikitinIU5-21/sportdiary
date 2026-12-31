<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';require __DIR__.'/../lift-diary-private/gym-qr.php';require_once __DIR__.'/../lift-diary-private/gym-club-access.php';
require_once __DIR__.'/../lift-diary-private/migrate-gym-qr-release.php';
function qrCheck(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
function qrReject(callable $fn,int $code):void{try{$fn();}catch(DomainException $e){qrCheck($e->getCode()===$code,'Unexpected rejection');return;}throw new RuntimeException('Expected rejection');}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymRegistryInstall($db);qrCheck(gymPresenceAuditState($db)==='ready','Presence audit schema missing');qrCheck(gymQrState($db)==='pending','Expected pending');gymQrInstall($db);gymQrInstall($db);
$id='boomerang-002';$change=fn($b)=>gymRegistryChange($db,(object)(['equipmentId'=>$id]+$b));
$s=$change(['action'=>'create','count'=>1,'zone'=>'QR test','requestId'=>'33333333-3333-4333-8333-333333333333']);$instance=$s['instances'][0];$op=fn($action,$token=null)=>gymQrChange($db,(object)['equipmentId'=>$id,'instanceId'=>$instance['id'],'action'=>$action,'expectedToken'=>$token]);
// Previous registry fixture explicitly revoked the club policy; verify denial before isolating defaults.
if(!$s['permissions']['model']['textAllowed'])qrReject(fn()=>$op('issue'),409);
query($db,'DELETE FROM gym_qr_model_policy WHERE equipment_id=?',$id);
query($db,'DELETE FROM gym_qr_gym_policy WHERE gym_id=?','boomerang');
$s=gymRegistrySnapshot($db,gymRegistryModel($db,$id));
$defaultToken=$op('issue')['token'];qrCheck(gymQrPublicCard($db,$defaultToken)['photoCount']===0,'Default text permission missing');
$gp=$s['permissions']['gym'];$s=$change(['action'=>'gym-policy','allowed'=>true,'confirmed'=>true,'revision'=>$gp['revision'],'catalogRevision'=>$gp['catalogRevision']]);$mp=$s['permissions']['model'];$s=$change(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>false,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);
$t=$op('issue')['token'];qrCheck(gymQrToken($t)&&$op('issue')['token']===$t,'Issue not idempotent');$card=gymQrPublicCard($db,$t);qrCheck($card!==null&&$card['photoCount']===0&&!isset($card['notes'],$card['token'],$card['equipmentId'])&&$card['code']===$instance['code'],'Public DTO invalid');
// Simulate the installed legacy registry on the isolated fixture only.
qrCheck(gymQrAnalyticsState($db)==='pending','Expected pending analytics before legacy simulation');
gymQrAnalyticsInstall($db);
qrCheck(gymQrAnalyticsState($db)==='ready','Analytics install failed');
qrCheck(query($db,'SELECT DATABASE()')->fetchColumn()==='lift_fixture','Fixture database required');
$legacyPassport=gymQrAdminList($db,$id)[0];
$legacyRows=query($db,'SELECT id,inventory_no,revision,archived FROM gym_equipment_instances ORDER BY inventory_no')->fetchAll();
// Legacy schema simulation drops the new audit table: clear synthetic fixture audit rows first, preserving the existing QR passport and inventory.
$db->exec('DELETE FROM gym_equipment_presence_audit');
$db->exec('DROP TABLE gym_equipment_presence_audit');
$db->exec('ALTER TABLE gym_equipment_instances DROP COLUMN presence_confirmed');
qrCheck(gymQrReleaseState($db)==='upgrade','Legacy QR schema not recognized');
gymQrReleaseInstall($db);
gymQrReleaseInstall($db);
qrCheck(gymQrReleaseState($db)==='ready','Upgrade did not finish');
qrCheck(query($db,'SELECT id,inventory_no,revision,archived FROM gym_equipment_instances ORDER BY inventory_no')->fetchAll()===$legacyRows,'Upgrade changed legacy inventory');
qrCheck(gymQrAdminList($db,$id)[0]===$legacyPassport&&gymQrPublicCard($db,$t)!==null,'Upgrade changed existing passport');
// Upgrade the actual pre-category passport schema with a live token.
$passportRows=query($db,'SELECT id,instance_id,token,issued_at,revoked_at FROM gym_qr_passports ORDER BY id')->fetchAll();
$db->exec('ALTER TABLE gym_qr_passports DROP FOREIGN KEY gym_qr_category_gym_fk, DROP CHECK gym_qr_target_check, DROP INDEX gym_qr_category_active, DROP COLUMN gym_id, DROP COLUMN category, MODIFY instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL');
qrCheck(gymQrReleaseState($db)==='upgrade','Pre-category QR schema not recognized');
gymQrReleaseInstall($db);gymQrReleaseInstall($db);
qrCheck(gymQrReleaseState($db)==='ready'&&query($db,'SELECT id,instance_id,token,issued_at,revoked_at FROM gym_qr_passports ORDER BY id')->fetchAll()===$passportRows,'Category migration changed old passports');
qrCheck(gymQrPublicCard($db,$t)!==null,'Old QR no longer resolves');
$beforeWithdraw=gymQrAdminList($db,$id)[0];qrCheck($beforeWithdraw['token']===$t&&$beforeWithdraw['confirmed'],'Admin list should retain issued QR');
$withdrawn=gymRegistryChange($db,(object)['equipmentId'=>$id,'action'=>'presence','id'=>$instance['id'],'revision'=>$instance['revision'],'confirmed'=>false],['login'=>'fixture-admin','admin'=>1,'temporary'=>0]);
qrCheck($withdrawn['instances'][0]['confirmed']===false&&gymQrPublicCard($db,$t)===null&&gymQrTemporarilyUnavailable($db,$t),'Withdrawn confirmation must block public card without revoking QR');
$stillIssued=gymQrAdminList($db,$id)[0];qrCheck($stillIssued['token']===$t&&$stillIssued['issuedAt']===$beforeWithdraw['issuedAt'],'Withdrawing confirmation changed QR identity or issue date');
$restored=gymRegistryChange($db,(object)['equipmentId'=>$id,'action'=>'presence','id'=>$instance['id'],'revision'=>$withdrawn['instances'][0]['revision'],'confirmed'=>true],['login'=>'fixture-admin','admin'=>1,'temporary'=>0]);
qrCheck(count($restored['history'])===2&&$restored['history'][0]['actor_login']==='fixture-admin','Presence history was not persisted');
qrCheck($restored['instances'][0]['confirmed']===true&&gymQrPublicCard($db,$t)!==null&&gymQrAdminList($db,$id)[0]['token']===$t,'Reconfirmation must restore same QR');

$instance=$restored['instances'][0];$next=$op('replace',$t)['token'];qrCheck($next!==$t&&gymQrPublicCard($db,$t)===null&&gymQrPublicCard($db,$next)!==null,'Replacement failed');qrReject(fn()=>$op('replace',$t),409);
$mp=$s['permissions']['model'];$s=$change(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>true,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);qrCheck(gymQrPublicCard($db,$next)['photoCount']===2,'Photo approval missing');
query($db,'UPDATE gym_equipment SET revision=revision+1 WHERE id=?',$id);qrCheck(gymQrPublicCard($db,$next)!==null&&gymQrPublicCard($db,$next)['photoCount']===0,'Edited text must remain visible without photos');
$op('revoke',$next);qrCheck(gymQrPublicCard($db,$next)===null,'Revocation failed');
$s=gymRegistrySnapshot($db,gymRegistryModel($db,$id));$mp=$s['permissions']['model'];$s=$change(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>true,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);$third=$op('issue')['token'];
$s=$change(['action'=>'instance','id'=>$instance['id'],'revision'=>$instance['revision'],'zone'=>'QR test','archived'=>true]);qrCheck(gymQrPublicCard($db,$third)===null,'Archived instance visible');$row=$s['instances'][0];$change(['action'=>'instance','id'=>$row['id'],'revision'=>$row['revision'],'zone'=>'QR test','archived'=>false]);qrCheck(gymQrPublicCard($db,$third)===null,'Revoked passport resurrected');
qrCheck(gymQrPublicCard($db,str_repeat('f',32))===null,'Unknown token visible');
// Batch is atomic and repeat-safe, including already-issued instances.
$batchId='boomerang-003';query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.quantity',2) WHERE id=?",$batchId);
$bs=gymRegistryChange($db,(object)['equipmentId'=>$batchId,'action'=>'create','count'=>2,'zone'=>'Batch','requestId'=>'44444444-4444-4444-8444-444444444444']);
$ids=array_column($bs['instances'],'id');
$mp=$bs['permissions']['model'];$bs=gymRegistryChange($db,(object)['equipmentId'=>$batchId,'action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>false,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$bs['permissions']['gym']['revision']]);
$bad=(object)['gymId'=>'boomerang','instanceIds'=>[$ids[0],str_repeat('f',32)]];
qrReject(fn()=>gymQrIssueBatch($db,$bad),409);qrCheck(gymQrAdminList($db,$batchId)[0]['token']===null,'Partial batch issued');
$batch=(object)['gymId'=>'boomerang','instanceIds'=>$ids];qrCheck(gymQrIssueBatch($db,$batch)===['issued'=>2,'existing'=>0],'Batch failed');
$issued=gymQrAdminList($db,$batchId);qrCheck(gymQrIssueBatch($db,$batch)===['issued'=>0,'existing'=>2]&&gymQrAdminList($db,$batchId)===$issued,'Batch changed existing links');
$center=gymQrGymList($db,'boomerang');$byId=array_column($center['items'],null,'instanceId');qrCheck($byId[$ids[0]]['eligible']&&$byId[$ids[0]]['token']===$issued[0]['token'],'Center missing passport');
$batchWithdraw=gymRegistryChange($db,(object)['equipmentId'=>$batchId,'action'=>'presence-batch','changes'=>array_map(fn($i)=>(object)['id'=>$i['id'],'revision'=>$i['revision'],'confirmed'=>false],$bs['instances'])],['login'=>'fixture-admin','admin'=>1,'temporary'=>0]);
$center=gymQrGymList($db,'boomerang');$byId=array_column($center['items'],null,'instanceId');qrCheck(!$byId[$ids[0]]['eligible']&&$byId[$ids[0]]['token']===$issued[0]['token'],'Bulk withdrawal must keep QR issued but unavailable');
$batchRestore=gymRegistryChange($db,(object)['equipmentId'=>$batchId,'action'=>'presence-batch','changes'=>array_map(fn($i)=>(object)['id'=>$i['id'],'revision'=>$i['revision'],'confirmed'=>true],$batchWithdraw['instances'])],['login'=>'fixture-admin','admin'=>1,'temporary'=>0]);
qrCheck(count($batchRestore['history'])===4,'Bulk presence history missing events');
$center=gymQrGymList($db,'boomerang');$byId=array_column($center['items'],null,'instanceId');qrCheck($byId[$ids[0]]['eligible']&&$byId[$ids[0]]['token']===$issued[0]['token'],'Bulk reconfirmation must restore original QR');

$admin=['login'=>'fixture-admin','admin'=>1,'temporary'=>0];
$changes=array_map(fn($i)=>(object)['id'=>$i['id'],'revision'=>$i['revision']],$batchRestore['instances']);
gymRegistryClubPresence($db,$admin,(object)['gymId'=>'boomerang','changes'=>array_map(fn($i)=>(object)['id'=>$i->id,'revision'=>$i->revision,'confirmed'=>false],$changes)]);
foreach($issued as $passport)qrCheck(gymQrTemporarilyUnavailable($db,$passport['token']),'Club withdrawal must retain QR');
foreach($changes as $i)$i->revision++;
gymRegistryClubArchive($db,$admin,(object)['gymId'=>'boomerang','changes'=>$changes,'archived'=>true,'confirmRevoke'=>true]);
foreach($issued as $passport)qrCheck(gymQrPublicCard($db,$passport['token'])===null&&!gymQrTemporarilyUnavailable($db,$passport['token']),'Club archive must revoke QR');
foreach($changes as $i)$i->revision++;
gymRegistryClubArchive($db,$admin,(object)['gymId'=>'boomerang','changes'=>$changes,'archived'=>false]);
foreach($issued as $passport)qrCheck(gymQrPublicCard($db,$passport['token'])===null,'Club restore resurrected QR');
// Re-establish eligible passports for the subsequent analytics fixture, using new tokens only.
foreach($changes as $i)$i->revision++;
gymRegistryClubPresence($db,$admin,(object)['gymId'=>'boomerang','changes'=>array_map(fn($i)=>(object)['id'=>$i->id,'revision'=>$i->revision,'confirmed'=>true],$changes)]);
qrCheck(gymQrIssueBatch($db,$batch)===['issued'=>2,'existing'=>0],'Fixture QR reissue failed');
foreach($issued as $passport)qrCheck(gymQrPublicCard($db,$passport['token'])===null,'Old QR resurrected after reissue');
echo "GYM_CLUB_QR_ARCHIVE_CONTRACT_OK\n";
echo "GYM_QR_ISSUE_REPLACE_REVOKE_PUBLIC_PERMISSION_BATCH_OK\n";
// Issue #258: actual category lifecycle and scope, isolated synthetic data.
require_once __DIR__.'/../lift-diary-private/equipment-compatibility.php';
$categoryGym='qr-category-fixture';$otherGym='qr-category-other';
foreach([$categoryGym,$otherGym] as $g)query($db,'INSERT INTO gym_locations(id,name,location,archived,revision) VALUES(?,?,?,0,1)',$g,$g,'');
foreach(['dumbbell','standard_loadable_plate'] as $class){
 $profile='qr-fixture-'.$class;
 query($db,"INSERT INTO equipment_profiles(id,manufacturer,model,profile_kind,status,current_revision,created_at,updated_at) VALUES(?,'Fixture',?,'capability_class','active',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$profile,$class);
 query($db,"INSERT INTO equipment_profile_revisions(profile_id,revision,display_name,equipment_class,resistance_type,profile_data,status,created_by,created_at) VALUES(?,1,?,?, 'free_weight',JSON_OBJECT('equipment_role','free_weight'),'approved',NULL,UTC_TIMESTAMP(6))",$profile,$class,$class);
 foreach([$categoryGym,$otherGym] as $g){
  foreach([10,15] as $weight){
   $card='qr-'.substr(hash('sha256',$g.$class.$weight),0,24);
   query($db,"INSERT INTO gym_equipment(id,gym_id,data,photos,archived,revision) SELECT ?,?,JSON_SET(data,'$.quantity',1,'$.characteristics',JSON_OBJECT('weight_kg',CAST(? AS UNSIGNED)),'$.exerciseIds',JSON_ARRAY()),JSON_ARRAY(),0,1 FROM gym_equipment WHERE id=?",$card,$g,$weight,$id);
   query($db,"INSERT INTO gym_equipment_profile_links(equipment_id,profile_id,profile_revision,status,match_source,revision,reviewed_by,reviewed_at) VALUES(?,?,1,'confirmed','manual',1,NULL,UTC_TIMESTAMP(6))",$card,$profile);
   $unit=substr(hash('sha256',$card),0,32);
   query($db,"INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone,archived,presence_confirmed) VALUES(?,?,'12345678-1234-4123-8123-123456789012',1,'',0,1)",$unit,$card);
   qrReject(fn()=>gymQrChange($db,(object)['equipmentId'=>$card,'instanceId'=>$unit,'action'=>'issue']),409);
  }
 }
}
$categoryOp=fn($action,$category,$gym=null,$token=null,$user=null)=>gymQrCategoryChange($db,(object)['gymId'=>$gym??$categoryGym,'category'=>$category,'action'=>$action,'expectedToken'=>$token],$user??$admin);
$outsider=['login'=>'fixture-outsider','admin'=>0,'account_type'=>'athlete','active'=>1,'temporary'=>0];
qrReject(fn()=>$categoryOp('category-issue','dumbbell',$categoryGym,null,$outsider),404);
$dumb=$categoryOp('category-issue','dumbbell')['token'];
$plate=$categoryOp('category-issue','standard_loadable_plate')['token'];
$other=$categoryOp('category-issue','dumbbell',$otherGym)['token'];
qrCheck(count(array_unique([$dumb,$plate,$other]))===3&&$categoryOp('category-issue','dumbbell')['token']===$dumb,'Category QR uniqueness / idempotence');
$card=gymQrPublicCard($db,$dumb);
qrCheck($card['category']==='dumbbell'&&$card['quantity']===2&&$card['weights']===[['weightKg'=>10.0,'quantity'=>1],['weightKg'=>15.0,'quantity'=>1]],'Category public inventory wrong');
qrCheck(gymQrPublicCard($db,$plate)['category']==='standard_loadable_plate','Plate card wrong');
qrCheck(gymQrGymList($db,$categoryGym)['items']===[],'QR center exposes individual category items');
qrReject(fn()=>$categoryOp('category-replace','dumbbell',$categoryGym,$plate),409);
$replacement=$categoryOp('category-replace','dumbbell',$categoryGym,$dumb)['token'];
qrCheck($replacement!==$dumb&&gymQrPublicCard($db,$dumb)===null&&gymQrPublicCard($db,$replacement)!==null,'Category replacement failed');
qrReject(fn()=>$categoryOp('category-revoke','dumbbell',$categoryGym,$replacement,$outsider),404);
$categoryOp('category-revoke','dumbbell',$categoryGym,$replacement);
qrCheck(gymQrPublicCard($db,$replacement)===null&&gymQrPublicCard($db,$other)!==null&&gymQrPublicCard($db,$plate)!==null,'Category revocation leaked across target');
echo "GYM_CATEGORY_QR_MIGRATION_SCOPE_LIFECYCLE_OK\n";
