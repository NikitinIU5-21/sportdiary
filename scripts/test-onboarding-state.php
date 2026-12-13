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

$day=86400000;$first=100*$day+3600000;
$c=onboardingActivity(onboardingDefaults(true),$first);
check($c['cohort']['firstSeenAt']===$first,'cohort first seen');
check(onboardingActivity(onboardingDefaults(),$first)===onboardingDefaults(),'legacy excluded');
$c=onboardingActivity($c,$first+$day);
$c=onboardingActivity($c,$first+7*$day);
$c=onboardingActivity($c,$first+2*3600000,true);
check(onboardingActivity($c,$first+4*3600000,true)['cohort']['firstWorkoutAt']===$first+2*3600000,'first workout immutable');
$recent=onboardingActivity(onboardingDefaults(true),$first+31*$day);
$cohort=onboardingCohortMetrics([json_encode($c),json_encode($recent)],$first+32*$day);
check($cohort['eligibleAccounts']===2&&$cohort['activated']===1,'activation');
check($cohort['medianHoursToWorkout']===2.0,'median');
check($cohort['activation7']['eligible']===1&&$cohort['activation7']['activated']===1,'mature 7d');
check($cohort['retention']['d1']['eligible']===1&&$cohort['retention']['d1']['active']===1,'d1 mature');
check($cohort['retention']['d7']['active']===1&&$cohort['retention']['d30']['active']===0,'d7 d30');
check(onboardingCohortMetrics([], $first)['activationRate']===null,'empty denominator');

$timed=(object)['version'=>1,'revision'=>0,'kind'=>'tour','tour'=>'plan','stepId'=>'plan-calendar','status'=>'in_progress','op'=>'timing-test-00000001','events'=>(object)['plan-create'=>(object)['step_complete'=>1]],'timing'=>(object)['plan-create'=>(object)['samples'=>1,'totalMs'=>2400]]];
$timedState=onboardingApply(onboardingDefaults(),$timed);
check($timedState['timing']['plan']['plan-create']['totalMs']===2400,'elapsed');
$agg=onboardingAggregate([json_encode($timedState)]);
check($agg['tours']['plan']['steps']['plan-create']['timedSamples']===1,'timed report');
$timed->timing->{'plan-create'}->totalMs=1800001;
check(onboardingApply(onboardingDefaults(),$timed)===null,'elapsed cap');
$timed->timing->{'plan-create'}->totalMs=0;$timed->timing->{'plan-create'}->samples=2;
check(onboardingApply(onboardingDefaults(),$timed)===null,'sample count validation');
$winter=onboardingApply($done,(object)['version'=>1,'revision'=>$done['revision'],'kind'=>'winter_theme','enabled'=>false]);
check($winter['winterTheme']===false&&$winter['tours']===$done['tours']&&$winter['settings']===$done['settings'],'season preference independent');
check(onboardingRead(json_encode($winter))['winterTheme']===false,'season persisted');
check(onboardingApply($winter,(object)['version'=>1,'revision'=>$winter['revision'],'kind'=>'winter_theme','enabled'=>'false'])===null,'season strict boolean');
$winterLearning=onboardingApply($winter,(object)['version'=>1,'revision'=>$winter['revision'],'kind'=>'settings','settings'=>(object)['intro'=>false,'contextual'=>false,'mascot'=>false]]);
check($winterLearning['winterTheme']===false,'learning preserves opt-out');
echo "32 checks passed\n";


