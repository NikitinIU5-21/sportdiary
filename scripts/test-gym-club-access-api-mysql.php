<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym-club-access.php';
function clubApiCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function clubApiExpectError(callable $work,int $status,string $message):void{
 try{$work();}catch(DomainException $e){clubApiCheck($e->getCode()===$status,$message.' (status '.$e->getCode().')');return;}
 throw new RuntimeException($message.' (no error)');
}
function clubApiCall(callable $work,int $status=200):array{
 http_response_code(200);ob_start();
 try{$work();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 clubApiCheck(http_response_code()===$status,'Unexpected endpoint status '.http_response_code());
 return json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
if(gymClubAccessState($db)==='pending')gymClubAccessInstall($db);
clubApiCheck(gymClubAccessState($db)==='ready','Club access schema not ready');
$gym='club-access-api-fixture';
query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)',$gym,'Club access API fixture','');
$platform='club-api-platform';$member='club-api-member';$other='club-api-other';
foreach([[$platform,1],[$member,0],[$other,0]] as [$login,$isAdmin]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,active,temporary,generation) VALUES(?,?,?,?,?,1,0,0) ON DUPLICATE KEY UPDATE login=login',
  $login,$login,$login,password_hash('fixture-password',PASSWORD_DEFAULT),$isAdmin);
}
query($db,'DELETE FROM gym_club_staff WHERE gym_id=?',$gym);
query($db,'DELETE FROM sessions WHERE login IN (SELECT login FROM accounts WHERE login_key=?)','club-admin-fixture-new');
query($db,'DELETE FROM accounts WHERE login_key=?','club-admin-fixture-new');
query($db,'DELETE c FROM gym_access_challenges c JOIN gym_access_codes a ON a.id=c.access_code_id WHERE a.gym_id=?',$gym);
query($db,'DELETE FROM gym_memberships WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
$platformUser=['login'=>$platform,'admin'=>1,'temporary'=>0];
$memberUser=['login'=>$member,'admin'=>0,'temporary'=>0];
$otherUser=['login'=>$other,'admin'=>0,'temporary'=>0];
$key=gymAccessCodeKey(['gym_access_code_key'=>'fixture-code-secret-not-production']);
$issued=gymAccessIssueBatch($db,$gym,$platform,5,$key);
clubApiCheck($issued['issued']===5&&count($issued['codes'])===5,'Batch issue count mismatch');
$codes=$issued['codes'];$first=$codes[0];$second=$codes[1];$third=$codes[2];$fourth=$codes[3];$fifth=$codes[4];
$normalized=gymAccessNormalizeCode($first['code']);
clubApiCheck(is_string($normalized)&&preg_match('/^[АВГДЕЖИЙКЛМНПРСТУФХЦШЩЭЮЯ0-9]{6}$/uD',$normalized)===1&&preg_match('/[0-9]/',$normalized)&&preg_match('/[А-Я]/u',$normalized),'Generated code format mismatch');
clubApiCheck(gymAccessNormalizeCode('к7м2р9')==='К7М2Р9'&&gymAccessNormalizeCode('К7М2Р')===null&&gymAccessNormalizeCode('К7М2Р99')===null&&gymAccessNormalizeCode('123456')===null&&gymAccessNormalizeCode('КМРТВА')===null&&gymAccessNormalizeCode('K7M2P9')===null,'Mixed Cyrillic normalization failed');
clubApiCheck(count(array_unique(array_column($codes,'code')))===5,'Duplicate codes in batch');
clubApiCheck(gymAccessNormalizeCode('BM-OOOO-LLLL-IIII-UUUU')===null,'Ambiguous characters were accepted');
$stored=query($db,'SELECT code_hash,code_hint,code_ciphertext,issued_at,expires_at FROM gym_access_codes WHERE id=?',$first['id'])->fetch();
clubApiCheck(hash_equals($stored['code_hash'],gymAccessCodeHash($normalized,$key))&&!hash_equals($stored['code_hash'],hash('sha256',$normalized,true)),'Only the keyed code hash must be stored');
clubApiCheck($stored['code_hint']===$first['hint']&&preg_match('/^[0-9]$/D',$first['hint'])===1,'Code hint mismatch');
clubApiCheck(is_string($stored['code_ciphertext'])&&$stored['code_ciphertext']!==$normalized&&gymAccessDecryptCode($stored['code_ciphertext'],$key)===$normalized,'Invitation code was not encrypted for later administrator display');
$issuedAt=new DateTimeImmutable($stored['issued_at'],new DateTimeZone('UTC'));
$expiresAt=new DateTimeImmutable($stored['expires_at'],new DateTimeZone('UTC'));
clubApiCheck($expiresAt->getTimestamp()-$issuedAt->getTimestamp()===30*86400,'Access code lifetime is not exactly 30 days');
$ip='198.51.100.'.random_int(1,254);
$prepared=gymAccessPrepare($db,$first['code'],'198.51.100.'.random_int(1,254),$key);
clubApiCheck($prepared['gym']['id']===$gym&&strlen($prepared['challengeToken'])===64,'Challenge preparation failed');
clubApiCheck(query($db,'SELECT redeemed_at FROM gym_access_codes WHERE id=?',$first['id'])->fetchColumn()===null,'Prepare must not consume the code');
$activated=gymAccessActivate($db,$memberUser,$prepared['challengeToken']);
clubApiCheck($activated['ok']===true&&$activated['alreadyMember']===false,'First activation failed');
$membership=query($db,'SELECT status,source_code_id FROM gym_memberships WHERE gym_id=? AND account_login=?',$gym,$member)->fetch();
clubApiCheck($membership&&$membership['status']==='active'&&$membership['source_code_id']===$first['id'],'Membership was not created from the selected code');
query($db,'UPDATE gym_access_codes SET expires_at=? WHERE id=?','2000-01-01 00:00:00.000000',$first['id']);
clubApiCheck(query($db,'SELECT status FROM gym_memberships WHERE gym_id=? AND account_login=?',$gym,$member)->fetchColumn()==='active','An activated membership must remain active after its code activation deadline');
$codeRow=query($db,'SELECT redeemed_by,redeemed_at FROM gym_access_codes WHERE id=?',$first['id'])->fetch();
clubApiCheck($codeRow['redeemed_by']===$member&&$codeRow['redeemed_at']!==null,'Code was not atomically redeemed');
$retry=gymAccessActivate($db,$memberUser,$prepared['challengeToken']);
clubApiCheck($retry['ok']===true&&$retry['alreadyMember']===false,'Same-account activation retry was not idempotent');
clubApiExpectError(fn()=>gymAccessActivate($db,$otherUser,$prepared['challengeToken']),409,'A second account reused a consumed challenge');
clubApiExpectError(fn()=>gymAccessPrepare($db,$first['code'],'198.51.100.'.random_int(1,254),$key),404,'A redeemed code was accepted again');
$secondChallenge=gymAccessPrepare($db,$second['code'],'198.51.100.'.random_int(1,254),$key);
gymAccessRevokeCode($db,$gym,$second['id'],$platform);
clubApiExpectError(fn()=>gymAccessActivate($db,$otherUser,$secondChallenge['challengeToken']),409,'A revoked code was activated');
query($db,'UPDATE gym_access_codes SET expires_at=? WHERE id=?','2000-01-01 00:00:00.000000',$third['id']);
clubApiExpectError(fn()=>gymAccessPrepare($db,$third['code'],'198.51.100.'.random_int(1,254),$key),404,'An expired code was prepared');
$alreadyChallenge=gymAccessPrepare($db,$fourth['code'],'198.51.100.'.random_int(1,254),$key);
$already=gymAccessActivate($db,$memberUser,$alreadyChallenge['challengeToken']);
clubApiCheck($already['ok']===true&&$already['alreadyMember']===true,'Existing membership was not handled safely');
clubApiCheck(query($db,'SELECT redeemed_at FROM gym_access_codes WHERE id=?',$fourth['id'])->fetchColumn()===null,'Already-member path consumed an unnecessary code');
$expiredChallenge=gymAccessPrepare($db,$fifth['code'],'198.51.100.'.random_int(1,254),$key);
$expiredHash=hash('sha256',hex2bin($expiredChallenge['challengeToken']),true);
query($db,'UPDATE gym_access_challenges SET expires_at=? WHERE challenge_hash=?','2000-01-01 00:00:00.000000',$expiredHash);
clubApiExpectError(fn()=>gymAccessActivate($db,$otherUser,$expiredChallenge['challengeToken']),409,'An expired challenge was activated');
$state=gymAccessAdminState($db,$gym,$key);
clubApiCheck(count($state['codes'])===5&&count($state['memberships'])===1,'Admin state summary mismatch');
clubApiCheck(count(array_filter($state['codes'],fn($c)=>isset($c['code'])))===5,'Admin listing must show the full six-character codes');
clubApiCheck(!array_key_exists('code_ciphertext',$state['codes'][0]),'Encrypted code material leaked into the admin listing');
$membershipId=query($db,'SELECT id FROM gym_memberships WHERE gym_id=? AND account_login=?',$gym,$member)->fetchColumn();
$memberCode=null;foreach($state['memberships'] as $row)if($row['membershipId']===$membershipId)$memberCode=$row['accessCode'];
clubApiCheck($memberCode===$first['code'],'Membership admin listing did not show the code used by the participant');
clubApiCheck(!array_key_exists('account_login',$state['memberships'][0]),'Internal account key leaked into club membership listing');
$_GET=['gym'=>$gym];
clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,['login'=>$platform,'admin'=>0,'temporary'=>0],false,new stdClass,$key),404);
clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,['login'=>$platform,'admin'=>1,'temporary'=>1],false,new stdClass,$key),403);
$adminState=clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,$platformUser,false,new stdClass,$key));
clubApiCheck($adminState['gym']['id']===$gym,'Admin endpoint did not return selected club');
clubApiCheck(count(array_filter($adminState['memberships'],fn($m)=>($m['accessCode']??null)===$first['code']))===1,'Admin endpoint omitted the member invitation code');
$_GET=[];
$clubAdminCreate=clubApiCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'create','gymId'=>$gym,'login'=>'club-admin-fixture-new']));
$clubAdminAccount=query($db,'SELECT login,display_login,admin,active,temporary FROM accounts WHERE login_key=?','club-admin-fixture-new')->fetch();
clubApiCheck($clubAdminAccount&&$clubAdminAccount['admin']==0&&(int)$clubAdminAccount['active']===1&&(int)$clubAdminAccount['temporary']===1,'Club administrator account was not created as a separate temporary account');
clubApiCheck($clubAdminCreate['displayLogin']==='club-admin-fixture-new'&&strlen($clubAdminCreate['temporaryPassword'])>=12,'Initial club administrator credentials were not returned');
clubApiCheck(gymAccountRole($db,$clubAdminAccount)==='club_admin','New club account was not classified as CLUB_ADMIN');
$_GET=['gym'=>$gym];
$staffState=clubApiCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,false,new stdClass));
clubApiCheck(count($staffState['staff'])===1&&$staffState['staff'][0]['displayLogin']==='club-admin-fixture-new','Club administrator assignment was not listed');
$_GET=[];
clubApiCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'account-status','gymId'=>$gym,'accountLogin'=>$clubAdminAccount['login'],'active'=>false]));
clubApiCheck((int)query($db,'SELECT active FROM accounts WHERE login=?',$clubAdminAccount['login'])->fetchColumn()===0,'Club administrator account was not blocked');
clubApiCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'account-status','gymId'=>$gym,'accountLogin'=>$clubAdminAccount['login'],'active'=>true]));
$reset=clubApiCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'reset-password','gymId'=>$gym,'accountLogin'=>$clubAdminAccount['login']]));
clubApiCheck($reset['displayLogin']==='club-admin-fixture-new'&&strlen($reset['temporaryPassword'])>=12,'Club administrator password reset did not return one-time credentials');
clubApiCall(fn()=>gymClubStaffAdminEndpoint($db,$platformUser,true,(object)['action'=>'revoke','gymId'=>$gym,'accountLogin'=>$clubAdminAccount['login']]));
clubApiCheck(gymAccountRole($db,$clubAdminAccount)==='club_admin','Revoking a club assignment must not turn its account into an athlete account');
clubApiCheck(!gymCanManage($db,$clubAdminAccount,$gym),'Revoked club administrator retained equipment permissions');

