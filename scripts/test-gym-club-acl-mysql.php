<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym-club-access.php';
require __DIR__.'/../lift-diary-private/gym-instances.php';
require __DIR__.'/../lift-diary-private/gym-qr.php';
require __DIR__.'/../lift-diary-private/gym-qr-analytics.php';
function aclCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function aclCall(callable $work,int $status=200):array{
 http_response_code(200);ob_start();
 try{$work();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 aclCheck(http_response_code()===$status,'Unexpected API status '.http_response_code().' (expected '.$status.')');
 return json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
}
function aclPhoto(callable $work,int $status=200):string{
 http_response_code(200);ob_start();
 try{$work();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 aclCheck(http_response_code()===$status,'Unexpected photo status '.http_response_code().' (expected '.$status.')');
 return $raw;
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
if(gymClubAccessState($db)==='pending')gymClubAccessInstall($db);
if(gymRegistryState($db)==='pending')gymRegistryInstall($db);
if(gymQrState($db)==='pending')gymQrInstall($db);
if(gymQrAnalyticsState($db)==='pending')gymQrAnalyticsInstall($db);
aclCheck(gymClubAccessState($db)==='ready'&&gymRegistryState($db)==='ready'&&gymQrState($db)==='ready'&&gymQrAnalyticsState($db)==='ready','Required club, registry or QR schema is not ready');
$key=gymAccessCodeKey(['gym_access_code_key'=>'fixture-code-secret-not-production']);
$alpha='acl-club-alpha';$beta='acl-club-beta';
$platform='acl-platform-admin';$manager='acl-club-manager';$second='acl-second-manager';$athlete='acl-athlete-user';$outsider='acl-outsider';$inactive='acl-inactive';
$equipA='acl-alpha-machine';$equipB='acl-beta-machine';$created='acl-alpha-created';
$logins=[$platform,$athlete,$outsider,$inactive];
$managerDisplay='acl-club-manager';$secondDisplay='acl-second-manager';
foreach([$managerDisplay,$secondDisplay] as $display){
 $old=query($db,'SELECT login FROM accounts WHERE login_key=?',loginName($display))->fetchColumn();
 if($old){query($db,'DELETE FROM gym_club_staff WHERE account_login=?',$old);query($db,'DELETE FROM accounts WHERE login=?',$old);}
}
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
foreach([[$platform,1,1],[$athlete,0,1],[$outsider,0,1],[$inactive,0,0]] as [$login,$admin,$active]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,active,temporary,generation) VALUES(?,?,?,?,?,?,0,0)',
  $login,$login,$login,password_hash('fixture-password',PASSWORD_DEFAULT),$admin,$active);
}
foreach([[$alpha,'ACL Club Alpha'],[$beta,'ACL Club Beta']] as [$gym,$name])
 query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?)',$gym,$name,'Fixture address');
$createdManager=aclCall(fn()=>gymClubStaffAdminEndpoint($db,['login'=>$platform,'admin'=>1,'temporary'=>0],true,(object)['action'=>'create','gymId'=>$alpha,'accountLogin'=>$managerDisplay,'password'=>'Temporary-password-1']));
$createdSecond=aclCall(fn()=>gymClubStaffAdminEndpoint($db,['login'=>$platform,'admin'=>1,'temporary'=>0],true,(object)['action'=>'create','gymId'=>$beta,'accountLogin'=>$secondDisplay,'password'=>'Temporary-password-2']));
$managerLogin=query($db,'SELECT login FROM accounts WHERE login_key=?',loginName($managerDisplay))->fetchColumn();
$secondLogin=query($db,'SELECT login FROM accounts WHERE login_key=?',loginName($secondDisplay))->fetchColumn();
aclCheck(($createdManager['created']??false)&&($createdSecond['created']??false)&&is_string($managerLogin)&&is_string($secondLogin),'SUPER_ADMIN could not create dedicated club-admin accounts');
foreach([[$equipA,$alpha],[$equipB,$beta]] as [$equipment,$gym])
 query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos) SELECT ?,?,data,photos FROM gym_equipment WHERE id=?',$equipment,$gym,'boomerang-001');
