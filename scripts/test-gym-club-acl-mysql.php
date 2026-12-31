<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym-club-access.php';
require_once __DIR__.'/../lift-diary-private/club-admin-audit.php';
require __DIR__.'/../lift-diary-private/gym-instances.php';
require __DIR__.'/../lift-diary-private/gym-qr.php';
require __DIR__.'/../lift-diary-private/gym-qr-analytics.php';
require __DIR__.'/club_admin_cleanup.php';
function aclCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function aclCall(callable $work,int $status=200):array{
 http_response_code(200);ob_start();
 try{$work();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 aclCheck(http_response_code()===$status,'Unexpected API status '.http_response_code().' (expected '.$status.')');
 return json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
}
function aclPhoto(PDO $db,array $user,string $equipment,int $status):void{
 $_GET=['id'=>$equipment,'position'=>'0'];http_response_code(200);ob_start();
 gymEndpoint($db,$user,'/api/gym/photo',false,new stdClass);$raw=ob_get_clean();
 aclCheck(http_response_code()===$status,'Unexpected equipment photo status '.http_response_code().' (expected '.$status.')');
 if($status===200)aclCheck(strlen($raw)>100,'Expected equipment photo bytes were not returned');
 $_GET=[];
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);

aclCheck(accountIdentityValid(['account_type'=>'athlete','admin'=>0]),'Valid athlete account identity rejected');
aclCheck(accountIdentityValid(['account_type'=>'club_admin','admin'=>0]),'Valid club admin identity rejected');
aclCheck(accountIdentityValid(['account_type'=>'super_admin','admin'=>1]),'Valid super admin identity rejected');
aclCheck(!accountIdentityValid(['account_type'=>'club_admin','admin'=>1]),'Mismatched club admin with platform flag accepted');
aclCheck(!accountIdentityValid(['account_type'=>'super_admin','admin'=>0]),'Mismatched super admin without platform flag accepted');
aclCheck(!accountIdentityValid(['account_type'=>'unknown','admin'=>0]),'Unknown account identity accepted');
aclCheck(accountRouteAllowed('athlete','/api/record'),'Athlete lost access to personal diary API');
aclCheck(!accountRouteAllowed('athlete','/api/accounts'),'Athlete can reach account administration API');
aclCheck(!accountRouteAllowed('athlete','/api/gym/access/admin'),'Athlete can reach club access administration API');
aclCheck(accountRouteAllowed('club_admin','/api/gym/admin'),'Club admin cannot reach club equipment workspace');
aclCheck(accountRouteAllowed('club_admin','/api/gym/qr/admin'),'Club admin cannot reach QR administration');
aclCheck(!accountRouteAllowed('club_admin','/api/accounts'),'Club admin can reach platform account administration');
aclCheck(!accountRouteAllowed('club_admin','/api/record'),'Club admin can reach athlete diary API');
aclCheck(accountRouteAllowed('super_admin','/api/accounts'),'Super admin cannot reach platform account administration');
aclCheck(accountRouteAllowed('super_admin','/api/gym/staff/admin'),'Super admin cannot manage club administrators');
aclCheck(!accountRouteAllowed('super_admin','/api/record'),'Super admin can reach athlete diary API');
aclCheck(!accountRouteAllowed('unknown','/api/state'),'Unknown account type was not denied by default');

gymInstall($db);
if(gymClubAccessState($db)==='pending')gymClubAccessInstall($db);
clubAdminAuditInstall($db);
if(gymRegistryState($db)==='pending')gymRegistryInstall($db);
if(gymQrState($db)==='pending')gymQrInstall($db);
if(gymQrAnalyticsState($db)==='pending')gymQrAnalyticsInstall($db);
aclCheck(gymClubAccessState($db)==='ready'&&gymRegistryState($db)==='ready'&&gymQrState($db)==='ready'&&gymQrAnalyticsState($db)==='ready','Required club, registry or QR schema is not ready');
$key=gymAccessCodeKey(['gym_access_code_key'=>'fixture-code-secret-not-production']);
$alpha='acl-club-alpha';$beta='acl-club-beta';
$platform='acl-platform-admin';$manager='acl-club-manager';$second='acl-second-manager';$outsider='acl-outsider';$inactive='acl-inactive';
$equipA='acl-alpha-machine';$equipB='acl-beta-machine';$created='acl-alpha-created';
$logins=[$platform,$manager,$second,$outsider,$inactive];
query($db,'DELETE FROM club_admin_audit WHERE actor_login=?',$platform);
$gymIds=[$alpha,$beta];$equipmentIds=[$equipA,$equipB,$created];
foreach($gymIds as $gym){
 query($db,'DELETE c FROM gym_access_challenges c JOIN gym_access_codes a ON a.id=c.access_code_id WHERE a.gym_id=?',$gym);
 query($db,'DELETE FROM gym_memberships WHERE gym_id=?',$gym);
 query($db,'DELETE FROM gym_club_staff WHERE gym_id=?',$gym);
 query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
}
foreach($logins as $login)query($db,'DELETE FROM gym_club_staff WHERE account_login=? OR granted_by=? OR revoked_by=?',$login,$login,$login);
foreach($equipmentIds as $id){
 query($db,'DELETE d FROM gym_qr_daily d JOIN gym_equipment_instances i ON i.id=d.instance_id WHERE i.equipment_id=?',$id);
 query($db,'DELETE p FROM gym_qr_passports p JOIN gym_equipment_instances i ON i.id=p.instance_id WHERE i.equipment_id=?',$id);
 query($db,'DELETE FROM gym_equipment_instances WHERE equipment_id=?',$id);
 query($db,'DELETE FROM gym_qr_model_policy WHERE equipment_id=?',$id);
 query($db,'DELETE FROM gym_equipment WHERE id=?',$id);
}
foreach($gymIds as $gym)query($db,'DELETE FROM gym_qr_gym_policy WHERE gym_id=?',$gym);
foreach($gymIds as $gym)query($db,'DELETE FROM gym_locations WHERE id=?',$gym);
foreach($logins as $login)query($db,'DELETE FROM accounts WHERE login=?',$login);
foreach([[$platform,1,1,'super_admin'],[$manager,0,1,'club_admin'],[$second,0,1,'club_admin'],[$outsider,0,1,'athlete'],[$inactive,0,0,'club_admin']] as [$login,$admin,$active,$type]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,?,?,?,0,0)',
  $login,$login,$login,password_hash('fixture-password',PASSWORD_DEFAULT),$admin,$type,$active);
}
foreach([[$alpha,'ACL Club Alpha'],[$beta,'ACL Club Beta']] as [$gym,$name])
 query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?)',$gym,$name,'Fixture address');
