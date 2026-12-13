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