$fixtureJpeg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==';
foreach([$equipA,$equipB] as $equipment)query($db,'UPDATE gym_equipment SET photos=? WHERE id=?',encodeJson([$fixtureJpeg]),$equipment);
$platformUser=['login'=>$platform,'admin'=>1,'temporary'=>0];
$adminState=aclCall(fn()=>platformAdminState($db,$platformUser));
aclCheck(!array_key_exists('diary',$adminState)&&!array_key_exists('offlineOwner',$adminState)&&!array_key_exists('coachInfo',$adminState),'SUPER_ADMIN state exposed athlete diary context');
aclCheck(isset($adminState['exercises'])&&isset($adminState['sharedTemplates'])&&isset($adminState['achievementSettings']),'SUPER_ADMIN state omitted platform administration data');
aclCheck(accountView($platformUser,$db)['role']==='super_admin','Platform account role was not identified as SUPER_ADMIN');
foreach(['/api/record','/api/body','/api/body/measurement','/api/personal-backup','/api/gym/access/activate','/api/gym/access/mine','/api/gym/qr/activation','/api/coach/summary','/api/coach/consent','/api/generator/settings','/api/navigation/config'] as $athletePath)
 aclCheck(!superAdminAllowedRequest($athletePath,true,new stdClass),'SUPER_ADMIN unexpectedly retained athlete endpoint '.$athletePath);
