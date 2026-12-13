<?php
declare(strict_types=1);
// Bounded account metadata; no workout or measurement data.
function smartHintCatalog(): array {
    return ['catalog-empty'=>['custom-exercise','smart'],'plan-map'=>['muscle-map','smart'],
        'template-reuse'=>['save-template','smart'],'timer-adjust'=>['timer-adjust','full'],
        'superset'=>['superset','full'],'template-plan'=>['template-plan','smart'],
        'insight-weight'=>['insight-weight','smart'],'insight-plan'=>['insight-plan','smart'],'insight-load'=>['insight-load','smart'],'insight-level'=>['insight-level','smart']];
}
function smartHintNormalize(mixed $raw): array {
    $raw=is_array($raw)?$raw:[];
    $out=['version'=>1,'mode'=>in_array($raw['mode']??null,['off','smart','full'],true)?$raw['mode']:'smart','seen'=>[],'used'=>[],'day'=>'','count'=>0];
    $seen=is_array($raw['seen']??null)?$raw['seen']:[];$used=is_array($raw['used']??null)?$raw['used']:[];
    foreach(smartHintCatalog() as $id=>[$feature,$level]){
        if(in_array($seen[$id]??null,['shown','dismissed','acted'],true))$out['seen'][$id]=$seen[$id];
        if(($used[$feature]??null)===true)$out['used'][$feature]=true;
    }
    if(is_string($raw['day']??null)&&preg_match('/^\d{4}-\d{2}-\d{2}$/D',$raw['day']))$out['day']=$raw['day'];
    if(is_int($raw['count']??null))$out['count']=max(0,min(2,$raw['count']));
    return $out;
}
function smartHintDay(): string {
    return (new DateTimeImmutable('now',new DateTimeZone('Europe/Moscow')))->format('Y-m-d');
}
function smartHintApply(array $account,stdClass $body,?string $day=null): ?array {
    $h=smartHintNormalize($account['hints']??null);$kind=$body->kind??null;$catalog=smartHintCatalog();
    if($kind==='hint_mode'){
        if(!in_array($body->mode??null,['off','smart','full'],true))return null;
        $h['mode']=$body->mode;
    }elseif($kind==='hint_claim'){
        $id=$body->id??null;$day??=smartHintDay();
        if(!is_string($id)||!isset($catalog[$id])||($account['settings']['intro']??false)!==true||$h['mode']==='off')return null;
        [$feature,$level]=$catalog[$id];
        if(($level==='full'&&$h['mode']!=='full')||isset($h['seen'][$id])||isset($h['used'][$feature])||$h['day']>$day||($h['day']===$day&&$h['count']>=2))return null;
        if($h['day']!==$day){$h['day']=$day;$h['count']=0;}
        $h['seen'][$id]='shown';$h['count']++;
    }elseif($kind==='hint_outcome'){
        $id=$body->id??null;$outcome=$body->outcome??null;
        if(!is_string($id)||!isset($catalog[$id],$h['seen'][$id])||!in_array($outcome,['dismissed','acted'],true))return null;
        if($h['seen'][$id]!=='acted')$h['seen'][$id]=$outcome;
    }elseif($kind==='hint_used'){
        $feature=$body->feature??null;
        if(!is_string($feature)||!in_array($feature,array_column($catalog,0),true))return null;
        $h['used'][$feature]=true;
    }else return null;
    $account['hints']=$h;return $account;
}

// Reservations count as claimed, not necessarily visible. No individual account data.
function smartHintAggregate(iterable $documents): array {
    $out=['accounts'=>0,'modes'=>['off'=>0,'smart'=>0,'full'=>0],'learningDisabled'=>0,'hints'=>[]];
    foreach(smartHintCatalog() as $id=>[$feature,$level])$out['hints'][$id]=['claimed'=>0,'dismissed'=>0,'acted'=>0,'used'=>0];
    foreach($documents as $raw){
        $s=onboardingRead($raw);$h=smartHintNormalize($s['hints']??null);
        $out['accounts']++;$out['modes'][$h['mode']]++;
        if(!$s['settings']['intro'])$out['learningDisabled']++;
        foreach(smartHintCatalog() as $id=>[$feature,$level]){
            $seen=$h['seen'][$id]??null;
            if($seen!==null)$out['hints'][$id]['claimed']++;
            if($seen==='dismissed')$out['hints'][$id]['dismissed']++;
            if($seen==='acted')$out['hints'][$id]['acted']++;
            if(($h['used'][$feature]??false)===true)$out['hints'][$id]['used']++;
        }
    }
    return $out;
}
