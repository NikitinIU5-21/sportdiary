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
$fixtureMachine='club-access-api-machine';
query($db,'DELETE FROM gym_equipment WHERE id=?',$fixtureMachine);
$fixtureData=['name'=>'Member-only machine','brand'=>'Fixture','model'=>'M1','zone'=>'Test zone','groups'=>['Грудь'],'resistance'=>'Свободные диски','quantity'=>1,'verified'=>false,'notes'=>'','setup'=>'','exerciseIds'=>[]];
query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos) VALUES(?,?,?,?)',$fixtureMachine,$gym,encodeJson($fixtureData),'[]');
$platform='club-api-platform';$member='club-api-member';$other='club-api-other';
foreach([[$platform,1],[$member,0],[$other,0]] as [$login,$isAdmin]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,active,temporary,generation) VALUES(?,?,?,?,?,1,0,0) ON DUPLICATE KEY UPDATE login=login',
  $login,$login,$login,password_hash('fixture-password',PASSWORD_DEFAULT),$isAdmin);
}
query($db,'DELETE c FROM gym_access_challenges c JOIN gym_access_codes a ON a.id=c.access_code_id WHERE a.gym_id=?',$gym);
query($db,'DELETE FROM gym_memberships WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
$platformUser=['login'=>$platform,'admin'=>1,'temporary'=>0];
$memberUser=['login'=>$member,'admin'=>0,'temporary'=>0];
$otherUser=['login'=>$other,'admin'=>0,'temporary'=>0];
$issued=gymAccessIssueBatch($db,$gym,$platform,5);
clubApiCheck($issued['issued']===5&&count($issued['codes'])===5,'Batch issue count mismatch');
$codes=$issued['codes'];$first=$codes[0];$second=$codes[1];$third=$codes[2];$fourth=$codes[3];$fifth=$codes[4];
$normalized=gymAccessNormalizeCode($first['code']);
clubApiCheck(is_string($normalized)&&strlen($normalized)===18&&str_starts_with($normalized,'BM'),'Generated code format mismatch');
clubApiCheck(gymAccessNormalizeCode(strtolower($first['code']))===$normalized,'Code normalization failed');
clubApiCheck(gymAccessNormalizeCode('BM-OOOO-LLLL-IIII-UUUU')===null,'Ambiguous characters were accepted');
$stored=query($db,'SELECT code_hash,code_hint,issued_at,expires_at FROM gym_access_codes WHERE id=?',$first['id'])->fetch();
clubApiCheck(hash_equals($stored['code_hash'],hash('sha256',$normalized,true)),'Only the canonical code hash must be stored');
clubApiCheck($stored['code_hint']===$first['hint'],'Code hint mismatch');
$issuedAt=new DateTimeImmutable($stored['issued_at'],new DateTimeZone('UTC'));
$expiresAt=new DateTimeImmutable($stored['expires_at'],new DateTimeZone('UTC'));
clubApiCheck($expiresAt->getTimestamp()-$issuedAt->getTimestamp()===30*86400,'Access code lifetime is not exactly 30 days');
$ip='198.51.100.'.random_int(1,254);
$prepared=gymAccessPrepare($db,$first['code'],$ip);
clubApiCheck($prepared['gym']['id']===$gym&&strlen($prepared['challengeToken'])===64,'Challenge preparation failed');
clubApiCheck(query($db,'SELECT redeemed_at FROM gym_access_codes WHERE id=?',$first['id'])->fetchColumn()===null,'Prepare must not consume the code');
$activated=gymAccessActivate($db,$memberUser,$prepared['challengeToken']);
clubApiCheck($activated['ok']===true&&$activated['alreadyMember']===false,'First activation failed');
$membership=query($db,'SELECT status,source_code_id FROM gym_memberships WHERE gym_id=? AND account_login=?',$gym,$member)->fetch();
clubApiCheck($membership&&$membership['status']==='active'&&$membership['source_code_id']===$first['id'],'Membership was not created from the selected code');
$codeRow=query($db,'SELECT redeemed_by,redeemed_at FROM gym_access_codes WHERE id=?',$first['id'])->fetch();
clubApiCheck($codeRow['redeemed_by']===$member&&$codeRow['redeemed_at']!==null,'Code was not atomically redeemed');
$retry=gymAccessActivate($db,$memberUser,$prepared['challengeToken']);
clubApiCheck($retry['ok']===true&&$retry['alreadyMember']===false,'Same-account activation retry was not idempotent');
clubApiExpectError(fn()=>gymAccessActivate($db,$otherUser,$prepared['challengeToken']),409,'A second account reused a consumed challenge');
clubApiExpectError(fn()=>gymAccessPrepare($db,$first['code'],$ip),404,'A redeemed code was accepted again');
$secondChallenge=gymAccessPrepare($db,$second['code'],$ip);
gymAccessRevokeCode($db,$gym,$second['id'],$platform);
clubApiExpectError(fn()=>gymAccessActivate($db,$otherUser,$secondChallenge['challengeToken']),409,'A revoked code was activated');
query($db,'UPDATE gym_access_codes SET expires_at=? WHERE id=?','2000-01-01 00:00:00.000000',$third['id']);
clubApiExpectError(fn()=>gymAccessPrepare($db,$third['code'],$ip),404,'An expired code was prepared');
$alreadyChallenge=gymAccessPrepare($db,$fourth['code'],$ip);
$already=gymAccessActivate($db,$memberUser,$alreadyChallenge['challengeToken']);
clubApiCheck($already['ok']===true&&$already['alreadyMember']===true,'Existing membership was not handled safely');
clubApiCheck(query($db,'SELECT redeemed_at FROM gym_access_codes WHERE id=?',$fourth['id'])->fetchColumn()===null,'Already-member path consumed an unnecessary code');
$expiredChallenge=gymAccessPrepare($db,$fifth['code'],$ip);
$expiredHash=hash('sha256',hex2bin($expiredChallenge['challengeToken']),true);
query($db,'UPDATE gym_access_challenges SET expires_at=? WHERE challenge_hash=?','2000-01-01 00:00:00.000000',$expiredHash);
clubApiExpectError(fn()=>gymAccessActivate($db,$otherUser,$expiredChallenge['challengeToken']),409,'An expired challenge was activated');
$state=gymAccessAdminState($db,$gym);
clubApiCheck(count($state['codes'])===5&&count($state['memberships'])===1,'Admin state summary mismatch');
clubApiCheck(!array_filter($state['codes'],fn($c)=>array_key_exists('code',$c)),'Full codes leaked into the admin listing');
clubApiCheck(!array_key_exists('account_login',$state['memberships'][0]),'Internal account key leaked into club membership listing');
$_GET=['gym'=>$gym];
clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,['login'=>$platform,'admin'=>0,'temporary'=>0],false,new stdClass),404);
clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,['login'=>$platform,'admin'=>1,'temporary'=>1],false,new stdClass),403);
$adminState=clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,$platformUser,false,new stdClass));
clubApiCheck($adminState['gym']['id']===$gym,'Admin endpoint did not return selected club');
$_GET=[];
$issuedByEndpoint=clubApiCall(fn()=>gymClubAccessAdminEndpoint($db,$platformUser,true,(object)['action'=>'issue-batch','gymId'=>$gym,'count'=>1]));
clubApiCheck($issuedByEndpoint['issued']===1&&count($issuedByEndpoint['codes'])===1&&isset($issuedByEndpoint['codes'][0]['code']),'Admin endpoint did not reveal the new code once');
$mine=clubApiCall(fn()=>gymClubAccessMineEndpoint($db,$memberUser,false));
clubApiCheck(count($mine['gyms'])===1&&$mine['gyms'][0]['id']===$gym,'Member club list mismatch');
$memberEquipment=clubApiCall(fn()=>gymEndpoint($db,$memberUser,'/api/gym',false,new stdClass));
clubApiCheck(count($memberEquipment['gyms'])===1&&$memberEquipment['gyms'][0]['id']===$gym,'Member equipment list was not scoped to active membership');
clubApiCheck(count($memberEquipment['machines'])===1&&$memberEquipment['machines'][0]['id']===$fixtureMachine,'Member equipment list omitted the club machine');
$unjoinedEquipment=clubApiCall(fn()=>gymEndpoint($db,$otherUser,'/api/gym',false,new stdClass));
clubApiCheck($unjoinedEquipment['gyms']===[]&&$unjoinedEquipment['machines']===[],'Unjoined account received club equipment');
$platformEquipment=clubApiCall(fn()=>gymEndpoint($db,$platformUser,'/api/gym',false,new stdClass));
clubApiCheck(count($platformEquipment['gyms'])>=2,'Platform administrator lost equipment overview');
clubApiCheck(gymCanAccessEquipment($db,$memberUser,$fixtureMachine),'Active member cannot read own equipment');
clubApiCheck(!gymCanAccessEquipment($db,$otherUser,$fixtureMachine),'Unjoined account can read private equipment');
$seedPhoto=query($db,'SELECT id FROM gym_equipment WHERE JSON_LENGTH(photos)>0 LIMIT 1')->fetchColumn();
if(is_string($seedPhoto)){
 $_GET=['id'=>$seedPhoto,'position'=>'0'];
 clubApiCall(fn()=>gymEndpoint($db,$otherUser,'/api/gym/photo',false,new stdClass),404);
 $_GET=[];
}
clubApiCall(fn()=>gymClubAccessMineEndpoint($db,['login'=>$member,'admin'=>0,'temporary'=>1],false),403);
$_GET=['athlete'=>$member];clubApiCall(fn()=>gymClubAccessMineEndpoint($db,$memberUser,false),403);$_GET=[];
$rateIp='203.0.113.'.random_int(1,254);$limited=false;
for($i=0;$i<31;$i++)$limited=gymAccessRateLimited($db,$rateIp)||$limited;
clubApiCheck($limited,'Per-IP rate limit did not engage');
query($db,'DELETE FROM gym_access_challenges WHERE access_code_id IN (SELECT id FROM gym_access_codes WHERE gym_id=?)',$gym);
query($db,'DELETE FROM gym_memberships WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_equipment WHERE id=?',$fixtureMachine);
query($db,'DELETE FROM gym_locations WHERE id=?',$gym);
echo "GYM_CLUB_ACCESS_CODE_FORMAT_HASH_30D_RATE_LIMIT_CHALLENGE_ACTIVATION_IDEMPOTENCE_REVOKE_EXPIRE_ADMIN_OK\n";