foreach([[$equipA,$alpha],[$equipB,$beta]] as [$equipment,$gym])
 query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos) SELECT ?,?,data,photos FROM gym_equipment WHERE id=?',$equipment,$gym,'boomerang-001');
$platformUser=['login'=>$platform,'admin'=>1,'account_type'=>'super_admin','active'=>1,'temporary'=>0];
$managerUser=['login'=>$manager,'admin'=>0,'account_type'=>'club_admin','active'=>1,'temporary'=>0];
$secondUser=['login'=>$second,'admin'=>0,'account_type'=>'club_admin','active'=>1,'temporary'=>0];
$outsiderUser=['login'=>$outsider,'admin'=>0,'account_type'=>'athlete','temporary'=>0];
$clubBootstrap=aclCall(fn()=>clubAdminState($db,$managerUser));
aclCheck(($clubBootstrap['roleHome']??false)===true&&isset($clubBootstrap['exercises']),'Club-admin bootstrap is missing shared exercise catalog');
foreach(['diary','offlineOwner','sharedTemplates','restSettings','overviewLayout','coachInfo'] as $forbidden)
 aclCheck(!array_key_exists($forbidden,$clubBootstrap),'Club-admin bootstrap leaked athlete state: '.$forbidden);

$adminBootstrap=aclCall(fn()=>adminState($db,$platformUser));
aclCheck(($adminBootstrap['roleHome']??false)===true&&isset($adminBootstrap['exercises'],$adminBootstrap['sharedTemplates'],$adminBootstrap['achievementSettings']),'Super-admin bootstrap is missing required platform data');
foreach(['diary','offlineOwner','restSettings','overviewLayout','bottomNavigation','characterSettings','coachInfo'] as $forbidden)
 aclCheck(!array_key_exists($forbidden,$adminBootstrap),'Super-admin bootstrap leaked athlete state: '.$forbidden);

