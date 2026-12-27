<?php
declare(strict_types=1);
// Keep fixture progress output buffered until HTTP status assertions finish.
ob_start();
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym-floor-map.php';
require_once __DIR__.'/../lift-diary-private/gym-floor-map-variants.php';
require_once __DIR__.'/../lift-diary-private/gym-floor-map-draft.php';
require_once __DIR__.'/../lift-diary-private/gym-instances.php';

function floorMapCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function floorMapMustReject(callable $work,string $message):void{
 try{$work();}catch(RuntimeException $e){return;}
 throw new RuntimeException($message);
}
function floorMapCli(string $mode):string{
 $config=tempnam(sys_get_temp_dir(),'floor-map-config-');
 if($config===false)throw new RuntimeException('Unable to create fixture config');
 $settings=['db_host'=>'127.0.0.1','db_port'=>3306,'db_name'=>'lift_fixture','db_user'=>'lift_fixture','db_password'=>'fixture-only-password'];
 file_put_contents($config,'<?php return '.var_export($settings,true).';');chmod($config,0600);
 try{
  $pipes=[];$proc=proc_open([PHP_BINARY,__DIR__.'/../lift-diary-private/migrate-gym-floor-map.php',$mode,$config],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
  if(!is_resource($proc))throw new RuntimeException('Unable to start floor map migration CLI');
  fclose($pipes[0]);$stdout=stream_get_contents($pipes[1]);fclose($pipes[1]);stream_get_contents($pipes[2]);fclose($pipes[2]);$status=proc_close($proc);
  if($status!==0)throw new RuntimeException('Floor map migration CLI failed in fixture');
  return $stdout;
 }finally{if(is_file($config))unlink($config);}
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
gymRegistryInstall($db);
$initial=gymFloorMapState($db);
floorMapCheck(in_array($initial,['pending','ready'],true),'Unexpected initial floor map state');
$variantsInitial=$initial==='ready'?gymFloorMapVariantsState($db):'pending';
$preview=floorMapCli('--preview');
floorMapCheck(str_contains($preview,'GYM_FLOOR_MAP_SCHEMA_STATE='.strtoupper($initial))&&str_contains($preview,'GYM_FLOOR_MAP_VARIANTS_SCHEMA_STATE='.strtoupper($variantsInitial))&&str_contains($preview,'GYM_FLOOR_MAP_PREVIEW_OK'),'Read-only preview failed');
if($initial==='pending'){
 $count=(int)query($db,'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_FLOOR_MAP_TABLES.')')->fetchColumn();
 floorMapCheck($count===0,'Preview created floor map tables');
}
if($variantsInitial==='pending'){$count=(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_floor_plan_variants'")->fetchColumn();floorMapCheck($count===0,'Preview created variants table');}
if($initial==='pending'||$variantsInitial==='pending'){$applied=floorMapCli('--apply');floorMapCheck(str_contains($applied,'GYM_FLOOR_MAP_SCHEMA_READY')&&str_contains($applied,'GYM_FLOOR_MAP_VARIANTS_SCHEMA_READY'),'Apply did not report both schemas ready');}
floorMapCheck(gymFloorMapState($db)==='ready','Floor map schema not ready after installation');
floorMapCheck(gymFloorMapVariantsState($db)==='ready','Floor map variants schema not ready after installation');
gymFloorMapInstall($db);gymFloorMapVariantsInstall($db);
floorMapCheck(gymFloorMapState($db)==='ready'&&gymFloorMapVariantsState($db)==='ready','Repeated installation changed schema state');
$gym='floor-map-fixture';
query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)',$gym,'Floor map fixture','');
$otherGym='floor-map-other-fixture';
query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)',$otherGym,'Other floor map fixture','');
$level=bin2hex(random_bytes(16));$otherLevel=bin2hex(random_bytes(16));$room=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_floor_levels(id,gym_id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$level,$gym,'Ground floor',0);
query($db,'INSERT INTO gym_floor_levels(id,gym_id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$otherLevel,$otherGym,'Other floor',0);
floorMapMustReject(fn()=>query($db,'INSERT INTO gym_floor_rooms(id,gym_id,floor_id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',bin2hex(random_bytes(16)),$gym,$otherLevel,'Invalid cross-club room',0),'Cross-club floor reference was accepted');
query($db,'INSERT INTO gym_floor_rooms(id,gym_id,floor_id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$room,$gym,$level,'Main room',0);
$plan=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_floor_plans(id,gym_id,floor_id,room_id,name,layout_json,created_at,updated_at) VALUES(?,?,?,?,?,JSON_OBJECT(),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$plan,$gym,$level,$room,'Main plan');
$actor='floor-map-actor-fixture';
query($db,'INSERT INTO accounts(login,hash,admin,account_type,active,temporary,generation) VALUES(?,?,0,"athlete",1,0,0) ON DUPLICATE KEY UPDATE login=login',$actor,makePasswordHash('fixture-password'));
$revision=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_floor_plan_revisions(id,plan_id,revision,layout_json,created_by,created_at) VALUES(?,?,1,JSON_OBJECT(),?,UTC_TIMESTAMP(6))',$revision,$plan,$actor);
floorMapMustReject(fn()=>query($db,'INSERT INTO gym_floor_plan_revisions(id,plan_id,revision,layout_json,created_by,created_at) VALUES(?,?,1,JSON_OBJECT(),?,UTC_TIMESTAMP(6))',bin2hex(random_bytes(16)),$plan,$actor),'Duplicate plan revision was accepted');
$placementInstance=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos,archived,revision) VALUES(?,?,JSON_OBJECT("quantity",1),JSON_ARRAY(),0,1) ON DUPLICATE KEY UPDATE id=id','floor-map-equipment-fixture',$gym);
query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone) VALUES(?,?,?,?,?)',$placementInstance,'floor-map-equipment-fixture',bin2hex(random_bytes(16)),1,'Room');
query($db,'INSERT INTO gym_equipment_placements(instance_id,gym_id,floor_id,room_id,x_m,y_m,width_m,depth_m,rotation_deg,created_at,updated_at) VALUES(?,?,?,?,1.000,2.000,0.800,1.200,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$placementInstance,$gym,$level,$room);
floorMapMustReject(fn()=>query($db,'INSERT INTO gym_equipment_placements(instance_id,gym_id,floor_id,room_id,x_m,y_m,width_m,depth_m,rotation_deg,created_at,updated_at) VALUES(?,?,?,?,1,2,1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',bin2hex(random_bytes(16)),$gym,$level,$room),'Unknown physical instance placement was accepted');
$variantId=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_floor_plan_variants(id,gym_id,floor_id,room_id,name,layout_json,placements_json,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,JSON_OBJECT("saved",true),JSON_ARRAY(),?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$variantId,$gym,$level,$room,'Original layout',$actor,$actor);
floorMapMustReject(fn()=>query($db,'INSERT INTO gym_floor_plan_variants(id,gym_id,floor_id,room_id,name,layout_json,placements_json,created_at,updated_at) VALUES(?,?,?,?,?,JSON_OBJECT(),JSON_ARRAY(),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',bin2hex(random_bytes(16)),$gym,$level,$room,'original LAYOUT'),'Duplicate room variant name was accepted');
$beforeVariantLayout=query($db,'SELECT layout_json FROM gym_floor_plan_variants WHERE id=?',$variantId)->fetchColumn();
$renamed=gymFloorMapVariantSave($db,['login'=>$actor],$gym,$room,$variantId,'Renamed layout',[],[],true);
floorMapCheck($renamed['variantId']===$variantId&&$renamed['renamed']===true,'Rename did not update existing variant');
floorMapCheck((int)query($db,'SELECT COUNT(*) FROM gym_floor_plan_variants WHERE room_id=?',$room)->fetchColumn()===1,'Rename created a duplicate variant');
floorMapCheck(query($db,'SELECT name FROM gym_floor_plan_variants WHERE id=?',$variantId)->fetchColumn()==='Renamed layout','Variant name was not updated');
floorMapCheck(query($db,'SELECT layout_json FROM gym_floor_plan_variants WHERE id=?',$variantId)->fetchColumn()===$beforeVariantLayout,'Rename overwrote saved variant snapshot');
gymFloorMapVariantDelete($db,['login'=>$actor],$gym,$room,$variantId);
floorMapCheck(gymFloorMapVariantList($db,['login'=>$actor],$gym,$room)['variants']===[],'Variant delete failed');
$db->exec('ALTER TABLE gym_floor_rooms MODIFY COLUMN name VARCHAR(121) NOT NULL');
floorMapMustReject(fn()=>gymFloorMapState($db),'Malformed floor map schema was accepted');
$db->exec('ALTER TABLE gym_floor_rooms MODIFY COLUMN name VARCHAR(120) NOT NULL');
floorMapCheck(gymFloorMapState($db)==='ready','Fixture schema was not restored after contract test');
echo "GYM_FLOOR_MAP_SCHEMA_INSTALL_IDEMPOTENCE_FKS_AND_CONTRACT_OK\nGYM_FLOOR_MAP_VARIANTS_CREATE_RENAME_DELETE_OK\n";

require_once __DIR__.'/../lift-diary-private/account-purge.php';
query($db,'UPDATE gym_floor_plans SET updated_by=? WHERE id=?',$actor,$plan);
query($db,'UPDATE gym_floor_plan_revisions SET published_by=? WHERE id=?',$actor,$revision);
query($db,'UPDATE gym_equipment_placements SET updated_by=? WHERE instance_id=?',$actor,$placementInstance);
query($db,'UPDATE accounts SET active=0 WHERE login=?',$actor);
query($db,'INSERT INTO account_deletion_requests(owner,requested_at) VALUES(?,UTC_TIMESTAMP())',$actor);
$purge=accountPurgePlan($db,$actor);
floorMapCheck(!$purge['blockers'],'Floor map actor purge blocked');
accountPurgeFixture($db,$actor,$purge['digest']);
floorMapCheck((int)query($db,'SELECT COUNT(*) FROM gym_floor_plans WHERE id=? AND updated_by IS NULL',$plan)->fetchColumn()===1,'Plan not preserved');
floorMapCheck((int)query($db,'SELECT COUNT(*) FROM gym_floor_plan_revisions WHERE id=? AND created_by IS NULL AND published_by IS NULL',$revision)->fetchColumn()===1,'Revision not preserved');
floorMapCheck((int)query($db,'SELECT COUNT(*) FROM gym_equipment_placements WHERE instance_id=? AND updated_by IS NULL',$placementInstance)->fetchColumn()===1,'Placement not preserved');
echo "GYM_FLOOR_MAP_ACCOUNT_PURGE_OK\n";

query($db,'INSERT INTO gym_floor_map_revisions(gym_id,revision,snapshot_json,created_at) VALUES(?,1,JSON_OBJECT(),UTC_TIMESTAMP(6))',$gym);
query($db,'INSERT INTO gym_floor_map_state(gym_id,draft_revision,published_revision) VALUES(?,2,1)',$gym);
floorMapMustReject(fn()=>query($db,'UPDATE gym_floor_map_state SET published_revision=999 WHERE gym_id=?',$gym),'Unknown published revision accepted');
floorMapMustReject(fn()=>query($db,'INSERT INTO gym_floor_map_state(gym_id,draft_revision,published_revision) VALUES(?,2,1)',$otherGym),'Cross-club published revision accepted');
echo "GYM_FLOOR_MAP_PUBLICATION_FK_OK\n";

require_once __DIR__.'/../lift-diary-private/gym-floor-map-draft.php';
$adminLogin='floor-map-admin-fixture';
query($db,'INSERT INTO accounts(login,hash,admin,account_type,active,temporary,generation) VALUES(?,?,1,"super_admin",1,0,0)',$adminLogin,makePasswordHash('fixture-password'));
$admin=['login'=>$adminLogin,'admin'=>true];
$custom=['type'=>'custom','x'=>2,'y'=>1,'width'=>0.5,'depth'=>0.6,'rotation'=>45,'name'=>'Колонна','color'=>'#abcdef','work'=>0];
$layout=['version'=>1,'walls'=>[['x1'=>0,'y1'=>0,'x2'=>5,'y2'=>0],['x1'=>5,'y1'=>0,'x2'=>5,'y2'=>4],['x1'=>5,'y1'=>4,'x2'=>0,'y2'=>4],['x1'=>0,'y1'=>4,'x2'=>0,'y2'=>0]],'objects'=>[$custom]];
$rejectCode=static function(callable $fn,int $code):void{
 try{$fn();}catch(DomainException $e){floorMapCheck($e->getCode()===$code,'Unexpected domain status');return;}
 throw new RuntimeException('Expected domain rejection');
};
$rejectCode(fn()=>gymFloorMapGeometry(['version'=>1,'walls'=>[],'objects'=>[],'private'=>'forbidden']),422);
$rejectCode(fn()=>gymFloorMapCreateFloor($db,['login'=>'not-admin'],$gym,2,'Denied'),403);
foreach([['color'=>'red'],['work'=>-1],['name'=>str_repeat('x',121)]] as $invalid){
 $bad=$layout;$bad['objects'][0]=array_replace($custom,$invalid);
 $rejectCode(fn()=>gymFloorMapGeometry($bad),422);
}
$save=gymFloorMapSaveGeometry($db,$admin,$gym,2,$room,$layout);
floorMapCheck($save['revision']===3,'Draft revision not incremented');
$rejectCode(fn()=>gymFloorMapCreateFloor($db,$admin,$gym,2,'Stale'),409);
floorMapCheck(gymFloorMapPublish($db,$admin,$gym,3)===3,'Publication failed');
$old=gymFloorMapPublished($db,$admin,$gym);
floorMapCheck($old['revision']===3&&count($old['map']['placements'])===1,'Published placement missing');
$new=gymFloorMapCreateRoom($db,$admin,$gym,3,$level,'Second room');
$move=gymFloorMapPlaceEquipment($db,$admin,$gym,4,$placementInstance,$new['result']['id'],2,3,1,1,90);
floorMapCheck($move['revision']===5,'Move revision wrong');
floorMapCheck(gymFloorMapPublished($db,$admin,$gym)['map']['placements'][0]['room_id']===$room,'Draft leaked into publication');
floorMapCheck(gymFloorMapPublish($db,$admin,$gym,5)===5,'Second publication failed');
floorMapCheck(gymFloorMapEquipmentLocations($db,$admin,$gym,$placementInstance,null)['locations'][0]['room_id']===$new['result']['id'],'Published move missing');
$restore=gymFloorMapRestoreDraft($db,$admin,$gym,5,3);
floorMapCheck($restore['revision']===6,'Restore revision wrong');
floorMapCheck(gymFloorMapPublished($db,$admin,$gym)['revision']===5,'Restore changed publication');
floorMapCheck(gymFloorMapPublish($db,$admin,$gym,6)===6,'Restored publication failed');
floorMapCheck(gymFloorMapEquipmentLocations($db,$admin,$gym,$placementInstance,null)['locations'][0]['room_id']===$room,'Restored location wrong');
echo "GYM_FLOOR_MAP_DOMAIN_PUBLICATION_RESTORE_OK\n";

$beforeName=query($db,'SELECT name FROM gym_floor_rooms WHERE id=?',$room)->fetchColumn();
try {
 gymFloorMapDraftEdit($db,$admin,$gym,6,function()use($db,$room){
  query($db,'UPDATE gym_floor_rooms SET name=? WHERE id=?','Rollback sentinel',$room);
  throw new DomainException('Forced fixture rollback',422);
 });
 throw new RuntimeException('Expected rollback');
}catch(DomainException $e){floorMapCheck($e->getMessage()==='Forced fixture rollback','Unexpected rollback reason');}
floorMapCheck(!$db->inTransaction(),'Transaction left open');
floorMapCheck(query($db,'SELECT name FROM gym_floor_rooms WHERE id=?',$room)->fetchColumn()===$beforeName,'Failed edit leaked into draft');
floorMapCheck((int)query($db,'SELECT draft_revision FROM gym_floor_map_state WHERE gym_id=?',$gym)->fetchColumn()===6,'Failed edit incremented revision');
floorMapCheck(gymFloorMapPublished($db,$admin,$gym)['revision']===6,'Failed edit changed publication');
$rejectCode(fn()=>gymFloorMapArchiveNode($db,$admin,$gym,6,'room',$room),409);
$rejectCode(fn()=>gymFloorMapCreateRoom($db,$admin,$gym,6,$otherLevel,'Cross-club'),404);
echo "GYM_FLOOR_MAP_ROLLBACK_AND_OWNERSHIP_OK\n";

$second=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$second->exec('SET SESSION innodb_lock_wait_timeout=1');
$db->beginTransaction();
try {
 gymFloorMapLockDraft($db,$admin,$gym,6);
 try {
  gymFloorMapCreateFloor($second,$admin,$gym,6,'Concurrent blocked');
  throw new RuntimeException('Concurrent writer bypassed lock');
 }catch(PDOException $e){floorMapCheck((int)($e->errorInfo[1]??0)===1205,'Expected lock timeout');}
 floorMapCheck(!$second->inTransaction(),'Concurrent failure left transaction open');
}finally{if($db->inTransaction())$db->rollBack();}
$first=gymFloorMapCreateFloor($db,$admin,$gym,6,'First writer');
floorMapCheck($first['revision']===7,'First writer revision mismatch');
$rejectCode(fn()=>gymFloorMapCreateFloor($second,$admin,$gym,6,'Stale second writer'),409);
$retry=gymFloorMapCreateFloor($second,$admin,$gym,7,'Retried second writer');
floorMapCheck($retry['revision']===8,'Retry revision mismatch');
floorMapCheck(gymFloorMapPublished($db,$admin,$gym)['revision']===6,'Concurrent edits changed publication');
echo "GYM_FLOOR_MAP_CONCURRENT_WRITERS_OK\n";

query($db,'UPDATE gym_equipment_instances SET presence_confirmed=0 WHERE id=?',$placementInstance);
$diagnostic=gymFloorMapSnapshot($db,$gym,true);
floorMapCheck(in_array('unavailable_placement',array_column($diagnostic['issues'],'code'),true),'Missing unavailable placement diagnostic');
$rejectCode(fn()=>gymFloorMapPublish($db,$admin,$gym,8),409);
floorMapCheck(gymFloorMapPublished($db,$admin,$gym)['revision']===6,'Invalid draft changed publication');
query($db,'UPDATE gym_equipment_instances SET presence_confirmed=1 WHERE id=?',$placementInstance);
floorMapCheck(gymFloorMapSnapshot($db,$gym,true)['issues']===[],'Diagnostic persisted after correction');
echo "GYM_FLOOR_MAP_DRAFT_DIAGNOSTICS_OK\n";

require_once __DIR__.'/../lift-diary-private/gym-floor-map-endpoint.php';
$endpointCall=static function(callable $fn,int $status=200):array{
 http_response_code(200);ob_start();
 try{$fn();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 floorMapCheck(http_response_code()===$status,'Unexpected floor map HTTP status '.http_response_code().' expected '.$status);
 return json_decode($raw,true,512,JSON_THROW_ON_ERROR);
};
$_GET=['gym'=>$gym];
$read=fn($user,$post=false)=>gymFloorMapReadEndpoint($db,$user,'/api/gym/floor-map',$post);
$adminRead=fn($user)=>gymFloorMapAdminEndpoint($db,$user,false,new stdClass);
$adminPost=fn($user,$body)=>gymFloorMapAdminEndpoint($db,$user,true,(object)$body);
floorMapCheck($endpointCall(fn()=>$read($admin))['publication']['revision']===6,'Published HTTP revision mismatch');
floorMapCheck($endpointCall(fn()=>$adminRead($admin))['draftRevision']===8,'Draft HTTP revision mismatch');
$endpointCall(fn()=>$read($admin,true),405);
$endpointCall(fn()=>$read(['login'=>'unknown','admin'=>0]),403);
$endpointCall(fn()=>$adminRead(['login'=>'unknown','admin'=>0]),403);
$endpointCall(fn()=>$read(array_merge($admin,['temporary'=>1])),403);
$endpointCall(fn()=>$adminPost($admin,['gym'=>$gym,'action'=>'createFloor','expectedRevision'=>7,'name'=>'Stale HTTP']),409);
$endpointCall(fn()=>$adminPost($admin,['gym'=>$gym,'action'=>'createFloor','expectedRevision'=>'8','name'=>'Invalid HTTP']),422);
$created=$endpointCall(fn()=>$adminPost($admin,['gym'=>$gym,'action'=>'createFloor','expectedRevision'=>8,'name'=>'HTTP floor']));
floorMapCheck($created['revision']===9,'HTTP write revision mismatch');
floorMapCheck($endpointCall(fn()=>$read($admin))['publication']['revision']===6,'HTTP draft leaked into publication');
$published=$endpointCall(fn()=>$read($admin))['publication']['map'];
$roomPlans=array_values(array_filter($published['plans'],fn($p)=>$p['room_id']===$room));
floorMapCheck(count($roomPlans)===1,'Restored room plan missing');
floorMapCheck($roomPlans[0]['layout']==gymFloorMapGeometry($layout),'Custom metadata lost after save, publish, restore and API read');
echo "GYM_FLOOR_MAP_CUSTOM_METADATA_PERSISTENCE_OK\n";
$_GET=[];
echo "GYM_FLOOR_MAP_ENDPOINT_STATUS_AND_REVISION_OK\n";


if(gymClubAccessState($db)==='pending')gymClubAccessInstall($db);
$member='floor-map-member-fixture';$manager='floor-map-manager-fixture';$foreign='floor-map-foreign-fixture';
foreach([[$member,'athlete'],[$manager,'club_admin'],[$foreign,'club_admin']] as [$login,$type]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,0,?,1,0,0)',$login,$login,$login,makePasswordHash('fixture-password'),$type);
}
gymClubStaffInsert($db,$gym,$manager,$adminLogin);
gymClubStaffInsert($db,$otherGym,$foreign,$adminLogin);
$key=gymAccessCodeKey(['gym_access_code_key'=>'fixture-floor-map-secret-not-production']);
$issued=gymAccessIssueBatch($db,$gym,$adminLogin,1,$key);
$challenge=gymAccessPrepare($db,$issued['codes'][0]['code'],'198.51.100.77',$key);
$memberUser=['login'=>$member,'admin'=>0,'account_type'=>'athlete','temporary'=>0];
gymAccessActivate($db,$memberUser,$challenge['challengeToken']);
$managerUser=['login'=>$manager,'admin'=>0,'account_type'=>'club_admin','temporary'=>0];
$foreignUser=['login'=>$foreign,'admin'=>0,'account_type'=>'club_admin','temporary'=>0];
$_GET=['gym'=>$gym];
floorMapCheck($endpointCall(fn()=>$read($memberUser))['publication']['revision']===6,'Member publication missing');
$endpointCall(fn()=>$adminRead($memberUser),403);
$endpointCall(fn()=>$adminPost($memberUser,['gym'=>$gym,'action'=>'createFloor','expectedRevision'=>9,'name'=>'Denied']),403);
floorMapCheck($endpointCall(fn()=>$adminRead($managerUser))['draftRevision']===9,'Assigned manager draft missing');
$endpointCall(fn()=>$adminRead($foreignUser),403);
$endpointCall(fn()=>$read($foreignUser),403);
query($db,"UPDATE gym_memberships SET status='suspended' WHERE gym_id=? AND account_login=?",$gym,$member);
$endpointCall(fn()=>$read($memberUser),403);
$_GET=[];
// Preserve synthetic staff for the immediately following isolated HTTP fixture.
query($db,"UPDATE gym_memberships SET status='active' WHERE gym_id=? AND account_login=?",$gym,$member);
echo "GYM_FLOOR_MAP_ENDPOINT_CLUB_ROLES_OK\n";


foreach(['super_admin','club_admin'] as $type){
 foreach(['/api/gym/floor-map/admin','/api/gym/floor-map','/api/gym/equipment-location'] as $route)
  floorMapCheck(accountRouteAllowed($type,$route),'Central role policy blocked floor map route');
}
floorMapCheck(!accountRouteAllowed('athlete','/api/gym/floor-map/admin'),'Central policy allowed athlete admin route');
floorMapCheck(accountRouteAllowed('athlete','/api/gym/floor-map')&&accountRouteAllowed('athlete','/api/gym/equipment-location'),'Central policy blocked athlete map reads');
echo "GYM_FLOOR_MAP_CENTRAL_ROUTE_POLICY_OK\n";

// Verify atomic save and retain the monotonic revision for the HTTP fixture.
$placement=['instanceId'=>$placementInstance,'x'=>2,'y'=>3,'width'=>1,'depth'=>1,'rotation'=>90];
$before=gymFloorMapSnapshot($db,$gym,true);
$bad=$placement;$bad['instanceId']=bin2hex(random_bytes(16));
$rejectCode(fn()=>gymFloorMapSaveRoom($db,$admin,$gym,9,$room,$layout,[$placement,$bad]),404);
floorMapCheck(gymFloorMapSnapshot($db,$gym,true)===$before,'Failed atomic room save changed draft');
floorMapCheck((int)query($db,'SELECT draft_revision FROM gym_floor_map_state WHERE gym_id=?',$gym)->fetchColumn()===9,'Failed atomic room save changed revision');
$rejectCode(fn()=>gymFloorMapSaveRoom($db,$admin,$gym,9,$room,$layout,[$placement,$placement]),422);
$rejectCode(fn()=>gymFloorMapSaveRoom($db,$admin,$gym,8,$room,$layout,[$placement]),409);
// Exercise successful save; subsequent HTTP tests expect revision 10.
$saved=gymFloorMapSaveRoom($db,$admin,$gym,9,$room,$layout,[$placement]);
floorMapCheck($saved['revision']===10&&$saved['result']['placementCount']===1,'Atomic save result incorrect');
floorMapCheck(gymFloorMapPublished($db,$admin,$gym)['revision']===6,'Atomic save changed publication');
echo "GYM_FLOOR_MAP_ATOMIC_ROOM_SAVE_OK\n";
ob_end_flush();