aclCheck(!superAdminAllowedRequest('/api/gym/admin',false,new stdClass,true),'SUPER_ADMIN could enter athlete/coach context');
aclCheck(superAdminAllowedRequest('/api/gym/admin',false,new stdClass),'SUPER_ADMIN lost global gym administration');
aclCheck(superAdminAllowedRequest('/api/gym/staff/admin',false,new stdClass),'SUPER_ADMIN lost club staff administration');
aclCheck(superAdminAllowedRequest('/api/accounts',false,new stdClass),'SUPER_ADMIN lost global account administration');
aclCheck(superAdminAllowedRequest('/api/exercise',true,(object)['scope'=>'common']),'SUPER_ADMIN lost common catalog administration');
aclCheck(!superAdminAllowedRequest('/api/exercise',true,(object)['scope'=>'personal']),'SUPER_ADMIN retained personal exercise editing');
aclCheck(!superAdminAllowedRequest('/api/exercise/media',true,(object)['scope'=>'personal']),'SUPER_ADMIN retained personal exercise media access');
$managerUser=['login'=>$managerLogin,'admin'=>0,'temporary'=>0];
$secondUser=['login'=>$secondLogin,'admin'=>0,'temporary'=>0];
// Model the first-login password change before testing a later reassignment.
query($db,'UPDATE accounts SET temporary=0 WHERE login IN (?,?)',$managerLogin,$secondLogin);
aclCheck(gymIsClubAdminAccount($db,$managerLogin)&&gymIsClubAdminAccount($db,$secondLogin)&&!gymIsClubAdminAccount($db,$athlete),'CLUB_ADMIN and ATHLETE identities were not separated');
$outsiderUser=['login'=>$outsider,'admin'=>0,'temporary'=>0];
aclCheck(gymCanManage($db,$platformUser,$alpha)&&gymCanManage($db,$platformUser,$beta),'Platform admin lost global access');
aclCheck(gymCanManage($db,$managerUser,$alpha)&&gymCanManageAny($db,$managerUser),'New club-admin account did not receive its assigned club access');
$permissions=aclCall(fn()=>gymClubPermissionsEndpoint($db,$managerUser));aclCheck($permissions['canManage']===true,'Assigned club administrator permission probe was negative');
$_GET=[];
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$managerUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$manager]),403);
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$athlete]),409);
aclCheck(gymCanManage($db,$managerUser,$alpha)&&gymCanManage($db,$secondUser,$beta),'Newly created club administrators were not assigned');
aclCheck(gymCanManage($db,$managerUser,$alpha)&&!gymCanManage($db,$managerUser,$beta),'Club ACL does not isolate assigned gym');
$permissions=aclCall(fn()=>gymClubPermissionsEndpoint($db,$managerUser));aclCheck($permissions['canManage']===true,'Assigned club administrator permission probe was negative');
aclCheck(gymCanManage($db,$secondUser,$beta)&&!gymCanManage($db,$secondUser,$alpha),'Second club ACL does not isolate assigned gym');
$_GET=['gym'=>$alpha];
$staff=aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
aclCheck(count($staff['staff'])===1&&$staff['staff'][0]['displayLogin']===$managerDisplay&&!array_key_exists('login',$staff['staff'][0]),'Platform staff listing mismatch or leaked internal account key');
$_GET=['gym'=>$alpha];
$access=aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,false,new stdClass,$key));
aclCheck($access['gym']['id']===$alpha,'Club admin cannot read own access registry');
$_GET=['gym'=>$beta];
aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,false,new stdClass,$key),404);
$_GET=[];
$issued=aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,true,(object)['action'=>'issue-batch','gymId'=>$alpha,'count'=>1],$key));
aclCheck($issued['issued']===1&&isset($issued['codes'][0]['code']),'Club admin could not issue own club access code');
aclCall(fn()=>gymClubAccessAdminEndpoint($db,$managerUser,true,(object)['action'=>'issue-batch','gymId'=>$beta,'count'=>1],$key),404);
$_GET=[];
$catalog=aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass));
aclCheck(count($catalog['gyms'])===1&&$catalog['gyms'][0]['id']===$alpha,'Club admin catalog leaked other gyms');
aclCheck(count($catalog['machines'])===1&&$catalog['machines'][0]['gymId']===$alpha&&$catalog['machines'][0]['photoCount']===1,'Club admin catalog leaked other equipment or omitted photos');
$_GET=['id'=>$equipA,'position'=>'0'];
$ownPhoto=aclPhoto(fn()=>gymReadPhoto($db,$managerUser));
aclCheck(strlen($ownPhoto)>0,'Club admin could not read own equipment photo');
$_GET=['id'=>$equipB,'position'=>'0'];
aclPhoto(fn()=>gymReadPhoto($db,$managerUser),404);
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
$_GET=['gym'=>$alpha,'days'=>'30'];
$report=aclCall(fn()=>gymQrAnalyticsEndpoint($db,'/api/gym/qr/analytics/admin',false,new stdClass,$managerUser,true));
aclCheck($report['gymName']==='ACL Club Alpha','Club admin cannot read own analytics');
$_GET=['gym'=>$beta,'days'=>'30'];
aclCall(fn()=>gymQrAnalyticsEndpoint($db,'/api/gym/qr/analytics/admin',false,new stdClass,$managerUser,true),404);
$_GET=[];
aclCheck(!gymCanManageAny($db,$outsiderUser),'Unassigned account can manage a club');
$temporary=['login'=>$managerLogin,'admin'=>0,'temporary'=>1];
aclCheck(!gymCanManage($db,$temporary,$alpha),'Temporary account retained club permissions');
$_GET=['athlete'=>$managerLogin];
aclCheck(!gymCanManage($db,$managerUser,$alpha),'Athlete context retained club permissions');
aclCall(fn()=>gymRegistryEndpoint($db,$managerUser,false,new stdClass),403);
unset($_GET['athlete']);
$managerStaffId=query($db,'SELECT id FROM gym_club_staff WHERE gym_id=? AND account_login=? AND revoked_at IS NULL',$alpha,$managerLogin)->fetchColumn();
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'revoke','gymId'=>$alpha,'staffId'=>$managerStaffId]));
aclCheck(!gymCanManage($db,$managerUser,$alpha),'Revoked club administrator retained permissions');
$permissions=aclCall(fn()=>gymClubPermissionsEndpoint($db,$managerUser));aclCheck($permissions['canManage']===false,'Revoked club administrator permission probe remained positive');
$_GET=[];
aclCall(fn()=>gymEndpoint($db,$managerUser,'/api/gym/admin',false,new stdClass),403);
$_GET=['gym'=>$alpha];
$history=aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
aclCheck(count($history['staff'])===1&&$history['staff'][0]['revokedAt']!==null,'Club staff revocation history was not retained');
aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'grant','gymId'=>$alpha,'accountLogin'=>$managerDisplay]));
aclCheck(gymCanManage($db,$managerUser,$alpha),'Regranted club administrator did not regain access');
$_GET=['gym'=>$alpha];
$history=aclCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
aclCheck(count($history['staff'])===2&&count(array_filter($history['staff'],fn($r)=>$r['revokedAt']!==null))===1,'Reassignment history was not retained');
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
foreach([$equipA,$equipB,$created] as $id)query($db,'DELETE FROM gym_equipment WHERE id=?',$id);
foreach([$alpha,$beta] as $gym)query($db,'DELETE FROM gym_locations WHERE id=?',$gym);
foreach($logins as $login)query($db,'DELETE FROM accounts WHERE login=?',$login);
echo "CLUB_ACL_PLATFORM_ASSIGNMENT_SCOPED_CATALOG_INSTANCES_QR_ANALYTICS_AND_REVOCATION_OK\n";