aclCheck(gymCanManage($db,$platformUser,$alpha)&&gymCanManage($db,$platformUser,$beta),'Platform admin lost global access');
aclCheck(!gymCanManage($db,$managerUser,$alpha)&&!gymCanManageAny($db,$managerUser),'Unassigned account received club access');
$permissions=aclCall(fn()=>gymClubPermissionsEndpoint($db,$managerUser));aclCheck($permissions['canManage']===false,'Unassigned account permission probe was positive');
$_GET=[];
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$managerUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$manager]),403);
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$manager]),409);
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$outsider]),409);
$createdAdmin='АдминистраторКлубаБумеранг2026';
$createdKey=loginName($createdAdmin);
$createBody=(object)['login'=>$createdAdmin,'password'=>'fixture-password-2','gymId'=>$alpha];
aclCall(fn()=>createClubAdminAccount($db,$managerUser,$createBody),403);
aclCall(fn()=>createClubAdminAccount($db,$platformUser,(object)['login'=>$createdAdmin,'password'=>'fixture-password-2']),400);
aclCall(fn()=>createClubAdminAccount($db,$platformUser,(object)['login'=>$createdAdmin,'password'=>'fixture-password-2','gymId'=>'missing-fixture-gym']),404);
query($db,'UPDATE gym_locations SET archived=1 WHERE id=?',$beta);
aclCall(fn()=>createClubAdminAccount($db,$platformUser,(object)['login'=>$createdAdmin,'password'=>'fixture-password-2','gymId'=>$beta]),409);
query($db,'UPDATE gym_locations SET archived=0 WHERE id=?',$beta);
$bogusActor=$platformUser;$bogusActor['login']='acl-nonexistent-actor';
aclCall(fn()=>createClubAdminAccount($db,$bogusActor,$createBody),503);
aclCheck(!query($db,'SELECT 1 FROM accounts WHERE login_key=?',$createdKey)->fetchColumn(),'Failed assignment left an orphan identity');
$createdResult=aclCall(fn()=>createClubAdminAccount($db,$platformUser,$createBody));
aclCheck($createdResult['granted']===true&&$createdResult['gymId']===$alpha,'Create did not confirm selected club assignment');
$createdRow=query($db,'SELECT * FROM accounts WHERE login_key=?',$createdKey)->fetch();
$createdType=$createdRow['account_type'];$createdLogin=$createdRow['login'];
aclCheck($createdType==='club_admin'&&accountView($createdRow)['accountType']==='club_admin','Dedicated club administrator missing correct type in global account list');
aclCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff WHERE account_login=? AND gym_id=? AND revoked_at IS NULL',$createdLogin,$alpha)->fetchColumn()===1,'Create did not atomically assign the selected club');
aclCall(fn()=>createClubAdminAccount($db,$platformUser,$createBody),409);
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$createdAdmin]),409);
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'revoke','gymId'=>$alpha,'accountLogin'=>$createdLogin]),409);
$_GET=[];
$available=aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
$byLogin=array_column($available['admins'],null,'login');
aclCheck(isset($byLogin[$createdLogin],$byLogin[$inactive])&&!isset($byLogin[$outsider]),'Dedicated registry must include inactive and unassigned identities, not athletes');
aclCheck($byLogin[$createdLogin]['clubs'][0]['id']===$alpha&&$byLogin[$inactive]['clubs']===[],'Club registry assignment mismatch');
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$managerUser,false,new stdClass),403);
aclCheck(!gymCanManage($db,['login'=>$createdLogin,'admin'=>0,'account_type'=>'club_admin','temporary'=>1],$alpha),'Temporary club admin received permissions before changing password');
query($db,'UPDATE accounts SET temporary=0 WHERE login=?',$createdLogin);
$createdUser=['login'=>$createdLogin,'admin'=>0,'account_type'=>'club_admin','temporary'=>0];
aclCheck(gymCanManage($db,$createdUser,$alpha)&&!gymCanManage($db,$createdUser,$beta),'Assigned club administrator cannot access own club or isolation failed');
$fixtureToken=bin2hex(random_bytes(32));
query($db,'INSERT INTO sessions(token,login,expires,generation) VALUES(?,?,?,0)',$fixtureToken,$createdLogin,time()+3600);
aclCall(fn()=>accountAdmin($db,(object)['action'=>'access','login'=>$createdAdmin,'active'=>false]),409);
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'access','accountId'=>$createdLogin,'active'=>false]));
aclCheck((int)query($db,'SELECT active FROM accounts WHERE login=?',$createdLogin)->fetchColumn()===0&&!query($db,'SELECT 1 FROM sessions WHERE token=?',$fixtureToken)->fetchColumn(),'Global deactivation did not revoke club admin sessions');
aclCheck(!gymCanManage($db,$createdUser,$alpha),'Deactivated identity retained club permissions');
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'access','accountId'=>$createdLogin,'active'=>true]));
aclCheck((int)query($db,'SELECT active FROM accounts WHERE login=?',$createdLogin)->fetchColumn()===1&&gymCanManage($db,$createdUser,$alpha),'Reactivation lost identity or club assignment');

