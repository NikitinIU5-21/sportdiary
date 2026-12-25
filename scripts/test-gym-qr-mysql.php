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