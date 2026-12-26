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
// Club-wide inventory and atomic operations.
$_GET=['gym'=>'boomerang'];
$list=regCall(fn()=>gymRegistryEndpoint($db,$admin,false,new stdClass));
$model=array_values(array_filter($list['models'],fn($m)=>$m['equipmentId']===$id))[0];
regCheck($model['activeCount']===3&&$model['missingCount']===0,'Club inventory counts');
$active=array_values(array_filter($model['instances'],fn($i)=>!$i['archived']));
$changes=array_map(fn($i)=>(object)['id'=>$i['id'],'revision'=>$i['revision'],'confirmed'=>false],$active);
$clubCall=fn($b,$status=200)=>regCall(fn()=>gymRegistryEndpoint($db,$admin,true,(object)(['gymId'=>'boomerang']+$b)),$status);
$bad=$changes;$bad[1]=clone $bad[1];$bad[1]->revision++;
$clubCall(['action'=>'club-presence-batch','changes'=>$bad],409);
regCheck((int)query($db,'SELECT revision FROM gym_equipment_instances WHERE id=?',$active[0]['id'])->fetchColumn()===$active[0]['revision'],'Stale batch partially applied');
$clubCall(['action'=>'club-presence-batch','changes'=>$changes]);
$rows=regCall(fn()=>gymRegistryEndpoint($db,$admin,false,new stdClass));
$m=array_values(array_filter($rows['models'],fn($m)=>$m['equipmentId']===$id))[0];
regCheck($m['confirmedCount']===0,'Club presence failed');
$i=array_values(array_filter($m['instances'],fn($i)=>!$i['archived']))[0];
$archive=['action'=>'club-archive-batch','archived'=>true,'changes'=>[(object)['id'=>$i['id'],'revision'=>$i['revision']]]];
$clubCall($archive,400);$clubCall($archive+['confirmRevoke'=>true]);
$create=['action'=>'club-create-batch','requestId'=>'33333333-3333-4333-8333-333333333333','changes'=>[(object)['equipmentId'=>$id,'revision'=>$m['revision'],'count'=>1]]];
regCheck($clubCall($create)['created']===1,'Club create failed');
regCheck($clubCall($create)['created']===0,'Club create retry duplicated');
$clubCall(['action'=>'club-archive-batch','archived'=>false,'changes'=>[(object)['id'=>$i['id'],'revision'=>$i['revision']+1]]],409);
// A second model in the same club and a foreign model.
$source=query($db,'SELECT data,photos FROM gym_equipment WHERE id=?',$id)->fetch();
foreach(['fixture-batch-model'=>'boomerang','fixture-foreign-model'=>'fixture-registry-gym'] as $modelId=>$clubId){
 query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos) VALUES(?,?,?,?)',$modelId,$clubId,$source['data'],$source['photos']);
 query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone) VALUES(?,?,?,?,?)', $modelId==='fixture-batch-model'?str_repeat('a',32):str_repeat('b',32),$modelId,'44444444-4444-4444-8444-444444444444',1,'');
}
$changedRequest=$create;$changedRequest['changes'][]=(object)['equipmentId'=>'fixture-batch-model','revision'=>1,'count'=>1];
$clubCall($changedRequest,409);
regCheck((int)query($db,"SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id='fixture-batch-model'")->fetchColumn()===1,'Changed retry created extra instance');
$local=query($db,'SELECT id,revision FROM gym_equipment_instances WHERE equipment_id=? AND archived=0 ORDER BY inventory_no LIMIT 1',$id)->fetch();
$first=(object)['id'=>$local['id'],'revision'=>(int)$local['revision'],'confirmed'=>true];
$foreign=(object)['id'=>str_repeat('b',32),'revision'=>1,'confirmed'=>false];
$clubCall(['action'=>'club-presence-batch','changes'=>[$first,$foreign]],404);
regCheck((int)query($db,'SELECT revision FROM gym_equipment_instances WHERE id=?',$local['id'])->fetchColumn()===(int)$local['revision'],'Foreign batch partially applied');
$second=(object)['id'=>str_repeat('a',32),'revision'=>1,'confirmed'=>false];
$clubCall(['action'=>'club-presence-batch','changes'=>[$first,$second]]);
regCheck((int)query($db,'SELECT presence_confirmed FROM gym_equipment_instances WHERE id=?',$second->id)->fetchColumn()===0,'Cross-model batch failed');
regCheck((int)query($db,'SELECT presence_confirmed FROM gym_equipment_instances WHERE id=?',$foreign->id)->fetchColumn()===1,'Foreign instance changed');