gymClubStaffInsert($db,$alpha,$manager,$platform);
gymClubStaffInsert($db,$beta,$second,$platform);
aclCheck(gymCanManage($db,$managerUser,$alpha)&&!gymCanManage($db,$managerUser,$beta),'Club ACL does not isolate assigned gym');
$permissions=aclCall(fn()=>gymClubPermissionsEndpoint($db,$managerUser));aclCheck($permissions['canManage']===true,'Assigned club administrator permission probe was negative');
aclCheck(gymCanManage($db,$secondUser,$beta)&&!gymCanManage($db,$secondUser,$alpha),'Second club ACL does not isolate assigned gym');
aclPhoto($db,$managerUser,$equipA,200);aclPhoto($db,$managerUser,$equipB,404);
aclPhoto($db,$platformUser,$equipA,200);aclPhoto($db,$platformUser,$equipB,200);
$_GET=['gym'=>$alpha];
$staff=aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
aclCheck(count(array_filter($staff['admins'],fn($r)=>in_array($r['login'],[$manager,$createdLogin],true)))===2,'Platform staff listing mismatch');
$_GET=['gym'=>$alpha];
$access=aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,false,new stdClass,$key));
aclCheck($access['gym']['id']===$alpha,'Club admin cannot read own access registry');
$_GET=['gym'=>$beta];
aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,false,new stdClass,$key),404);
$_GET=[];
$issued=aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,true,(object)['action'=>'issue-batch','gymId'=>$alpha,'count'=>1],$key));
aclCheck($issued['issued']===1&&isset($issued['codes'][0]['code']),'Club admin could not issue own club access code');
$empty=aclCall(fn()=>gymEndpoint($db,$outsiderUser,'/api/gym',false,new stdClass));
aclCheck($empty===['gyms'=>[],'machines'=>[]],'Athlete without membership received catalogue');
aclPhoto($db,$outsiderUser,$equipA,404);
$memberId=bin2hex(random_bytes(16));
query($db,"INSERT INTO gym_memberships(id,gym_id,account_login,status,activated_at,source_code_id,created_at,updated_at) VALUES(?,?,?,'active',UTC_TIMESTAMP(6),?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$memberId,$alpha,$outsider,$issued['codes'][0]['id']);
$memberCatalogue=aclCall(fn()=>gymEndpoint($db,$outsiderUser,'/api/gym',false,new stdClass));
aclCheck(array_column($memberCatalogue['gyms'],'id')===[$alpha]&&array_column($memberCatalogue['machines'],'id')===[$equipA],'Active membership catalogue isolation failed');
aclPhoto($db,$outsiderUser,$equipA,200);aclPhoto($db,$outsiderUser,$equipB,404);
$temporaryAthlete=array_replace($outsiderUser,['temporary'=>1]);
aclPhoto($db,$temporaryAthlete,$equipA,404);
query($db,"UPDATE gym_memberships SET status='suspended' WHERE id=?",$memberId);
$empty=aclCall(fn()=>gymEndpoint($db,$outsiderUser,'/api/gym',false,new stdClass));
aclCheck($empty===['gyms'=>[],'machines'=>[]],'Suspended membership retained catalogue');
aclPhoto($db,$outsiderUser,$equipA,404);
query($db,'DELETE FROM gym_memberships WHERE id=?',$memberId);
$_GET=['gym'=>$alpha];
$registry=aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,false,new stdClass,$key));
aclCheck(count(array_filter($registry['codes'],fn($c)=>$c['id']===$issued['codes'][0]['id']&&$c['code']===$issued['codes'][0]['code']&&!array_key_exists('code_ciphertext',$c)))===1,'Own club registry did not reveal issued code safely');
$_GET=['gym'=>$beta];
aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,false,new stdClass,$key),404);
$_GET=[];
aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,true,(object)['action'=>'issue-batch','gymId'=>$beta,'count'=>1],$key),404);
$_GET=[];
$catalog=aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass));
aclCheck(count($catalog['gyms'])===1&&$catalog['gyms'][0]['id']===$alpha,'Club admin catalog leaked other gyms');
aclCheck(count($catalog['machines'])===1&&$catalog['machines'][0]['gymId']===$alpha,'Club admin catalog leaked other equipment');
$_GET=['id'=>$equipA];
aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass));
$_GET=['id'=>$equipB];
aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass),404);
$_GET=[];
$source=json_decode(query($db,'SELECT data FROM gym_equipment WHERE id=?',$equipA)->fetchColumn(),true,flags:JSON_THROW_ON_ERROR);
$photos=[];
$machineBody=(object)($source+['action'=>'machine','id'=>$created,'gymId'=>$alpha,'revision'=>0,'archived'=>false,'photos'=>$photos]);
aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$machineBody));
aclCheck(query($db,'SELECT gym_id FROM gym_equipment WHERE id=?',$created)->fetchColumn()===$alpha,'Club admin machine creation did not stay in own club');
$deniedBody=(object)($source+['action'=>'machine','id'=>'acl-beta-created','gymId'=>$beta,'revision'=>0,'archived'=>false,'photos'=>$photos]);
aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$deniedBody),404);
aclCheck(!query($db,'SELECT 1 FROM gym_equipment WHERE id=?','acl-beta-created')->fetchColumn(),'Unauthorized club equipment was created');
// #257: real scoped API, profile/characteristics/mode and photo round trip on the disposable fixture.
require_once __DIR__.'/../lift-diary-private/equipment-requirements-matcher.php';
equipmentCompatibilityInstall($db);
equipmentRequirementsInstall($db);
$editProfile='acl_profile_257';
query($db,"INSERT INTO equipment_profiles(id,manufacturer,model,profile_kind,status,current_revision,created_at,updated_at) VALUES(?,'Fixture','ACL 257','capability_class','active',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$editProfile);
query($db,"INSERT INTO equipment_profile_revisions(profile_id,revision,display_name,equipment_class,resistance_type,profile_data,status,created_by,created_at) VALUES(?,1,'ACL 257','dumbbell','free_weight',JSON_OBJECT('equipment_role','resistance'),'approved',NULL,UTC_TIMESTAMP(6))",$editProfile);
query($db,"INSERT INTO equipment_profile_modes(profile_id,profile_revision,mode_id,name,mode_data,status) VALUES(?,1,'free_weight','Free weight',JSON_OBJECT(),'approved'),(?,1,'draft_mode','Draft',JSON_OBJECT(),'draft')",$editProfile,$editProfile);
try{
 $_GET=['profiles'=>'1'];
 $editor=aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass))['profileEditor'];
 aclCheck($editor['available']===true,'Approved profiles are unavailable to club admin');
 $option=array_column($editor['profiles'],null,'id')[$editProfile]??null;
 aclCheck($option!==null&&array_keys($option['fields'])===['weight_kg']&&array_column($option['modes'],'id')===['free_weight'],'Invalid profile editor metadata');
 aclCall(fn()=>gymEndpoint($db,$outsiderUser,'/api/gym/admin',false,new stdClass),403);
 $_GET=[];
 $save=clone $machineBody;$save->revision=1;
 $save->equipmentProfile=(object)['id'=>$editProfile,'revision'=>1,'modes'=>['free_weight']];
 $save->characteristics=(object)['weight_kg'=>10];
 $seedPhotos=json_decode(query($db,'SELECT photos FROM gym_equipment WHERE id=?',$equipA)->fetchColumn(),true,flags:JSON_THROW_ON_ERROR);
 aclCheck(count($seedPhotos)>0,'Expected fixture photo');$save->photos=[$seedPhotos[0]];
 $save->verified=true;
 $save->exerciseIds=[];
 $wrongClub=clone $save;$wrongClub->gymId=$beta;
 aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$wrongClub),404);
 aclCall(fn()=>gymEndpoint($db,$secondUser,'/api/gym/admin',true,$save),404);
 aclCall(fn()=>gymEndpoint($db,$outsiderUser,'/api/gym/admin',true,$save),403);
 $invalid=clone $save;$invalid->equipmentProfile=(object)['id'=>$editProfile,'revision'=>1,'modes'=>['draft_mode']];
 aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$invalid),400);
 aclCheck((int)query($db,'SELECT revision FROM gym_equipment WHERE id=?',$created)->fetchColumn()===1,'Invalid mode did not roll back card update');
 $invalid=clone $save;$invalid->characteristics=(object)['has_back_support'=>true];
 aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$invalid),400);
 $saved=aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$save));
 aclCheck($saved['revision']===2,'Profile/characteristics save did not increment card revision');
 $_GET=['id'=>$created];$detail=aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass));
 aclCheck($detail['profileEditor']['current']['id']===$editProfile&&$detail['profileEditor']['current']['modes']===['free_weight']&&count($detail['photos'])===1,'Profile or photo round trip failed');
 aclCall(fn()=>gymEndpoint($db,$secondUser,'/api/gym/admin',false,new stdClass),404);
 $_GET=[];
 $stored=json_decode(query($db,'SELECT data FROM gym_equipment WHERE id=?',$created)->fetchColumn(),true,flags:JSON_THROW_ON_ERROR);
 aclCheck($stored['characteristics']['weight_kg']===10,'Physical mass not persisted');
 query($db,"UPDATE gym_equipment_mode_config SET reason='preserve fixture' WHERE equipment_id=? AND mode_id='free_weight'",$created);
 $save->revision=2;$save->photos=[];unset($save->characteristics);
 $save->equipmentProfile=(object)['id'=>$editProfile,'revision'=>1,'modes'=>[]];
 aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$save));
 $stored=json_decode(query($db,'SELECT data FROM gym_equipment WHERE id=?',$created)->fetchColumn(),true,flags:JSON_THROW_ON_ERROR);
 $mode=query($db,"SELECT enabled,reason FROM gym_equipment_mode_config WHERE equipment_id=? AND mode_id='free_weight'",$created)->fetch();
 aclCheck((int)$mode['enabled']===0&&$mode['reason']==='preserve fixture'&&$stored['characteristics']['weight_kg']===10,'Mode disable changed unedited metadata or physical mass');
 aclCheck((int)query($db,'SELECT JSON_LENGTH(photos) FROM gym_equipment WHERE id=?',$created)->fetchColumn()===0,'Last photo was not removed');
 $save->revision=3;unset($save->equipmentProfile);$save->characteristics=(object)['weight_kg'=>null];
 aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$save));
 $stored=json_decode(query($db,'SELECT data FROM gym_equipment WHERE id=?',$created)->fetchColumn(),true,flags:JSON_THROW_ON_ERROR);
 aclCheck(!array_key_exists('weight_kg',$stored['characteristics']??[]),'Unknown physical mass did not remove only edited key');
 echo "EQUIPMENT_EDITOR_SCOPED_PROFILE_MODE_FACT_AND_PHOTO_OK\n";
}finally{
 $_GET=[];
 query($db,'DELETE FROM gym_equipment_mode_config WHERE equipment_id=?',$created);
 query($db,'DELETE FROM gym_equipment_profile_links WHERE equipment_id=?',$created);
 query($db,'DELETE FROM equipment_profile_modes WHERE profile_id=?',$editProfile);
 query($db,'DELETE FROM equipment_profile_revisions WHERE profile_id=?',$editProfile);
 query($db,'DELETE FROM equipment_profiles WHERE id=?',$editProfile);
}
$gymEdit=(object)['action'=>'gym','id'=>$alpha,'revision'=>1,'archived'=>false,'name'=>'Changed','location'=>'Changed'];
aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',true,$gymEdit),403);
$alphaSnap=gymRegistryChange($db,(object)['equipmentId'=>$equipA,'action'=>'create','count'=>1,'zone'=>'ACL A','requestId'=>'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);
$betaSnap=gymRegistryChange($db,(object)['equipmentId'=>$equipB,'action'=>'create','count'=>1,'zone'=>'ACL B','requestId'=>'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']);
$alphaInstance=$alphaSnap['instances'][0]['id'];$betaInstance=$betaSnap['instances'][0]['id'];
$_GET=['equipment'=>$equipA];
$registry=aclCall(fn()=>gymRegistryEndpoint($db,$managerUser,false,new stdClass));
aclCheck($registry['gymName']==='ACL Club Alpha','Club admin cannot read own equipment registry');
$_GET=['equipment'=>$equipB];
aclCall(fn()=>gymRegistryEndpoint($db,$managerUser,false,new stdClass),404);
$_GET=[];
aclCall(fn()=>gymRegistryEndpoint($db,$managerUser,true,(object)['equipmentId'=>$equipB,'action'=>'create','count'=>1,'zone'=>'No','requestId'=>'cccccccc-cccc-4ccc-8ccc-cccccccccccc']),404);
$gp=$alphaSnap['permissions']['gym'];
$alphaSnap=gymRegistryChange($db,(object)['equipmentId'=>$equipA,'action'=>'gym-policy','allowed'=>true,'confirmed'=>true,'revision'=>$gp['revision'],'catalogRevision'=>$gp['catalogRevision']]);
$mp=$alphaSnap['permissions']['model'];
$alphaSnap=gymRegistryChange($db,(object)['equipmentId'=>$equipA,'action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>false,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$alphaSnap['permissions']['gym']['revision']]);
$gp=$betaSnap['permissions']['gym'];
$betaSnap=gymRegistryChange($db,(object)['equipmentId'=>$equipB,'action'=>'gym-policy','allowed'=>true,'confirmed'=>true,'revision'=>$gp['revision'],'catalogRevision'=>$gp['catalogRevision']]);
$mp=$betaSnap['permissions']['model'];
$betaSnap=gymRegistryChange($db,(object)['equipmentId'=>$equipB,'action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>false,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$betaSnap['permissions']['gym']['revision']]);
$_GET=['gym'=>$alpha];
$qr=aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,false,new stdClass));
aclCheck($qr['gymId']===$alpha,'Club admin cannot view own QR registry');
$_GET=['gym'=>$beta];
aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,false,new stdClass),404);
$_GET=['equipment'=>$equipA];
$qrList=aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,false,new stdClass));
aclCheck(count($qrList['passports'])===1,'Club admin cannot list own QR passports');
$_GET=['equipment'=>$equipB];
aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,false,new stdClass),404);
$_GET=[];
$batch=aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,true,(object)['action'=>'issue-batch','gymId'=>$alpha,'instanceIds'=>[$alphaInstance]]));
aclCheck($batch['issued']===1,'Club admin could not issue QR for own club');
aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,true,(object)['action'=>'issue-batch','gymId'=>$beta,'instanceIds'=>[$betaInstance]]),404);
 // Category QR endpoint follows the same real scoped club administrator ACL.
 query($db,"INSERT INTO gym_equipment_profile_links(equipment_id,profile_id,profile_revision,status,match_source,revision,reviewed_by,reviewed_at) VALUES(?,'qr-fixture-dumbbell',1,'confirmed','manual',1,NULL,UTC_TIMESTAMP(6))",$equipA);
 $target=(object)['action'=>'category-issue','gymId'=>$alpha,'category'=>'dumbbell'];
 $category=aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,true,$target));
 aclCheck(gymQrToken($category['token']),'Club administrator could not issue shared QR');
 $_GET=['gym'=>$alpha,'category'=>'dumbbell'];
 aclCheck(aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,false,new stdClass))['token']===$category['token'],'Own shared QR lookup failed');
 aclCall(fn()=>gymQrAdminEndpoint($db,$secondUser,false,new stdClass),404);
 $_GET=[];
 aclCall(fn()=>gymQrAdminEndpoint($db,$secondUser,true,$target),404);
 $revoke=(object)['action'=>'category-revoke','gymId'=>$alpha,'category'=>'dumbbell','expectedToken'=>$category['token']];
 aclCall(fn()=>gymQrAdminEndpoint($db,$secondUser,true,$revoke),404);
 aclCall(fn()=>gymQrAdminEndpoint($db,$managerUser,true,$revoke));
 aclCheck(gymQrPublicCard($db,$category['token'])===null,'Category QR was not revoked');
 // Remove only synthetic test rows, restoring the preceding fixture for analytics.
 query($db,'DELETE FROM gym_qr_passports WHERE gym_id=? AND category=?',$alpha,'dumbbell');
 query($db,"DELETE FROM gym_equipment_profile_links WHERE equipment_id=? AND profile_id='qr-fixture-dumbbell'",$equipA);

