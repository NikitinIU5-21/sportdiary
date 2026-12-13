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