// Automatic provisioning preserves existing presence and is idempotent.
$ensure=['action'=>'ensure-instances','equipmentId'=>'fixture-batch-model','revision'=>1];
$clubCall($ensure+[],200);
regCheck((int)query($db,"SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id='fixture-batch-model' AND archived=0")->fetchColumn()===3,'Automatic provisioning count');
regCheck($clubCall($ensure)['created']===0,'Automatic provisioning duplicated');
regCheck((int)query($db,"SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id='fixture-batch-model' AND presence_confirmed=1")->fetchColumn()===0,'Automatic provisioning confirmed presence');
$clubCall(array_replace($ensure,['revision'=>2]),409);
$clubCall(array_replace($ensure,['equipmentId'=>'fixture-foreign-model']),404);
// Model save provisions pending instances and rejects ambiguous reduction.
$saveId='fixture-save-presence';
$save=(object)array_merge(json_decode($source['data'],true,flags:JSON_THROW_ON_ERROR),['action'=>'machine','id'=>$saveId,'gymId'=>'boomerang','revision'=>0,'archived'=>false,'photos'=>json_decode($source['photos'],true,flags:JSON_THROW_ON_ERROR),'quantity'=>2]);
regCall(fn()=>gymEndpoint($db,$admin,'/api/gym/admin',true,$save));
regCheck((int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND presence_confirmed=0',$saveId)->fetchColumn()===2,'Save did not provision pending units');
$save->revision=1;$save->quantity=3;
regCall(fn()=>gymEndpoint($db,$admin,'/api/gym/admin',true,$save));
regCheck((int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND presence_confirmed=0',$saveId)->fetchColumn()===3,'Quantity increase failed');
$add=(object)['gymId'=>'boomerang','equipmentId'=>$saveId,'count'=>2,'revision'=>2,'requestId'=>'55555555-5555-4555-8555-555555555555'];
$added=gymRegistryAddConfirmed($db,$admin,$add);
regCheck($added['confirmedCount']===2&&$added['quantity']===3&&$added['activeCount']===3,'Adding count should confirm existing pending instances first');
$replay=gymRegistryAddConfirmed($db,$admin,$add);
regCheck($replay['confirmedCount']===2&&$replay['activeCount']===3,'Add request retry duplicated instances');
$add2=(object)['gymId'=>'boomerang','equipmentId'=>$saveId,'count'=>2,'revision'=>2,'requestId'=>'66666666-6666-4666-8666-666666666666'];
$added=gymRegistryAddConfirmed($db,$admin,$add2);
regCheck($added['confirmedCount']===4&&$added['activeCount']===4&&$added['quantity']===4,'Adding beyond pending must create and confirm new instances');
regCheck((int)query($db,'SELECT COUNT(*) FROM gym_equipment_presence_audit WHERE equipment_id=? AND is_confirmed=1',$saveId)->fetchColumn()===4,'Add action audit missing');
$save->revision=3;$save->quantity=2;
regCall(fn()=>gymEndpoint($db,$admin,'/api/gym/admin',true,$save),409);
regCheck((int)query($db,'SELECT revision FROM gym_equipment WHERE id=?',$saveId)->fetchColumn()===3,'Rejected reduction changed revision');
echo "GYM_SIMPLE_PRESENCE_PROVISION_OK\n";

echo "GYM_CLUB_INVENTORY_BATCH_OK\n";
echo "GYM_REGISTRY_SCHEMA_ROLE_BATCH_IDENTITY_ARCHIVE_PERMISSION_OK\n";
