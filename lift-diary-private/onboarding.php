<?php
declare(strict_types=1);
// Separate account-scoped onboarding document, version 1. No diary writes.
function onboardingDefaults(bool $new = false): array {
    return ['version'=>1,'revision'=>0,'welcome'=>$new?'pending':'legacy',
        'settings'=>['intro'=>true,'contextual'=>true,'mascot'=>true],
        'tours'=>[]];
}
function onboardingSteps(): array {
    return [
        'main'=>['create','add-exercise','choose-exercise','record-set','add-set','rest','finish','summary'],
        'plan'=>['plan-create','plan-calendar','plan-load'],
        'catalog'=>['catalog-search','catalog-filters','catalog-results','catalog-custom'],
        'history'=>['history-new','history-record'],
        'progress'=>['progress-exercise','progress-metric','progress-chart'],
        'achievements'=>['award-level','award-next','award-collection'],
        'body'=>['body-tabs','body-measure','body-progress','body-avatar'],
        'coach'=>['coach-switch','coach-filter','coach-list'],
        'templates'=>['template-new','template-list','template-generator'],
        'character'=>['character-settings','character-preview'],
    ];
}
function onboardingRead(mixed $raw): array {
    if (!is_string($raw)) return onboardingDefaults();
    $state=json_decode($raw,true);
    if (!is_array($state)||($state['version']??null)!==1||!is_int($state['revision']??null)||
        !in_array($state['welcome']??null,['legacy','pending','accepted','skipped'],true)||
        !is_array($state['settings']??null)||!is_array($state['tours']??null)) return onboardingDefaults();
    foreach (onboardingDefaults()['settings'] as $k=>$v) if (!is_bool($state['settings'][$k]??null)) return onboardingDefaults();
    return $state;
}
function onboardingApply(array $state, stdClass $body): ?array {
    if (($body->version??null)!==1||!is_int($body->revision??null)||$body->revision!==$state['revision']) return null;
    $kind=$body->kind??null;
    if ($kind==='welcome') {
        $decision=$body->decision??null;
        if (!in_array($decision,['accepted','skipped'],true)) return null;
        if ($state['welcome']==='pending') $state['welcome']=$decision;
    } elseif ($kind==='settings') {
        $s=$body->settings??null;
        if (!$s instanceof stdClass) return null;
        foreach (onboardingDefaults()['settings'] as $k=>$v) {
            if (!is_bool($s->$k??null)) return null;
            $state['settings'][$k]=$s->$k;
        }
    } elseif ($kind==='tour') {
        $tour=$body->tour??null;$step=$body->stepId??null;$status=$body->status??null;
        $steps=onboardingSteps();
        if (!is_string($tour)||!isset($steps[$tour])||!in_array($step,$steps[$tour],true)||
            !in_array($status,['in_progress','completed','skipped'],true)) return null;
        if ($status==='completed'&&$step!==end($steps[$tour])) return null;
        $state['tours'][$tour]=['status'=>$status,'stepId'=>$step];
    } else return null;
    $state['revision']++;
    return $state;
}
function onboardingEndpoint(PDO $db,array $user,bool $post,stdClass $body): void {
    // All owners come from the authenticated session, never the request body.
    // The column is supplied by the controlled migration; no runtime DDL.
    if (!$post) {
        $raw=query($db,'SELECT onboarding_data FROM accounts WHERE login=?',$user['login'])->fetchColumn();
        respond(['onboarding'=>onboardingRead($raw)]);return;
    }
    $result=transaction($db,function()use($db,$user,$body){
        $raw=query($db,'SELECT onboarding_data FROM accounts WHERE login=? FOR UPDATE',$user['login'])->fetchColumn();
        $state=onboardingRead($raw);
        if (!is_int($body->revision??null)||$body->revision!==$state['revision']) return ['conflict'=>$state];
        $next=onboardingApply($state,$body);
        if ($next===null) return ['invalid'=>true];
        query($db,'UPDATE accounts SET onboarding_data=? WHERE login=?',encodeJson($next),$user['login']);
        return ['onboarding'=>$next];
    });
    if (isset($result['conflict'])) {respond(['error'=>'Состояние обучения изменилось на другом устройстве.','onboarding'=>$result['conflict']],409);return;}
    if (isset($result['invalid'])) {fail('Некорректное состояние обучения.');return;}
    respond($result);
}