$_GET=['gym'=>$alpha,'days'=>'30'];
$report=aclCall(fn()=>gymQrAnalyticsEndpoint($db,'/api/gym/qr/analytics/admin',false,new stdClass,$managerUser,true));
aclCheck($report['gymName']==='ACL Club Alpha','Club admin cannot read own analytics');
$_GET=['gym'=>$beta,'days'=>'30'];
aclCall(fn()=>gymQrAnalyticsEndpoint($db,'/api/gym/qr/analytics/admin',false,new stdClass,$managerUser,true),404);
$_GET=[];
aclCheck(!gymCanManageAny($db,$outsiderUser),'Unassigned account can manage a club');
aclCheck(!gymCanManage($db,['login'=>$manager,'admin'=>0,'account_type'=>'athlete','temporary'=>0],$alpha),'Athlete identity with stale staff assignment retained club access');
$temporary=['login'=>$manager,'admin'=>0,'temporary'=>1];
aclCheck(!gymCanManage($db,$temporary,$alpha),'Temporary account retained club permissions');
$_GET=['athlete'=>$manager];
aclCheck(!gymCanManage($db,$managerUser,$alpha),'Athlete context retained club permissions');
aclCall(fn()=>gymRegistryEndpoint($db,$managerUser,false,new stdClass),403);
unset($_GET['athlete']);
 // Deactivation retains the assignment and closes permissions; reactivation restores it.
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'access','accountId'=>$manager,'active'=>false]));
aclCheck(!gymCanManage($db,$managerUser,$alpha),'Deactivated club administrator retained permissions');
aclCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff WHERE account_login=? AND gym_id=? AND revoked_at IS NULL',$manager,$alpha)->fetchColumn()===1,'Deactivation removed assignment');
$permissions=aclCall(fn()=>gymClubPermissionsEndpoint($db,$managerUser));aclCheck($permissions['canManage']===false,'Deactivation permission probe remained positive');
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'access','accountId'=>$manager,'active'=>true]));
aclCheck(gymCanManage($db,$managerUser,$alpha),'Reactivation did not restore permissions');
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'reset','accountId'=>$createdLogin,'password'=>'fixture-password-reset']));
aclCheck(password_verify(passwordInput('fixture-password-reset'),query($db,'SELECT hash FROM accounts WHERE login=?',$createdLogin)->fetchColumn()),'Password reset did not change credential');
aclCheck(!gymCanManage($db,$createdUser,$alpha),'Reset identity retained permissions before password change');
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'access','accountId'=>$outsider,'active'=>false]),404);
$_GET=['view'=>'history','q'=>$createdAdmin];
$history=aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
aclCheck(array_column($history['events'],'action')===['reset_password','enable','disable','create'],'Unexpected audit history sequence');
foreach($history['events'] as $event)aclCheck($event['actor']===$platform&&$event['target']===$createdAdmin&&$event['clubs'][0]['id']===$alpha&&$event['result']==='success','Audit snapshot mismatch');
aclCheck(!str_contains(json_encode($history),'fixture-password'),'Audit leaked password');
$_GET=[];
$all=aclCall(fn()=>gymEndpoint($db,$platformUser,'/api/gym/admin',false,new stdClass));
aclCheck(count($all['gyms'])>=3,'Platform admin lost global catalog access');
$_GET=[];
query($db,'DELETE FROM gym_qr_daily WHERE instance_id IN (?,?)',$alphaInstance,$betaInstance);
query($db,'DELETE FROM gym_qr_passports WHERE instance_id IN (?,?)',$alphaInstance,$betaInstance);
query($db,'DELETE FROM gym_equipment_instances WHERE id IN (?,?)',$alphaInstance,$betaInstance);
foreach([$equipA,$equipB,$created] as $id)query($db,'DELETE FROM gym_qr_model_policy WHERE equipment_id=?',$id);
foreach([$alpha,$beta] as $gym){
 query($db,'DELETE FROM gym_qr_gym_policy WHERE gym_id=?',$gym);
 query($db,'DELETE FROM gym_club_staff WHERE gym_id=?',$gym);
 query($db,'DELETE FROM gym_access_challenges WHERE access_code_id IN (SELECT id FROM gym_access_codes WHERE gym_id=?)',$gym);
 query($db,'DELETE FROM gym_memberships WHERE gym_id=?',$gym);
 query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
}
foreach([$equipA,$equipB,$created] as $id)query($db,'DELETE FROM gym_equipment_instances WHERE equipment_id=?',$id);
foreach([$equipA,$equipB,$created] as $id)query($db,'DELETE FROM gym_equipment WHERE id=?',$id);
foreach([$alpha,$beta] as $gym)query($db,'DELETE FROM gym_locations WHERE id=?',$gym);
query($db,'DELETE FROM gym_club_staff WHERE account_login=?',$createdLogin);
query($db,'DELETE FROM accounts WHERE login=?',$createdLogin);
aclCheck((int)query($db,'SELECT COUNT(*) FROM club_admin_audit WHERE target_login=?',$createdLogin)->fetchColumn()===4,'Audit did not survive test identity removal');
query($db,'DELETE FROM club_admin_audit WHERE actor_login=?',$platform);
foreach($logins as $login)query($db,'DELETE FROM accounts WHERE login=?',$login);

