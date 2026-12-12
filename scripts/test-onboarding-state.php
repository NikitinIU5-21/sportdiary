<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/onboarding.php';
function check(bool $condition,string $message):void{if(!$condition)throw new RuntimeException($message);}
$s=onboardingDefaults(true);
check($s['welcome']==='pending','new');
check(onboardingDefaults()['welcome']==='legacy','legacy');
$n=onboardingApply($s,(object)['version'=>1,'revision'=>0,'kind'=>'welcome','decision'=>'accepted']);
check($n['welcome']==='accepted'&&$n['revision']===1,'welcome');
check(onboardingApply($n,(object)['version'=>1,'revision'=>0,'kind'=>'welcome','decision'=>'skipped'])===null,'stale revision');
check(onboardingApply($n,(object)['version'=>1,'revision'=>1,'kind'=>'tour','tour'=>'main','stepId'=>'create','status'=>'completed'])===null,'premature completed');
$t=onboardingApply($n,(object)['version'=>1,'revision'=>1,'kind'=>'tour','tour'=>'main','stepId'=>'summary','status'=>'completed','owner'=>'other','kg'=>123]);
check($t['tours']['main']===['status'=>'completed','stepId'=>'summary']&&!isset($t['owner']),'whitelist');
check(onboardingApply($t,(object)['version'=>1,'revision'=>2,'kind'=>'settings','settings'=>(object)['intro'=>true,'contextual'=>false,'mascot'=>'false']])===null,'strict settings');
check(onboardingRead('bad')===onboardingDefaults(),'invalid stored data');

$d=(object)['version'=>1,'mode'=>'tutorial','stage'=>3,'workout'=>(object)['id'=>'tutorial-workout','items'=>[(object)['id'=>'bench','name'=>'Жим','tracking'=>'strength','sets'=>[]]]]];
check(onboardingDraft($d,'record-set')!==null,'valid draft');
check(onboardingDraft($d,'add-set')===null,'stage mismatch');
$op=(object)['version'=>1,'revision'=>0,'kind'=>'tour','tour'=>'main','stepId'=>'record-set','status'=>'in_progress','draft'=>$d,'op'=>'operation-123456789','events'=>(object)['record-set'=>(object)['step_view'=>1]]];
$v=onboardingApply(onboardingDefaults(),$op);
check($v!==null&&$v['analytics']['main']['record-set']['step_view']===1,'event aggregate');
$bad=clone $op;$bad->events=(object)['record-set'=>(object)['weight'=>42]];
check(onboardingApply(onboardingDefaults(),$bad)===null,'reject analytics weight');
$finish=(object)['version'=>1,'revision'=>1,'kind'=>'tour','tour'=>'main','stepId'=>'summary','status'=>'completed','op'=>'operation-123456780','events'=>(object)['summary'=>(object)['complete'=>1,'step_complete'=>1]]];
$done=onboardingApply($v,$finish);
check($done!==null&&!isset($done['tours']['main']['draft']),'clear remote draft');
$r=onboardingAggregate([json_encode($done)]);
check($r['tours']['main']['completed']===1&&$r['tours']['main']['steps']['record-set']['viewedAccounts']===1,'anonymous funnel');
check(!str_contains(json_encode($r),'bench'),'no exercise details in report');
echo "15 checks passed\n";