$_GET=[];
$issuedByEndpoint=clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,$platformUser,true,(object)['action'=>'issue-batch','gymId'=>$gym,'count'=>1],$key));
clubApiCheck($issuedByEndpoint['issued']===1&&count($issuedByEndpoint['codes'])===1&&isset($issuedByEndpoint['codes'][0]['code']),'Admin endpoint did not reveal the new code once');
$membershipStatus=clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,$platformUser,true,(object)['action'=>'membership-status','gymId'=>$gym,'membershipId'=>$membershipId,'status'=>'suspended'],$key));
clubApiCheck($membershipStatus['status']==='suspended'&&query($db,'SELECT status FROM gym_memberships WHERE id=?',$membershipId)->fetchColumn()==='suspended','Participant access was not suspended');
clubApiCheck(gymMemberGymIds($db,$memberUser)===[],'Suspended membership still grants equipment access');
clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,$platformUser,true,(object)['action'=>'membership-status','gymId'=>$gym,'membershipId'=>$membershipId,'status'=>'active'],$key));
clubApiCheck(gymMemberGymIds($db,$memberUser)===[$gym],'Restored membership did not restore equipment access');
$mine=clubApiCall(fn()=>gymClubAccessMineEndpoint($db,$memberUser,false));
clubApiCheck(count($mine['gyms'])===1&&$mine['gyms'][0]['id']===$gym,'Member club list mismatch');
clubApiCall(fn()=>gymClubAccessMineEndpoint($db,['login'=>$member,'admin'=>0,'temporary'=>1],false),403);
$_GET=['athlete'=>$member];clubApiCall(fn()=>gymClubAccessMineEndpoint($db,$memberUser,false),403);$_GET=[];
$rateIp='203.0.113.'.random_int(1,254);$limited=false;
for($i=0;$i<6;$i++)$limited=gymAccessRateLimited($db,$rateIp)||$limited;
clubApiCheck($limited,'Per-IP rate limit did not engage');
echo "GYM_CLUB_ACCESS_CODE_FORMAT_HASH_30D_RATE_LIMIT_CHALLENGE_ACTIVATION_IDEMPOTENCE_REVOKE_EXPIRE_ADMIN_OK\n";