$legacyAdmin='acl-cleanup-admin-athlete';$dedicatedAdmin='acl-cleanup-dedicated-admin';$ordinaryAthlete='acl-cleanup-ordinary-athlete';$cleanupGym='acl-cleanup-gym';
$cleanupSuper='acl-cleanup-super-admin';
query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,1,?,1,0,0)',
 $cleanupSuper,$cleanupSuper,$cleanupSuper,password_hash('fixture-password',PASSWORD_DEFAULT),'super_admin');
query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,0,?,1,0,0)',
 $legacyAdmin,$legacyAdmin,$legacyAdmin,password_hash('fixture-password',PASSWORD_DEFAULT),'club_admin');
query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,0,?,1,0,0)',
 $dedicatedAdmin,$dedicatedAdmin,$dedicatedAdmin,password_hash('fixture-password',PASSWORD_DEFAULT),'club_admin');
query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,0,?,1,0,0)',
 $ordinaryAthlete,$ordinaryAthlete,$ordinaryAthlete,password_hash('fixture-password',PASSWORD_DEFAULT),'athlete');
query($db,'INSERT INTO records(owner,kind,id,data) VALUES(?,?,?,?)',$legacyAdmin,'workout','acl-cleanup-workout','{}');
query($db,'INSERT INTO records(owner,kind,id,data) VALUES(?,?,?,?)',$ordinaryAthlete,'workout','acl-cleanup-athlete-workout','{}');
query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?)',$cleanupGym,'Cleanup fixture','Fixture');
// Earlier integration scenarios share this fixture database. Count their assignments too.
$existingAssignments=(int)query($db,'SELECT COUNT(*) FROM gym_club_staff')->fetchColumn();
foreach([$legacyAdmin,$dedicatedAdmin,$ordinaryAthlete] as $login)
 query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at) VALUES(?,?,?,?,?,NOW(6))',
  bin2hex(random_bytes(16)),$cleanupGym,$login,'club_admin',$cleanupSuper);
