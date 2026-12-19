<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym-instances.php';
function regCheck(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
function regCall(callable $fn,int $status=200):array{http_response_code(200);ob_start();try{$fn();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}regCheck(http_response_code()===$status,'Unexpected status '.http_response_code());return json_decode($raw,true,flags:JSON_THROW_ON_ERROR);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);require_once __DIR__.'/../lift-diary-private/migrate-gym-qr-release.php';regCheck(gymQrReleaseState($db)==='pending','QR release must be pending before fixture migration');regCheck(gymRegistryState($db)==='pending','Expected pending schema');gymRegistryInstall($db);gymRegistryInstall($db);regCheck(gymRegistryState($db)==='ready'&&gymPresenceAuditState($db)==='ready','Schema or presence audit not ready');
$id='boomerang-001';query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.quantity',3) WHERE id=?",$id);
$_GET=['equipment'=>$id];
$admin=['login'=>'fixture-admin','admin'=>1,'temporary'=>0];$call=fn($b)=>regCall(fn()=>gymRegistryEndpoint($db,$admin,true,(object)(['equipmentId'=>$id]+$b)));
regCall(fn()=>gymRegistryEndpoint($db,['admin'=>0],false,new stdClass),403);
regCall(fn()=>gymRegistryEndpoint($db,['admin'=>1,'temporary'=>1],false,new stdClass),403);
$_GET['athlete']='another';regCall(fn()=>gymRegistryEndpoint($db,$admin,false,new stdClass),403);unset($_GET['athlete']);
$initial=regCall(fn()=>gymRegistryEndpoint($db,$admin,false,new stdClass));regCheck($initial['activeCount']===0&&$initial['permissions']['gym']['allowed']&&$initial['permissions']['model']['textAllowed']&&!$initial['permissions']['model']['photosAllowed'],'Unexpected initial consent or inventory');
$b=['action'=>'create','count'=>2,'zone'=>'Zone A','requestId'=>'11111111-1111-4111-8111-111111111111'];
$s=$call($b);regCheck($s['activeCount']===2&&count($s['instances'])===2,'Batch not created');regCheck($s===$call($b),'Batch repeat modified inventory');
$one=$s['instances'][0];$two=$s['instances'][1];regCheck($one['id']!==$two['id']&&$one['code']!==$two['code']&&$one['confirmed']&&$two['confirmed'],'New instances must be confirmed by default');
$withdraw=$call(['action'=>'presence','id'=>$one['id'],'revision'=>$one['revision'],'confirmed'=>false]);regCheck(!$withdraw['instances'][0]['confirmed']&&$withdraw['pendingCount']===1,'Individual confirmation withdrawal failed');
$restore=$call(['action'=>'presence-batch','changes'=>[(object)['id'=>$one['id'],'revision'=>$withdraw['instances'][0]['revision'],'confirmed'=>true],(object)['id'=>$two['id'],'revision'=>$two['revision'],'confirmed'=>false]]]);regCheck($restore['confirmedCount']===1&&$restore['pendingCount']===1&&count($restore['history'])===3,'Bulk confirmation or audit failed');
regCall(fn()=>gymRegistryEndpoint($db,$admin,true,(object)['equipmentId'=>$id,'action'=>'presence-batch','changes'=>[(object)['id'=>$one['id'],'revision'=>$one['revision'],'confirmed'=>false]]]),409);
$one=array_values(array_filter($restore['instances'],fn($i)=>$i['id']===$one['id']))[0];$two=array_values(array_filter($restore['instances'],fn($i)=>$i['id']===$two['id']))[0];
$over=$b;$over['requestId']='22222222-2222-4222-8222-222222222222';regCall(fn()=>gymRegistryEndpoint($db,$admin,true,(object)(['equipmentId'=>$id]+$over)),409);
$arch=$call(['action'=>'instance','id'=>$one['id'],'revision'=>$one['revision'],'zone'=>'Zone B','archived'=>true]);regCheck($arch['activeCount']===1&&$arch['instances'][0]['code']===$one['code'],'Archive reused code');
$s=$call($over);regCheck($s['activeCount']===3&&count($s['instances'])===4,'Archived entry not retained');
$restore=['equipmentId'=>$id,'action'=>'instance','id'=>$one['id'],'revision'=>$arch['instances'][0]['revision'],'zone'=>'Zone B','archived'=>false];regCall(fn()=>gymRegistryEndpoint($db,$admin,true,(object)$restore),409);
$gp=$s['permissions']['gym'];$mp=$s['permissions']['model'];
$allow=['action'=>'gym-policy','allowed'=>true,'revision'=>$gp['revision'],'catalogRevision'=>$gp['catalogRevision']];
regCall(fn()=>gymRegistryEndpoint($db,$admin,true,(object)(['equipmentId'=>$id]+$allow)),400);
$s=$call($allow+['confirmed'=>true]);regCheck($s['permissions']['gym']['allowed'],'Gym consent missing');
$mp=$s['permissions']['model'];$s=$call(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>true,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);regCheck($s['permissions']['model']['photosAllowed'],'Photo consent missing');
query($db,'UPDATE gym_equipment SET revision=revision+1 WHERE id=?',$id);
$s=regCall(fn()=>gymRegistryEndpoint($db,$admin,false,new stdClass));regCheck($s['permissions']['model']['textAllowed']&&!$s['permissions']['model']['photosAllowed'],'Edited content must retain text only');
$gp=$s['permissions']['gym'];$s=$call(['action'=>'gym-policy','allowed'=>false,'revision'=>$gp['revision'],'catalogRevision'=>$gp['catalogRevision']]);regCheck(!$s['permissions']['gym']['allowed']&&!$s['permissions']['model']['textAllowed'],'Revocation failed');
// A confirmed model cannot be silently moved to another gym.
query($db,"INSERT INTO gym_locations(id,name,location) VALUES('fixture-registry-gym','Fixture registry gym','')");
$old=query($db,'SELECT data,photos,revision FROM gym_equipment WHERE id=?',$id)->fetch();
$move=(object)(json_decode($old['data'],true,flags:JSON_THROW_ON_ERROR)+['action'=>'machine','id'=>$id,'gymId'=>'fixture-registry-gym','revision'=>(int)$old['revision'],'archived'=>false,'photos'=>json_decode($old['photos'],true,flags:JSON_THROW_ON_ERROR)]);
regCall(fn()=>gymEndpoint($db,$admin,'/api/gym/admin',true,$move),409);
regCheck(query($db,'SELECT gym_id FROM gym_equipment WHERE id=?',$id)->fetchColumn()==='boomerang','Physical model silently moved');
echo "GYM_REGISTRY_SCHEMA_ROLE_BATCH_IDENTITY_ARCHIVE_PERMISSION_OK\n";
