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
ensure(registerAthlete($db,$missing,'192.0.2.12')['status']===400,'name required');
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