// Exercise revoked history explicitly in addition to the three active assignments.
query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at,revoked_by,revoked_at) VALUES(?,?,?,?,?,NOW(6),?,NOW(6))',
 bin2hex(random_bytes(16)),$cleanupGym,$legacyAdmin,'club_admin',$cleanupSuper,$cleanupSuper);
$expectedAssignments=$existingAssignments+4;
aclCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff WHERE gym_id=?',$cleanupGym)->fetchColumn()===4,
 'Cleanup fixture did not create its three active and one revoked assignment');
$before=cleanupPreview($db);
aclCheck($before['club_admin_accounts']===2&&$before['convert_to_athlete']===1&&$before['delete_dedicated_admins']===1,
 'Cleanup preview did not correctly classify former athlete and dedicated admin accounts');
aclCheck($before['club_staff_assignments']===$expectedAssignments,'Cleanup preview missed assignment history');
aclCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff')->fetchColumn()===$expectedAssignments,
 'Cleanup preview modified assignment history');
$applied=cleanupApply($db);
aclCheck($applied['club_staff_assignments']===$expectedAssignments,'Cleanup apply preview counts changed');
aclCheck(query($db,'SELECT account_type FROM accounts WHERE login=?',$legacyAdmin)->fetchColumn()==='athlete',
 'Former athlete admin was not converted to athlete');
