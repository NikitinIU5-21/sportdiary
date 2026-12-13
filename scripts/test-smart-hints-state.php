<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/onboarding.php';
function verify(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
function hintChange(array $s,array $b,string $day='2026-12-13'):?array{
 return onboardingApply($s,(object)(['version'=>1,'revision'=>$s['revision']]+$b),$day);
}
$s=onboardingDefaults();
verify($s['hints']['mode']==='smart','default');
$a=hintChange($s,['kind'=>'hint_claim','id'=>'catalog-empty','day'=>'2099-01-01','owner'=>'other','kg'=>123]);
verify($a!==null&&$a['hints']['day']==='2026-12-13'&&$a['hints']['count']===1&&!isset($a['owner'])&&!isset($a['kg']),'server day and allowlist');
verify(hintChange($a,['kind'=>'hint_claim','id'=>'catalog-empty'],'2026-12-14')===null,'no repeated claim');
verify(onboardingApply($a,(object)['version'=>1,'revision'=>0,'kind'=>'hint_claim','id'=>'plan-map'],'2026-12-13')===null,'stale cross-device revision');
$b=hintChange($a,['kind'=>'hint_claim','id'=>'plan-map']);
verify($b['hints']['count']===2,'second slot');
verify(hintChange($b,['kind'=>'hint_claim','id'=>'template-plan'])===null,'daily cap');
verify(hintChange($b,['kind'=>'hint_claim','id'=>'template-plan'],'2026-12-12')===null,'clock rollback');
$c=hintChange($b,['kind'=>'hint_claim','id'=>'template-plan'],'2026-12-14');
verify($c['hints']['count']===1,'new day');
verify(hintChange($s,['kind'=>'hint_claim','id'=>'timer-adjust'])===null,'full only');
$full=hintChange($s,['kind'=>'hint_mode','mode'=>'full']);
verify(hintChange($full,['kind'=>'hint_claim','id'=>'timer-adjust'])!==null,'full enabled');
$off=hintChange($full,['kind'=>'hint_mode','mode'=>'off']);
verify(hintChange($off,['kind'=>'hint_claim','id'=>'plan-map'])===null,'off');
$disabled=$s;$disabled['settings']['intro']=false;
verify(hintChange($disabled,['kind'=>'hint_claim','id'=>'plan-map'])===null,'master off');
$used=hintChange($s,['kind'=>'hint_used','feature'=>'muscle-map']);
verify(hintChange($used,['kind'=>'hint_claim','id'=>'plan-map'])===null,'already used');
$dismissed=hintChange($a,['kind'=>'hint_outcome','id'=>'catalog-empty','outcome'=>'dismissed']);
verify($dismissed['hints']['seen']['catalog-empty']==='dismissed','dismiss');
verify(hintChange($s,['kind'=>'hint_outcome','id'=>'plan-map','outcome'=>'acted'])===null,'no outcome before claim');
verify(hintChange($s,['kind'=>'hint_mode','mode'=>'invalid'])===null,'bad mode');
verify(hintChange($s,['kind'=>'hint_used','feature'=>'arbitrary'])===null,'bad feature');
$old=$s;unset($old['hints']);$old['tours']['plan']=['status'=>'completed','stepId'=>'plan-load'];
$loaded=onboardingRead(json_encode($old,JSON_THROW_ON_ERROR));
verify($loaded['hints']['mode']==='smart'&&$loaded['tours']===$old['tours'],'legacy document preserves progress');
verify(smartHintNormalize(['count'=>999,'seen'=>['unknown'=>'shown']])['count']===2,'bounded');
echo "SMART_HINTS_ACCOUNT_POLICY_OK\n";

$agg=smartHintAggregate([json_encode($dismissed),json_encode($used),json_encode($off)]);
verify($agg['accounts']===3&&$agg['modes']['off']===1,'aggregate modes');
verify($agg['hints']['catalog-empty']['claimed']===1&&$agg['hints']['catalog-empty']['dismissed']===1,'aggregate outcomes');
verify($agg['hints']['plan-map']['used']===1,'aggregate feature use');
verify(!str_contains(json_encode($agg),'owner'),'no account identifiers');
echo "SMART_HINT_AGGREGATE_OK\n";
