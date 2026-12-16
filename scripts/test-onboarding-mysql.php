<?php
declare(strict_types=1);
// Ephemeral CI fixture only, after synthetic database restore.
require __DIR__.'/migration_engine.php';
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/onboarding.php';
function ensure(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
$response=null;$responseStatus=0;
function respond(array $body,int $status=200):void{global $response,$responseStatus;$response=$body;$responseStatus=$status;}
function fail(string $error,int $status=400):void{respond(['error'=>$error],$status);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$manifest=json_decode(file_get_contents(__DIR__.'/migrations.json'),true,flags:JSON_THROW_ON_ERROR);
$all=array_merge([['id'=>'202612080001_fixture','table'=>'accounts','column'=>'fixture_note','type'=>'VARCHAR(64)']],$manifest);
$engine=new MigrationEngine($db);
ensure($engine->preview($all)===['202612130001_onboarding_data'],'onboarding migration pending');
ensure($engine->apply($all)===['202612130001_onboarding_data'],'onboarding migration apply');
ensure($engine->apply($all)===[],'migration idempotency');
ensure(query($db,"SELECT fixture_note FROM accounts WHERE login='fixture'")->fetchColumn()==='synthetic only','existing record preserved');
foreach(['onboard-fixture-a','onboard-fixture-b'] as $login)query($db,'INSERT INTO accounts(login,hash,temporary,onboarding_data) VALUES (?,?,0,?)',$login,'synthetic',encodeJson(onboardingDefaults(true)));
$a=['login'=>'onboard-fixture-a','admin'=>false,'temporary'=>false];
$b=['login'=>'onboard-fixture-b','admin'=>false,'temporary'=>false];
onboardingObserve($db,$a);
onboardingEndpoint($db,$a,false,new stdClass());
ensure($responseStatus===200&&isset($response['onboarding']['cohort']['firstSeenAt']),'first personal state observed');
$revision=$response['onboarding']['revision'];
$change=(object)['version'=>1,'revision'=>$revision,'kind'=>'tour','tour'=>'plan','stepId'=>'plan-create','status'=>'in_progress','op'=>'test-operation-00001','events'=>(object)['plan-create'=>(object)['step_view'=>1]],'owner'=>$b['login']];
onboardingEndpoint($db,$a,true,$change);
ensure($responseStatus===200&&$response['onboarding']['revision']===$revision+1,'write');
onboardingEndpoint($db,$a,true,$change);
ensure($responseStatus===200&&$response['onboarding']['analytics']['plan']['plan-create']['step_view']===1,'retry idempotent');
$other=clone $change;$other->op='test-operation-00002';
onboardingEndpoint($db,$a,true,$other);
ensure($responseStatus===409,'CAS conflict');
onboardingEndpoint($db,$b,false,new stdClass());
ensure($responseStatus===200&&$response['onboarding']['tours']===[],'owner isolation');
onboardingReport($db,$a);
ensure($responseStatus===403,'report requires admin');
onboardingReport($db,['login'=>'fixture','admin'=>true]);
ensure($responseStatus===200&&$response['report']['tours']['plan']['steps']['plan-create']['viewedAccounts']>=1,'aggregate report');
ensure(!str_contains(encodeJson($response),'onboard-fixture-a'),'no owner in report');
echo "ONBOARDING_MYSQL_MIGRATION_CAS_ISOLATION_REPORT_OK\n";

// Claims from two clients sharing one account revision.
onboardingEndpoint($db,$a,false,new stdClass());$rev=$response['onboarding']['revision'];
$claim=(object)['version'=>1,'revision'=>$rev,'kind'=>'hint_claim','id'=>'catalog-empty','owner'=>$b['login']];
onboardingEndpoint($db,$a,true,$claim);
ensure($responseStatus===200&&$response['onboarding']['hints']['count']===1,'hint claim');
$claim->id='plan-map';onboardingEndpoint($db,$a,true,$claim);
ensure($responseStatus===409,'competing claim stale revision');
$claim->revision=$response['onboarding']['revision'];onboardingEndpoint($db,$a,true,$claim);
ensure($responseStatus===200&&$response['onboarding']['hints']['count']===2,'second claim');
$claim->id='template-plan';$claim->revision=$response['onboarding']['revision'];onboardingEndpoint($db,$a,true,$claim);
ensure($responseStatus===400,'third claim blocked');
onboardingEndpoint($db,$b,false,new stdClass());
ensure($responseStatus===200&&$response['onboarding']['hints']['count']===0,'hint account isolation');
echo "SMART_HINTS_MYSQL_CAS_DAILY_CAP_ISOLATION_OK\n";


// Self-registration on the already migrated synthetic database.
require_once __DIR__.'/../lift-diary-private/registration.php';
ensure(!registrationEnabled([])&&!registrationEnabled(['self_registration_enabled'=>'true'])&&registrationEnabled(['self_registration_enabled'=>true]),'registration closed by default');
ensure(registrationBucket('2001:db8:1:2::1')===registrationBucket('2001:db8:1:2::2'),'IPv6 prefix limit');
ensure(registrationBucket('192.0.2.1')===registrationBucket('::ffff:192.0.2.1'),'mapped IPv4 limit');
$make=fn($login,$password='Fixture-password-1')=>(object)['login'=>$login,'password'=>$password,'confirm'=>$password,'firstName'=>'Кирилл'];
$r=registerAthlete($db,$make('СпортсменQA'),'192.0.2.10');
ensure($r['status']===201,'registration success');
ensure(photoPolicy($db,$r['user']['login'])['mode']==='view','local signup without proof has view-only photo access');
ensure(photoPolicy($db,$r['user']['login'],true)['mode']==='none','local signup does not grant coach photo access');
$u=query($db,'SELECT * FROM accounts WHERE login=?',$r['user']['login'])->fetch();
ensure($u&&$u['login_key']==='спортсменqa'&&!(bool)$u['admin']&&(bool)$u['active']&&!(bool)$u['temporary'],'ordinary account');
ensure(password_verify(passwordInput('Fixture-password-1'),$u['hash']),'password hashed');
ensure(onboardingRead($u['onboarding_data'])['welcome']==='pending','new onboarding');
ensure(registerAthlete($db,$make('СПОРТСМЕНqa'),'192.0.2.10')['status']===409,'case insensitive duplicate');
ensure(registerAthlete($db,$make('admin'),'192.0.2.10')['status']===400,'admin reserved');
$bad=$make('role-attack');$bad->admin=true;
ensure(registerAthlete($db,$bad,'192.0.2.10')['status']===400,'reject privilege fields');
ensure(registerAthlete($db,$make('short-pass','short'),'192.0.2.10')['status']===400,'short password rejected');
ensure(registerAthlete($db,$make('sixth-attempt'),'192.0.2.10')['status']===429,'rate limit enforced');
query($db,'INSERT INTO accounts(login,hash,active) VALUES (?,?,0)','legacy-register-qa','synthetic');
ensure(registerAthlete($db,$make('Legacy-register-QA'),'192.0.2.11')['status']===409,'legacy inactive collision');
$bad=$make('mismatch-qa');$bad->confirm='other';
ensure(registerAthlete($db,$bad,'192.0.2.11')['status']===400,'password mismatch');
ensure((int)query($db,'SELECT COUNT(*) FROM accounts WHERE login_key=?','role-attack')->fetchColumn()===0,'no forged role account');
echo "SELF_REGISTRATION_MYSQL_ROLE_DUPLICATE_LIMIT_OK\n";

ensure(accountFirstName($db,$r['user']['login'])==='Кирилл','registration name stored');
ensure(accountFirstName($db,'fixture')==='','old account without a name');
ensure(normalizeFirstName(' Анна-Мария ')==='Анна-Мария','hyphenated name');
ensure(normalizeFirstName("O'Connor")==="O'Connor",'apostrophe');
ensure(normalizeFirstName('<script>')===null&&normalizeFirstName('123')===null&&normalizeFirstName('')===null,'reject invalid name');
$missing=$make('missing-name');unset($missing->firstName);
$optional=registerAthlete($db,$missing,'192.0.2.12');
ensure($optional['status']===201&&accountFirstName($db,$optional['user']['login'])==='','nickname optional');
ensure(normalizeNickname('Атлет77_Pro')==='Атлет77_Pro'&&normalizeNickname('')===''&&normalizeNickname('<script>')===null,'nickname validation');
require_once __DIR__.'/../lift-diary-private/body.php';
bodySaveProfile($db,$r['user'],(object)['sex'=>'male','age'=>30,'height'=>180]);
ensure(accountFirstName($db,$r['user']['login'])==='Кирилл','body settings preserve name');
updateAccountFirstName($db,$r['user'],(object)['firstName'=>'Алексей']);
ensure($responseStatus===200&&accountFirstName($db,$r['user']['login'])==='Алексей','name updated');
$p=json_decode(query($db,'SELECT data FROM body_profiles WHERE owner=?',$r['user']['login'])->fetchColumn(),true);
ensure($p['age']===30&&$p['height']===180,'name change preserves physical profile');
updateAccountFirstName($db,$r['user'],(object)['firstName'=>'Иван','owner'=>'fixture']);
ensure($responseStatus===400&&accountFirstName($db,'fixture')===''&&accountFirstName($db,$r['user']['login'])==='Алексей','reject forged owner');
echo "ACCOUNT_NAME_PERSISTENCE_AND_ISOLATION_OK\n";


// Yandex ID: isolated synthetic fixture, no real provider tokens or users.
require_once __DIR__.'/../lift-diary-private/yandex-accounts.php';
require_once __DIR__.'/../lift-diary-private/yandex-probe.php';
require_once __DIR__.'/auth-schema-migration.php';
foreach(['external_identities'=>'yandex-identities-schema.sql','external_registration_consents'=>'external-registration-consents.sql','body_photo_consent_events'=>'body-photo-consent-events.sql'] as $table=>$file){
    $sql=trim(preg_replace('/^--.*$/m','',file_get_contents(__DIR__.'/'.$file)));
    ensure(trim(authSchemaStatements()[$table])===$sql,'migration matches reviewed SQL');
}
$rejectSchema=function(callable $fn):void{try{$fn();}catch(DomainException $e){return;}throw new RuntimeException('Unexpected schema accepted');};
authSchemaClosed([]);
$rejectSchema(fn()=>authSchemaClosed(['vk_login_enabled'=>true]));
$rejectSchema(fn()=>authSchemaClosed(['test_registration_enabled'=>true]));
$rejectSchema(fn()=>authSchemaClosed(['photo_consent_management_enabled'=>true]));
$accountBefore=query($db,'SELECT * FROM accounts ORDER BY login')->fetchAll();
$expectedTables=['external_identities','external_registration_consents','body_photo_consent_events'];
ensure(authSchemaMigrate($db,false)['pending']===$expectedTables,'read-only preview sees all three tables');
ensure(authSchemaEngine($db,'external_identities')===null,'preview creates no table');
$db->exec('CREATE TABLE external_registration_consents (wrong INT PRIMARY KEY) ENGINE=InnoDB');
$rejectSchema(fn()=>authSchemaMigrate($db,true));
ensure(authSchemaEngine($db,'external_identities')===null,'drift blocks all DDL');
$db->exec('DROP TABLE external_registration_consents');
$db->exec('CREATE TABLE body_photo_consent_events (wrong INT PRIMARY KEY) ENGINE=InnoDB');
$rejectSchema(fn()=>authSchemaMigrate($db,true));
ensure(authSchemaEngine($db,'external_identities')===null,'photo event schema drift blocks all DDL');
$db->exec('DROP TABLE body_photo_consent_events');
$db->exec(authSchemaStatements()['external_identities']);
ensure(authSchemaMigrate($db,false)['pending']===['external_registration_consents','body_photo_consent_events'],'partial migration detected');
$done=authSchemaMigrate($db,true);
ensure($done['applied']===['external_registration_consents','body_photo_consent_events']&&$done['ready'],'partial migration safely resumed');
ensure(authSchemaMigrate($db,true)['applied']===[],'idempotent migration');
ensure(query($db,'SELECT * FROM accounts ORDER BY login')->fetchAll()===$accountBefore,'all preexisting accounts unchanged');
echo "AUTH_SCHEMA_MIGRATION_PREVIEW_DRIFT_RESUME_IDEMPOTENCY_OK\n";
function rejectsYandex(callable $fn,string $message):void{
    try{$fn();}catch(DomainException|InvalidArgumentException $e){return;}
    throw new RuntimeException($message);
}
$external=fn(string $id)=>['provider'=>'yandex','subject'=>$id,'firstName'=>'Анна','email'=>'same@example.invalid'];
$identity=$external('800000001');$otherIdentity=$external('800000002');
$yandexPassword='Fixture-yandex-password-1';
ensure(yandexAccount($db,$identity)===null,'unlinked Yandex subject');
$athlete=yandexCreateAthlete($db,$identity,'Yandex-QA-1',$yandexPassword,'Анна');
$owner=$athlete['login'];
ensure(photoPolicy($db,$owner)['mode']==='view'&&photoPolicy($db,$owner,true)['mode']==='none','Yandex signup without proof view-only photo access');
$linked=yandexAccount($db,$identity);
ensure($linked['login']===$owner&&yandexAccountAllowed($linked),'same linked account on repeat sign-in');
ensure(password_verify(passwordInput($yandexPassword),$linked['hash']),'independent password is hashed');
ensure(accountFirstName($db,$owner)==='Анна','name saved');
ensure(onboardingRead($linked['onboarding_data'])['welcome']==='pending','new athlete onboarding');
ensure(yandexAccount($db,$otherIdentity)===null,'email collision does not link');
rejectsYandex(fn()=>yandexCreateAthlete($db,$identity,'Yandex-QA-Duplicate',$yandexPassword,'Анна'),'duplicate subject rejected');
ensure(!query($db,'SELECT 1 FROM accounts WHERE login_key=?','yandex-qa-duplicate')->fetchColumn(),'duplicate registration atomic');
rejectsYandex(fn()=>yandexCreateAthlete($db,$otherIdentity,'Yandex-QA-1',$yandexPassword,'Анна'),'duplicate login rejected');
rejectsYandex(fn()=>yandexCreateAthlete($db,$otherIdentity,'admin',$yandexPassword,'Анна'),'reserved admin login rejected');
rejectsYandex(fn()=>yandexLinkAccount($db,$otherIdentity,$owner,0,'incorrect-password'),'wrong password rejected');
rejectsYandex(fn()=>yandexLinkAccount($db,$otherIdentity,$owner,1,$yandexPassword),'stale generation rejected');
rejectsYandex(fn()=>yandexLinkAccount($db,$otherIdentity,$owner,0,$yandexPassword),'one Yandex identity per account');
$second=registerAthlete($db,$make('Yandex-QA-Existing',$yandexPassword),'192.0.2.19');
ensure($second['status']===201,'existing local athlete fixture');
$secondOwner=$second['user']['login'];
rejectsYandex(fn()=>yandexLinkAccount($db,$identity,$secondOwner,0,$yandexPassword),'cannot steal linked identity');
yandexLinkAccount($db,$otherIdentity,$secondOwner,0,$yandexPassword);
yandexLinkAccount($db,$otherIdentity,$secondOwner,0,$yandexPassword);
ensure(yandexAccount($db,$otherIdentity)['login']===$secondOwner,'existing owner preserved, retry idempotent');
query($db,'UPDATE accounts SET active=0 WHERE login=?',$owner);
rejectsYandex(fn()=>yandexAccount($db,$identity),'inactive account rejected');
query($db,'UPDATE accounts SET active=1,admin=1 WHERE login=?',$owner);
rejectsYandex(fn()=>yandexAccount($db,$identity),'admin external login rejected');
query($db,'UPDATE accounts SET admin=0,temporary=1 WHERE login=?',$owner);
rejectsYandex(fn()=>yandexAccount($db,$identity),'temporary account rejected');
query($db,'UPDATE accounts SET temporary=0 WHERE login=?',$owner);
for($i=0;$i<5;$i++)ensure(!yandexProbeRateLimited($db,'192.0.2.91'),'probe rate allowance');
ensure(yandexProbeRateLimited($db,'192.0.2.91'),'probe rate limit');
echo "YANDEX_IDENTITY_MYSQL_ATOMIC_LINK_ISOLATION_OK\n";


// External provider namespaces are independent even for identical numeric IDs.
$vkSame=['provider'=>'vk','subject'=>'800000001'];
$vkOther=['provider'=>'vk','subject'=>'800000002'];
ensure(externalAccount($db,$vkSame)===null,'VK never resolves a Yandex subject');
externalLinkAccount($db,$vkSame,$secondOwner,0,$yandexPassword);
ensure(externalAccount($db,$vkSame)['login']===$secondOwner,'VK identity resolves independently');
ensure(yandexAccount($db,$identity)['login']===$owner,'Yandex identity remains unchanged');
externalLinkAccount($db,$vkOther,$owner,0,$yandexPassword);
ensure(externalAccount($db,$vkOther)['login']===$owner,'two distinct providers on one owner');
rejectsYandex(fn()=>externalLinkAccount($db,$vkSame,$owner,0,$yandexPassword),'VK identity cannot be reassigned');
rejectsYandex(fn()=>externalAccount($db,['provider'=>'other','subject'=>'800000001']),'unknown provider rejected');
echo "VK_YANDEX_PROVIDER_NAMESPACE_MYSQL_OK\n";


ensure(authSchemaPlan($db)===[],'external schema still valid');
$proof=['version'=>'fixture-v1','revision'=>str_repeat('a',64),'hashes'=>['terms'=>str_repeat('b',64),'privacy'=>str_repeat('c',64),'consent'=>str_repeat('d',64)],'terms'=>true,'privacy'=>true,'consent'=>true];
$newIdentity=['provider'=>'vk','subject'=>'800000099'];
$newAthlete=externalCreateAthlete($db,$newIdentity,'External-QA-Consent',$yandexPassword,'Анна',$proof);
$record=query($db,'SELECT provider,documents,accepted_at FROM external_registration_consents WHERE owner=?',$newAthlete['login'])->fetch();
ensure($record['provider']==='vk'&&json_decode($record['documents'],true)==$proof&&is_string($record['accepted_at']),'registration consent recorded');
ensure(externalAccount($db,$newIdentity)['login']===$newAthlete['login'],'new social athlete identity');
ensure(accountFirstName($db,$newAthlete['login'])==='Анна','new social athlete name');
$before=(int)query($db,'SELECT COUNT(*) FROM external_registration_consents')->fetchColumn();
rejectsYandex(fn()=>externalCreateAthlete($db,$newIdentity,'External-QA-Replay',$yandexPassword,'Анна',$proof),'replayed identity rejected');
ensure(!query($db,'SELECT 1 FROM accounts WHERE login_key=?','external-qa-replay')->fetchColumn(),'replay cannot create an orphan account');
ensure((int)query($db,'SELECT COUNT(*) FROM external_registration_consents')->fetchColumn()===$before,'replay cannot create extra consent');
echo "EXTERNAL_SIGNUP_CONSENT_MYSQL_OK\n";

updateAccountFirstName($db,$newAthlete,(object)['firstName'=>'']);
ensure($responseStatus===200&&accountFirstName($db,$newAthlete['login'])==='','nickname removable');
$noNick=externalCreateAthlete($db,['provider'=>'vk','subject'=>'800000100'],'External-QA-NoNick',$yandexPassword,'',$proof);
ensure(accountFirstName($db,$noNick['login'])==='','external signup without nickname');
echo "OPTIONAL_NICKNAME_MINIMIZATION_OK\n";


// Privacy-by-default body profile: optional attributes can be erased independently.
require_once __DIR__.'/../lift-diary-private/body-photos.php';
$privacyUser=$newAthlete;
$privacyOwner=$privacyUser['login'];
saveAccountFirstName($db,$privacyOwner,'Атлет77');
bodySaveProfile($db,$privacyUser,(object)['sex'=>'male','age'=>30,'height'=>180,'activity'=>1.55,'goal'=>'gain','reminder'=>7,'fields'=>['weight']]);
ensure($responseStatus===200,'optional body attributes saved');
query($db,'INSERT INTO body_measurements(owner,day,data) VALUES (?,?,?)',$privacyOwner,'2025-01-01',encodeJson(['weight'=>80]));
bodyState($db,$privacyUser);
ensure($responseStatus===200&&!array_key_exists('firstName',$response['profile']),'body API omits account nickname');
ensure($response['photoPolicy']['mode']==='view'&&!$response['photoPolicy']['shareCoach'],'new VK athlete default owner-only photo access');
bodySaveProfile($db,$privacyUser,(object)['sex'=>'','age'=>null,'height'=>null,'activity'=>null,'goal'=>'gain','reminder'=>7,'fields'=>['weight']]);
ensure($responseStatus===200,'optional profile cleared');
$privateProfile=json_decode(query($db,'SELECT data FROM body_profiles WHERE owner=?',$privacyOwner)->fetchColumn(),true);
foreach(['sex','age','height','activity'] as $key)ensure(!array_key_exists($key,$privateProfile),'cleared attribute absent from stored JSON');
ensure($privateProfile['goal']==='gain'&&$privateProfile['reminder']===7&&$privateProfile['fields']===['weight'],'body preferences retained');
ensure(accountFirstName($db,$privacyOwner)==='Атлет77','account nickname preserved');
bodyState($db,$privacyUser);
ensure(count($response['measurements'])===1&&$response['measurements'][0]['values']['weight']===80,'measurement history preserved');
ensure(!array_key_exists('firstName',$response['profile']),'nickname still excluded');
echo "BODY_PRIVACY_OPTIONAL_ATTRIBUTES_OK\n";


// Privacy controls use the authenticated owner, never a request-supplied owner.
require_once __DIR__.'/../lift-diary-private/privacy.php';
query($db,'INSERT INTO coach_roles(coach) VALUES (?)',$secondOwner);
query($db,'INSERT INTO coach_links(coach,athlete,body_consent) VALUES (?,?,1)',$secondOwner,$privacyOwner);
query($db,'INSERT INTO coach_links(coach,athlete,body_consent) VALUES (?,?,1)',$secondOwner,$owner);
query($db,'UPDATE body_photo_access SET share_coach=1 WHERE owner=?',$privacyOwner);
query($db,'UPDATE body_photo_access SET share_coach=1 WHERE owner=?',$owner);
$ps=privacyState($db,$privacyUser);
ensure($ps['bodyShareCount']===1&&$ps['photoShare']===true&&$ps['providers']===['vk'],'privacy state for own account');
ensure(!str_contains(encodeJson($ps),'800000099'),'external subject not exposed');
privacyEndpoint($db,$privacyUser,true,(object)['action'=>'revoke-body-sharing','owner'=>$owner]);
ensure($responseStatus===400,'reject forged owner field');
privacyRevokeBodySharing($db,$privacyUser);
$ps=privacyState($db,$privacyUser);
ensure($ps['coachCount']===1&&$ps['bodyShareCount']===0&&!$ps['photoShare'],'revoke body and photo but keep training link');
$otherPrivacy=privacyState($db,['login'=>$owner,'admin'=>false]);
ensure($otherPrivacy['bodyShareCount']===1&&$otherPrivacy['photoShare'],'other athlete permissions unchanged');
query($db,'INSERT INTO sessions(token,login,expires,generation) VALUES (?,?,?,?)',str_repeat('c',64),$privacyOwner,nowMs()+60000,0);
rejectsYandex(fn()=>privacyUnlink($db,$privacyUser,'vk','wrong-password'),'unlink requires correct password');
ensure(externalAccount($db,$newIdentity)['login']===$privacyOwner,'failed unlink preserves provider');
$updated=privacyUnlink($db,$privacyUser,'vk',$yandexPassword);
ensure($updated['generation']===1&&privacyState($db,$updated)['providers']===[],'unlink and advance generation');
ensure(!query($db,'SELECT 1 FROM sessions WHERE login=?',$privacyOwner)->fetchColumn(),'old sessions invalidated');
ensure(password_verify(passwordInput($yandexPassword),$updated['hash']),'password retained');
ensure(externalAccount($db,$vkSame)['login']===$secondOwner,'other provider account untouched');
ensure(externalAccount($db,$newIdentity)===null,'unlinked external identity cannot log in');
ensure((int)query($db,'SELECT COUNT(*) FROM body_measurements WHERE owner=?',$privacyOwner)->fetchColumn()===1,'unlink preserves measurements');
echo "PRIVACY_PERMISSION_REVOCATION_AND_UNLINK_OK\n";


// Deletion requests: close access now, retain data for separately reviewed purge.
$db->exec(file_get_contents(__DIR__.'/account-deletion-requests.sql'));
$deletionConfig=['account_deletion_enabled'=>true];
ensure(!accountDeletionEnabled($db,[],$updated),'deletion disabled by default');
ensure(accountDeletionEnabled($db,$deletionConfig,$updated),'deletion explicitly gated');
ensure(!accountDeletionEnabled($db,$deletionConfig,array_replace($updated,['admin'=>1])),'admin deletion blocked');
$deleteToken=str_repeat('d',64);
query($db,'INSERT INTO sessions(token,login,expires,generation) VALUES (?,?,?,?)',$deleteToken,$privacyOwner,nowMs()+60000,1);
query($db,'INSERT INTO sessions(token,login,expires,generation) VALUES (?,?,?,?)',str_repeat('e',64),$privacyOwner,nowMs()+60000,1);
rejectsYandex(fn()=>accountRequestDeletion($db,$updated,$deleteToken,'wrong-password'),'deletion wrong password rejected');
rejectsYandex(fn()=>accountRequestDeletion($db,$updated,str_repeat('f',64),$yandexPassword),'deletion requires live session');
privacyEndpoint($db,$updated,true,(object)['action'=>'request-deletion','confirm'=>'УДАЛИТЬ','password'=>$yandexPassword],[],$deleteToken);
ensure($responseStatus===403,'deletion disabled endpoint');
privacyEndpoint($db,$updated,true,(object)['action'=>'request-deletion','confirm'=>'УДАЛИТЬ','password'=>$yandexPassword,'owner'=>$owner],$deletionConfig,$deleteToken);
ensure($responseStatus===400,'deletion refuses forged owner');
ensure(!accountDeletionPending($db,$privacyOwner),'invalid attempts do not register deletion');
accountRequestDeletion($db,$updated,$deleteToken,$yandexPassword);
ensure(accountDeletionPending($db,$privacyOwner),'deletion request recorded');
$fresh=query($db,'SELECT * FROM accounts WHERE login=?',$privacyOwner)->fetch();
ensure(!(bool)$fresh['active']&&(int)$fresh['generation']===2,'account closed and session generation advanced');
ensure(!query($db,'SELECT 1 FROM sessions WHERE login=?',$privacyOwner)->fetchColumn(),'all sessions revoked');
ensure(!transaction($db,fn()=>accountAdminMutable($db,$privacyOwner)),'pending account cannot be reactivated or reset');
ensure(transaction($db,fn()=>accountAdminMutable($db,$owner)),'other accounts remain mutable');
ensure((int)query($db,'SELECT COUNT(*) FROM body_measurements WHERE owner=?',$privacyOwner)->fetchColumn()===1,'data retained pending reviewed purge');
ensure((bool)query($db,'SELECT active FROM accounts WHERE login=?',$owner)->fetchColumn(),'other account remains active');
rejectsYandex(fn()=>accountRequestDeletion($db,$updated,$deleteToken,$yandexPassword),'replay rejected');
echo "ACCOUNT_DELETION_REQUEST_ISOLATION_OK\n";


// Actual purge is tested on the synthetic fixture only.
require_once __DIR__.'/account-purge.php';
$purgeOwner=$privacyOwner;
$otherOwner=$owner;
$mediaShared=hash('sha256','privacy-shared-fixture');
$mediaPrivate=hash('sha256','privacy-private-fixture');
foreach([$purgeOwner,$otherOwner] as $id)
    query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description) VALUES (?,?,?,?,?,?)',$id,'privacy-fixture-media','Privacy media fixture','privacy-media-fixture','Грудь','Synthetic');
foreach([$mediaShared,$mediaPrivate] as $hash)query($db,'INSERT INTO exercise_media_blobs(hash,bytes) VALUES (?,?)',$hash,'synthetic');
query($db,'INSERT INTO exercise_media_links(owner,exercise_id,position,hash,caption) VALUES (?,?,?,?,?)',$purgeOwner,'privacy-fixture-media',0,$mediaShared,'fixture');
query($db,'INSERT INTO exercise_media_links(owner,exercise_id,position,hash,caption) VALUES (?,?,?,?,?)',$purgeOwner,'privacy-fixture-media',1,$mediaPrivate,'fixture');
query($db,'INSERT INTO exercise_media_links(owner,exercise_id,position,hash,caption) VALUES (?,?,?,?,?)',$otherOwner,'privacy-fixture-media',0,$mediaShared,'fixture');
query($db,'INSERT INTO coach_audit(actor,athlete,kind,record_id,action,at_ms) VALUES (?,?,?,?,?,?)',$purgeOwner,$otherOwner,'workout','purge-fixture','edit',nowMs());
$plan=accountPurgePlan($db,$purgeOwner);
ensure(count($plan['blockers'])===1,'cross-account audit blocks purge');
rejectsYandex(fn()=>accountPurgeFixture($db,$purgeOwner,$plan['digest']),'cross-account audit preserved');
query($db,'DELETE FROM coach_audit WHERE actor=? AND athlete=? AND record_id=?',$purgeOwner,$otherOwner,'purge-fixture');
$db->exec('CREATE TABLE privacy_unknown_fixture (id INT PRIMARY KEY) ENGINE=InnoDB');
try{rejectsYandex(fn()=>accountPurgePlan($db,$purgeOwner),'unknown schema blocks purge');}
finally{$db->exec('DROP TABLE privacy_unknown_fixture');}
rejectsYandex(fn()=>accountPurgePlan($db,$otherOwner),'active unrelated account cannot be purged');
$plan=accountPurgePlan($db,$purgeOwner);
ensure($plan['blockers']===[]&&$plan['counts']['exercises']===1&&$plan['counts']['body_measurements']===1,'preview of owned data');
rejectsYandex(fn()=>accountPurgeFixture($db,$purgeOwner,str_repeat('0',64)),'invalid plan confirmation rejected');
ensure(accountDeletionPending($db,$purgeOwner),'preview and rejected apply leave account');
$done=accountPurgeFixture($db,$purgeOwner,$plan['digest']);
ensure($done['purged']===true,'fixture purge succeeds');
ensure(!query($db,'SELECT 1 FROM accounts WHERE login=?',$purgeOwner)->fetchColumn(),'account removed');
ensure(!query($db,'SELECT 1 FROM external_registration_consents WHERE owner=?',$purgeOwner)->fetchColumn(),'consent removed under fixture policy');
ensure(!query($db,'SELECT 1 FROM exercise_media_blobs WHERE hash=?',$mediaPrivate)->fetchColumn(),'unshared owned media removed');
ensure((bool)query($db,'SELECT 1 FROM exercise_media_blobs WHERE hash=?',$mediaShared)->fetchColumn(),'shared media preserved');
ensure((bool)query($db,'SELECT 1 FROM exercise_media_links WHERE owner=? AND hash=?',$otherOwner,$mediaShared)->fetchColumn(),'other athlete media link preserved');
ensure((bool)query($db,'SELECT active FROM accounts WHERE login=?',$otherOwner)->fetchColumn(),'other account untouched');
rejectsYandex(fn()=>accountPurgeFixture($db,$purgeOwner,$plan['digest']),'purge replay rejected');
echo "ACCOUNT_PURGE_FIXTURE_FAIL_CLOSED_ISOLATION_OK\n";


// Own-account data export: verify security exclusions and owner scoping.
$exportUser=query($db,'SELECT * FROM accounts WHERE login=?',$owner)->fetch();
$exportToken=str_repeat('9',64);
query($db,'INSERT INTO sessions(token,login,expires,generation) VALUES (?,?,?,?)',$exportToken,$owner,nowMs()+60000,$exportUser['generation']);
saveAccountFirstName($db,$owner,'ExportAthlete77');
saveAccountFirstName($db,$secondOwner,'OtherAthleteMarker91');
rejectsYandex(fn()=>privacyExport($db,$exportUser,$exportToken,'wrong-password'),'export password required');
rejectsYandex(fn()=>privacyExport($db,$exportUser,str_repeat('8',64),$yandexPassword),'export live session required');
$export=privacyExport($db,$exportUser,$exportToken,$yandexPassword);
$encoded=encodeJson($export);
ensure($export['format']==='mysportdiary-data-export'&&$export['account']['id']===$owner,'own export identity');
ensure(str_contains($encoded,'ExportAthlete77')&&!str_contains($encoded,'OtherAthleteMarker91'),'export own nickname only');
ensure(!str_contains($encoded,$exportUser['hash'])&&!str_contains($encoded,$exportToken)&&!str_contains($encoded,$yandexPassword),'export excludes authentication secrets');
ensure(count($export['sections']['externalIdentities'])===2,'own provider links included');
ensure(!str_contains($encoded,$secondOwner),'no counterpart internal account ID');
ensure(isset($export['sections']['records'],$export['sections']['permissions'],$export['limitations']),'export sections and limits');
privacyEndpoint($db,$exportUser,true,(object)['action'=>'export','password'=>$yandexPassword,'owner'=>$secondOwner],[],$exportToken);
ensure($responseStatus===400,'export rejects forged owner');
$budget=1;
rejectsYandex(function()use($db,$owner,&$budget){privacyExportRows($db,'SELECT data FROM body_profiles WHERE owner=?',[$owner],['data'],$budget);},'oversize export is blocked');
echo "PRIVACY_ACCOUNT_EXPORT_ISOLATION_OK\n";


// Manual account administration remains independent of public signup flags.
require_once __DIR__.'/../lift-diary-private/account-admin.php';
$manualLogin='Manual-QA-Privacy';
$manualPassword='Fixture-manual-password';
accountAdmin($db,(object)['action'=>'create','login'=>$manualLogin,'password'=>$manualPassword]);
ensure($responseStatus===200,'administrator can create account with public registration disabled');
$manual=query($db,'SELECT * FROM accounts WHERE login_key=?','manual-qa-privacy')->fetch();
ensure($manual&&!(bool)$manual['admin']&&(bool)$manual['active']&&(bool)$manual['temporary'],'manual athlete has temporary password');
ensure(photoPolicy($db,$manual['login'])['mode']==='view'&&photoPolicy($db,$manual['login'],true)['mode']==='none','manual signup starts view-only');
$manualOwner=$manual['login'];
$photoGlobal=(int)query($db,'SELECT enabled FROM body_photo_settings WHERE id=1')->fetchColumn();
try {
    query($db,'UPDATE body_photo_settings SET enabled=0 WHERE id=1');
    ensure(photoPolicy($db,$manualOwner)['mode']==='none','global photo disable overrides default');
} finally {query($db,'UPDATE body_photo_settings SET enabled=? WHERE id=1',$photoGlobal);}
query($db,"UPDATE body_photo_access SET mode='none' WHERE owner=?",$manualOwner);
ensure(photoPolicy($db,$manualOwner)['mode']==='none','explicit individual deny overrides new-account default');
try {transaction($db,fn()=>photoInitializeNewAthlete($db,$manualOwner));throw new RuntimeException('Unexpected duplicate grant');}
catch(PDOException $e){ensure((int)($e->errorInfo[1]??0)===1062,'duplicate initialization rejected');}
ensure(photoPolicy($db,$manualOwner)['mode']==='none','duplicate initialization cannot overwrite restriction');
query($db,"UPDATE body_photo_access SET mode='full' WHERE owner=?",$manualOwner);
ensure(photoPolicy($db,$manualOwner)['mode']==='view','administrator cannot bypass pending photo consent');
echo "PHOTO_DEFAULT_ACCESS_ALL_SIGNUP_PATHS_OK\n";
ensure(password_verify(passwordInput($manualPassword),$manual['hash'])&&accountFirstName($db,$manual['login'])==='','manual password retained without required nickname');
accountAdmin($db,(object)['action'=>'create','login'=>'MANUAL-qa-privacy','password'=>'Different-fixture-password']);
ensure($responseStatus===409,'manual duplicate rejected');
ensure(registerAthlete($db,$make('manual-qa-privacy'),'192.0.2.201')['status']===409,'self-registration cannot claim manual account');
accountAdmin($db,(object)['action'=>'create','login'=>'Legacy-register-QA','password'=>$manualPassword]);
ensure($responseStatus===409,'manual creation cannot shadow legacy login');
query($db,'INSERT INTO body_measurements(owner,day,data) VALUES (?,?,?)',$manual['login'],'2025-01-03',encodeJson(['weight'=>81]));
query($db,'INSERT INTO sessions(token,login,expires,generation) VALUES (?,?,?,?)',str_repeat('7',64),$manual['login'],nowMs()+60000,$manual['generation']);
accountAdmin($db,(object)['action'=>'reset','login'=>$manualLogin,'password'=>'Fixture-reset-password']);
ensure($responseStatus===200,'manual password reset works');
$reset=query($db,'SELECT * FROM accounts WHERE login=?',$manual['login'])->fetch();
ensure(password_verify(passwordInput('Fixture-reset-password'),$reset['hash'])&&(bool)$reset['temporary'],'reset preserves owner and sets temporary password');
ensure(!query($db,'SELECT 1 FROM sessions WHERE login=?',$manual['login'])->fetchColumn(),'reset invalidates sessions');
accountAdmin($db,(object)['action'=>'access','login'=>$manualLogin,'active'=>false]);
ensure($responseStatus===200&&!(bool)query($db,'SELECT active FROM accounts WHERE login=?',$manual['login'])->fetchColumn(),'admin can disable');
accountAdmin($db,(object)['action'=>'access','login'=>$manualLogin,'active'=>true]);
ensure($responseStatus===200&&(bool)query($db,'SELECT active FROM accounts WHERE login=?',$manual['login'])->fetchColumn(),'admin can enable');
ensure((bool)query($db,'SELECT 1 FROM body_measurements WHERE owner=? AND day=?',$manual['login'],'2025-01-03')->fetchColumn(),'admin actions preserve athlete data');
accountAdmin($db,(object)['action'=>'reset','login'=>'legacy-register-qa','password'=>'Fixture-legacy-reset']);
ensure($responseStatus===200&&password_verify(passwordInput('Fixture-legacy-reset'),query($db,'SELECT hash FROM accounts WHERE login=?','legacy-register-qa')->fetchColumn()),'legacy manual account manageable');
echo "ADMIN_MANUAL_ACCOUNT_COEXISTENCE_OK\n";


// Public local signup must use the exact same reviewed documents as social signup.
$legalRoot=sys_get_temp_dir().'/lift-legal-fixture-'.bin2hex(random_bytes(6));
mkdir($legalRoot.'/legal',0700,true);
try{
    $approval=['self_registration_enabled'=>true,'external_registration_enabled'=>true,'external_registration_version'=>'local-fixture-v1','external_registration_hashes'=>[]];
    foreach(['terms','privacy','consent'] as $name){
        $file=$legalRoot.'/legal/'.$name.'.html';
        file_put_contents($file,'Synthetic fixture document '.$name);
        $approval['external_registration_hashes'][$name]=hash_file('sha256',$file);
    }
    $pilotApproval=array_replace($approval,['self_registration_enabled'=>false,'test_registration_enabled'=>true]);
    ensure(!registrationEnabled([],true)&&!registrationEnabled(['test_registration_enabled'=>'true'],true),'pilot defaults closed');
    ensure(!registrationEnabled($pilotApproval)&&registrationEnabled($pilotApproval,true),'pilot flag independent of public signup');
    ensure(publicRegistrationDocuments($pilotApproval,$legalRoot)===null,'pilot cannot open ordinary signup');
    ensure(publicRegistrationDocuments($approval,$legalRoot,true)===null,'public flag cannot open pilot signup');
    ensure(publicRegistrationDocuments($pilotApproval,$legalRoot,true)!==null,'pilot uses approved documents');
    $docs=publicRegistrationDocuments($approval,$legalRoot);
    ensure($docs!==null,'approved local documents');
    $form=(object)['login'=>'local-consent-fixture','firstName'=>'','password'=>'Fixture-local-password','confirm'=>'Fixture-local-password','terms'=>true,'privacy'=>true,'consent'=>true,'version'=>$docs['version'],'revision'=>$docs['revision']];
    $before=(int)query($db,'SELECT COUNT(*) FROM accounts')->fetchColumn();
    $bad=clone $form;$bad->consent=false;
    ensure(registerPublicAthlete($db,$bad,'192.0.2.210',$approval,$legalRoot)['status']===400,'local consent required');
    $bad=clone $form;$bad->revision=str_repeat('0',64);
    ensure(registerPublicAthlete($db,$bad,'192.0.2.210',$approval,$legalRoot)['status']===400,'local stale revision rejected');
    ensure(registerPublicAthlete($db,$form,'192.0.2.210',array_replace($approval,['self_registration_enabled'=>false]),$legalRoot)['status']===403,'local feature flag required');
    ensure((int)query($db,'SELECT COUNT(*) FROM accounts')->fetchColumn()===$before,'rejected consents create no accounts');
    $pilotForm=clone $form;$pilotForm->login='local-pilot-fixture';
    ensure(registerPublicAthlete($db,$pilotForm,'192.0.2.213',$pilotApproval,$legalRoot)['status']===403,'pilot cannot use ordinary registration');
    ensure(registerPublicAthlete($db,$pilotForm,'192.0.2.213',$approval,$legalRoot,true)['status']===403,'disabled pilot rejects registration');
    $pilotBad=clone $pilotForm;$pilotBad->consent=false;
    ensure(registerPublicAthlete($db,$pilotBad,'192.0.2.213',$pilotApproval,$legalRoot,true)['status']===400,'pilot still requires consent');
    $pilotCreated=registerPublicAthlete($db,$pilotForm,'192.0.2.213',$pilotApproval,$legalRoot,true);
    ensure($pilotCreated['status']===201,'approved pilot creates ordinary account');
    ensure(photoPolicy($db,$pilotCreated['user']['login'])['mode']==='view','pilot has no implicit server photo consent');
    $created=registerPublicAthlete($db,$form,'192.0.2.210',$approval,$legalRoot);
    ensure($created['status']===201,'approved local signup succeeds');
    $record=query($db,'SELECT provider,documents FROM external_registration_consents WHERE owner=?',$created['user']['login'])->fetch();
    ensure($record['provider']==='local'&&json_decode($record['documents'],true)['revision']===$docs['revision'],'local consent recorded atomically');
    ensure(photoPolicy($db,$created['user']['login'])['mode']==='view','ordinary consent is not photo permission');
    ensure(photoPolicy($db,$created['user']['login'])['consentStatus']==='pending'&&photoPolicy($db,$created['user']['login'],true)['consentStatus']===null,'only owner sees pending photo consent status');
    query($db,"UPDATE body_photo_access SET mode='full',share_coach=1 WHERE owner=?",$created['user']['login']);
    ensure(photoPolicy($db,$created['user']['login'])['mode']==='view'&&photoPolicy($db,$created['user']['login'],true)['mode']==='none','public photo refusal overrides ACL');
    $unsafePhotoApproval=array_replace($approval,['registration_photo_consent_mode'=>true,'registration_photo_consent_hash'=>$approval['external_registration_hashes']['consent'],'photo_consent_document_version'=>'photo-fixture-v1','photo_consent_document_hash'=>$approval['external_registration_hashes']['consent']]);
    ensure(publicRegistrationDocuments($unsafePhotoApproval,$legalRoot)===null,'ordinary consent cannot substitute for missing photo document');
    $photoFile=$legalRoot.'/legal/photo-consent.html';
    copy($legalRoot.'/legal/consent.html',$photoFile);
    ensure(publicRegistrationDocuments($unsafePhotoApproval,$legalRoot)===null,'copy of ordinary consent rejected as photo document');
    file_put_contents($photoFile,'Synthetic separately scoped server photo consent');
    $photoHash=hash_file('sha256',$photoFile);
    $photoApproval=array_replace($approval,['registration_photo_consent_mode'=>true,'registration_photo_consent_hash'=>$photoHash,'photo_consent_document_version'=>'photo-fixture-v1','photo_consent_document_hash'=>$photoHash]);
    $photoDocs=publicRegistrationDocuments($photoApproval,$legalRoot);
    ensure($photoDocs!==null&&$photoDocs['paths']['consent']==='/legal/photo-consent.html'&&$photoDocs['hashes']['consent']===$photoHash,'photo signup uses dedicated document');
    $photoOnly=approvedPhotoConsentDocument($photoApproval,$legalRoot);
    ensure($photoOnly!==null,'dedicated document approved');
    // The guarded auth schema fixture already installed the additive event ledger.
    ensure(photoConsentTable($db),'photo consent event ledger available in fixture');
    $manage=array_replace($photoApproval,['photo_consent_management_enabled'=>true,'external_registration_enabled'=>false,'registration_photo_consent_mode'=>false]);
    ensure(!photoConsentSettingsState($db,$created['user'],array_replace($unsafePhotoApproval,['photo_consent_management_enabled'=>true]),$legalRoot)['canGrant'],'general approval cannot grant server photo access');
    $settingsState=photoConsentSettingsState($db,$created['user'],$manage,$legalRoot);
    ensure($settingsState['canGrant']&&$settingsState['documents']['path']==='/legal/photo-consent.html','previous refusal can be changed using the dedicated photo document');
    $cipherConfig=['photo_cipher_mode'=>'write','photo_cipher_active_key'=>'fixture','photo_cipher_keys'=>['fixture'=>base64_encode(random_bytes(32))]];
    PhotoStorageCipher::configure($cipherConfig);
    require_once __DIR__.'/photo-encryption-migration.php';
    foreach([true,false] as $choice){
        $newForm=clone $form;$newForm->login=$choice?'local-photo-allow':'local-photo-deny';$newForm->revision=$photoDocs['revision'];$newForm->consent=$choice;
        $result=registerPublicAthlete($db,$newForm,$choice?'192.0.2.211':'192.0.2.212',$photoApproval,$legalRoot);
        ensure($result['status']===201,'photo choice does not prevent signup');
        $newOwner=$result['user']['login'];
        ensure(photoPolicy($db,$newOwner)['mode']===($choice?'full':'view'),'photo choice controls owner upload');
        ensure(photoPolicy($db,$newOwner,true)['mode']==='none','no coach access by default');
        require_once __DIR__.'/../lift-diary-private/body-drafts.php';
        require_once __DIR__.'/../lift-diary-private/body-photo-transfer.php';
        $image='UklGRhwAAABXRUJQVlA4TA8AAAAvD8ADAAcQ/Y/+ByKi/wEA';
        $otherImage='UklGRhwAAABXRUJQVlA4TA8AAAAvD8ADAAcQ0f/+ByKi/wEA';
        $payload=(object)['action'=>'upload','owner'=>$newOwner,'day'=>'2025-01-03','pose'=>'front','data'=>$image];
        $fake=clone $payload;$fake->owner=$owner;
        rejectsYandex(fn()=>photoTransfer($db,$result['user'],$fake),'transfer rejects other owner');
        if($choice){
            $written=photoTransfer($db,$result['user'],$payload);
            ensure(!$written['existing']&&$written['sha256']===hash('sha256',base64_decode($image)),'photo transfer stores verified image');
            $cipherRow=query($db,'SELECT content,bytes FROM body_photos WHERE owner=? AND day=? AND pose=?',$newOwner,$payload->day,$payload->pose)->fetch();
            ensure(str_starts_with($cipherRow['content'],PHOTO_CIPHER_MAGIC)&&(int)$cipherRow['bytes']===strlen($cipherRow['content']),'transfer persists encrypted bytes and charges actual quota');
            ensure(PhotoStorageCipher::open($cipherRow['content'],$newOwner,$payload->day,$payload->pose,'saved')===base64_decode($image),'saved photo decrypts under owner context');
            ensure(photoTransfer($db,$result['user'],$payload)['existing'],'identical transfer is idempotent');
            $conflict=clone $payload;$conflict->data=$otherImage;
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$conflict),'different image cannot overwrite');
            $download=clone $payload;$download->action='download';unset($download->data);
            $read=photoTransfer($db,$result['user'],$download);
            ensure($read['data']===$image&&$read['sha256']===$written['sha256'],'original preserved after conflict');
            $move=(object)['action'=>'move-local','owner'=>$newOwner,'confirmed'=>true,'manifest'=>[(object)['day'=>$payload->day,'pose'=>$payload->pose,'sha256'=>$written['sha256']]]];
            $badMove=clone $move;$badMove->manifest=[];
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$badMove),'incomplete manifest blocks deletion');
            $badMove=clone $move;$badMove->manifest=[(object)['day'=>$payload->day,'pose'=>$payload->pose,'sha256'=>str_repeat('0',64)]];
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$badMove),'changed hash blocks deletion');
            $draftDay='2025-01-04';
            query($db,'INSERT INTO body_drafts(owner,day,data,photo_data,photo_epoch) VALUES(?,?,?,?,?)',$newOwner,$draftDay,encodeJson(['values'=>(object)[],'comment'=>'','baseRevision'=>0]),encodeJson(['side'=>$image]),photoPolicy($db,$newOwner)['epoch']);
            // Rehearse on real legacy-shaped rows without touching any other account.
            query($db,'UPDATE body_photos SET content=?,bytes=? WHERE owner=? AND day=? AND pose=?',base64_decode($image),strlen(base64_decode($image)),$newOwner,$payload->day,$payload->pose);
            $draftBefore=query($db,'SELECT data,revision,photo_epoch,updated,photo_data FROM body_drafts WHERE owner=? AND day=?',$newOwner,$draftDay)->fetch();
            $preview=photoMigrationRehearse($db,$cipherConfig,$newOwner);
            ensure($preview['saved']===1&&$preview['drafts']===1,'migration preview counts legacy rows');
            ensure(query($db,'SELECT content FROM body_photos WHERE owner=? AND day=? AND pose=?',$newOwner,$payload->day,$payload->pose)->fetchColumn()===base64_decode($image),'preview does not write');
            query($db,'UPDATE body_drafts SET photo_data=? WHERE owner=? AND day=?',encodeJson(['side'=>'invalid']),$newOwner,$draftDay);
            try{photoMigrationRehearse($db,$cipherConfig,$newOwner,true);throw new LogicException('Corrupt draft accepted');}catch(RuntimeException $expected){}
            ensure(query($db,'SELECT content FROM body_photos WHERE owner=? AND day=? AND pose=?',$newOwner,$payload->day,$payload->pose)->fetchColumn()===base64_decode($image),'invalid draft rolls back saved photo migration');
            query($db,'UPDATE body_drafts SET photo_data=?,updated=? WHERE owner=? AND day=?',$draftBefore['photo_data'],$draftBefore['updated'],$newOwner,$draftDay);
            $applied=photoMigrationRehearse($db,$cipherConfig,$newOwner,true);
            ensure($applied['saved']===1&&$applied['drafts']===1,'legacy saved and draft encrypted');
            $again=photoMigrationRehearse($db,$cipherConfig,$newOwner,true);
            ensure($again['saved']===0&&$again['drafts']===0&&$again['alreadyEncrypted']===2,'migration is idempotent');
            $draftAfter=query($db,'SELECT data,revision,photo_epoch,updated,photo_data FROM body_drafts WHERE owner=? AND day=?',$newOwner,$draftDay)->fetch();
            foreach(['data','revision','photo_epoch','updated'] as $field)ensure($draftBefore[$field]===$draftAfter[$field],'migration preserves draft metadata');
            ensure(photoStoredDraftRead($draftAfter['photo_data'],$newOwner,$draftDay)->side===$image,'encrypted draft restores identical image');
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$move),'unresolved draft blocks move');
            ensure(photoTransfer($db,$result['user'],$download)['data']===$image,'failed moves preserve original');
            query($db,'DELETE FROM body_drafts WHERE owner=? AND day=?',$newOwner,$draftDay);
            query($db,'UPDATE body_photo_access SET share_coach=1 WHERE owner=?',$newOwner);
            $moved=photoTransfer($db,$result['user'],$move);
            ensure($moved['removed']===1&&$moved['storageMode']==='local','confirmed full move removes verified active copies');
            ensure(!query($db,'SELECT 1 FROM body_photos WHERE owner=?',$newOwner)->fetchColumn(),'server copies removed');
            ensure((bool)query($db,'SELECT 1 FROM body_measurements WHERE owner=? AND day=?',$newOwner,$payload->day)->fetchColumn(),'measurements retained');
            ensure(photoPolicy($db,$newOwner)['mode']==='view'&&photoPolicy($db,$newOwner,true)['mode']==='none'&&!photoPolicy($db,$newOwner)['shareCoach'],'local choice blocks upload and trainer access');
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$payload),'local storage blocks re-upload');
            $resume=(object)['action'=>'resume-server','owner'=>$newOwner,'confirmed'=>true];
            ensure(photoTransfer($db,$result['user'],$resume)['storageMode']==='server','explicit resume works');
            ensure(photoPolicy($db,$newOwner)['mode']==='full'&&photoPolicy($db,$newOwner,true)['mode']==='none','resume does not restore trainer sharing');
            photoTransfer($db,$result['user'],$payload);
            query($db,'INSERT INTO body_drafts(owner,day,data,photo_data,photo_epoch) VALUES(?,?,?,?,?)',$newOwner,$draftDay,encodeJson(['values'=>(object)['weight'=>'80'],'comment'=>'fixture','baseRevision'=>0]),encodeJson(['side'=>$image]),photoPolicy($db,$newOwner)['epoch']);
            $original=query($db,'SELECT documents FROM external_registration_consents WHERE owner=?',$newOwner)->fetchColumn();
            $withdraw=(object)['action'=>'withdraw-photo-consent','confirmed'=>true];
            photoConsentSettingsChange($db,$result['user'],$withdraw,$manage,$legalRoot);
            ensure(photoConsentState($db,$newOwner)['status']==='withdrawn'&&photoPolicy($db,$newOwner)['mode']==='view','withdrawal blocks uploads');
            ensure(!query($db,'SELECT 1 FROM body_photos WHERE owner=?',$newOwner)->fetchColumn(),'withdrawal removes active server photos');
            $retained=query($db,'SELECT data,photo_data FROM body_drafts WHERE owner=? AND day=?',$newOwner,$draftDay)->fetch();
            ensure($retained&&$retained['photo_data']===null&&json_decode($retained['data'],true)['values']['weight']==='80','draft measurements retained');
            ensure(query($db,'SELECT documents FROM external_registration_consents WHERE owner=?',$newOwner)->fetchColumn()===$original,'original registration evidence immutable');
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$payload),'withdrawal blocks transfer');
            $grant=(object)['action'=>'grant-photo-consent','confirmed'=>true,'version'=>$photoOnly['version'],'revision'=>$photoOnly['revision']];
            $stale=clone $grant;$stale->revision=str_repeat('0',64);
            rejectsYandex(fn()=>photoConsentSettingsChange($db,$result['user'],$stale,$manage,$legalRoot),'stale document refused');
            photoConsentSettingsChange($db,$result['user'],$grant,$manage,$legalRoot);
            ensure(photoConsentState($db,$newOwner)['status']==='granted'&&photoPolicy($db,$newOwner)['mode']==='full','fresh grant restores entitled server use');
            ensure(photoPolicy($db,$newOwner,true)['mode']==='none','new grant does not restore coach access');
            ensure(count(photoConsentSettingsState($db,$result['user'],$manage,$legalRoot)['history'])===5,'append-only grant, move, resume, withdrawal and grant history');
        }else{
            rejectsYandex(fn()=>photoTransfer($db,$result['user'],$payload),'photo transfer refuses missing scoped consent');
            ensure(!query($db,'SELECT 1 FROM body_photos WHERE owner=?',$newOwner)->fetchColumn(),'refused upload leaves no photo');
            $grant=(object)['action'=>'grant-photo-consent','confirmed'=>true,'version'=>$photoOnly['version'],'revision'=>$photoOnly['revision']];
            photoConsentSettingsChange($db,$result['user'],$grant,$manage,$legalRoot);
            ensure(photoPolicy($db,$newOwner)['mode']==='full','optional initial refusal does not prevent later grant');
            query($db,"UPDATE body_photo_access SET mode='none' WHERE owner=?",$newOwner);
            ensure(photoPolicy($db,$newOwner)['mode']==='none','admin restriction still overrides grant');
        }
    }
    file_put_contents($legalRoot.'/legal/terms.html','Unapproved revision');
    ensure(registerPublicAthlete($db,$form,'192.0.2.210',$approval,$legalRoot)['status']===403,'changed legal documents disable public signup');
}finally{
    PhotoStorageCipher::configure([]);
    foreach(['terms','privacy','consent','photo-consent'] as $name)if(is_file($legalRoot.'/legal/'.$name.'.html'))unlink($legalRoot.'/legal/'.$name.'.html');
    rmdir($legalRoot.'/legal');rmdir($legalRoot);
}
echo "PUBLIC_LOCAL_REGISTRATION_CONSENT_GATE_OK\n";