aclCheck((int)query($db,'SELECT COUNT(*) FROM records WHERE owner=?',$legacyAdmin)->fetchColumn()===1,
 'Former athlete workout history was deleted');
aclCheck(query($db,'SELECT account_type FROM accounts WHERE login=?',$ordinaryAthlete)->fetchColumn()==='athlete'
 && (int)query($db,'SELECT COUNT(*) FROM records WHERE owner=?',$ordinaryAthlete)->fetchColumn()===1,
 'Ordinary athlete account or history was changed');
aclCheck((int)query($db,'SELECT COUNT(*) FROM accounts WHERE login=?',$dedicatedAdmin)->fetchColumn()===0,
 'Dedicated admin account was not deleted');
aclCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff')->fetchColumn()===0,
 'Club assignment history was not fully removed');
aclCheck(query($db,'SELECT account_type FROM accounts WHERE login=?',$cleanupSuper)->fetchColumn()==='super_admin'
  && (int)query($db,'SELECT admin FROM accounts WHERE login=?',$cleanupSuper)->fetchColumn()===1,
 'Super administrator account was modified');
$repeat=cleanupPreview($db);
aclCheck($repeat['club_admin_accounts']===0&&$repeat['club_staff_assignments']===0,
 'Cleanup was not idempotent on a second preview');
query($db,'DELETE FROM records WHERE owner IN (?,?)',$legacyAdmin,$ordinaryAthlete);
query($db,'DELETE FROM accounts WHERE login IN (?,?,?)',$legacyAdmin,$ordinaryAthlete,$cleanupSuper);
query($db,'DELETE FROM gym_locations WHERE id=?',$cleanupGym);

echo "CLUB_ACL_PLATFORM_ASSIGNMENT_SCOPED_CATALOG_INSTANCES_QR_ANALYTICS_AND_REVOCATION_OK\n";
