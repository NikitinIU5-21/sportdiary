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
echo "8 checks passed\n";
