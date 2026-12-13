<?php
declare(strict_types=1);
require_once __DIR__.'/smart-hints.php';
// Separate account-scoped onboarding document, version 1. No diary writes.
function onboardingDefaults(bool $new = false): array {
    return ['version'=>1,'revision'=>0,'welcome'=>$new?'pending':'legacy',
        'settings'=>['intro'=>true,'contextual'=>true,'mascot'=>true],
        'tours'=>[],'hints'=>smartHintNormalize(null)];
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
    $state['hints']=smartHintNormalize($state['hints']??null);
    return $state;
}
// Tutorial draft is never passed to record validation or diary storage.
function onboardingDraft(mixed $raw, string $step): ?array {
    if (!$raw instanceof stdClass || ($raw->version??null)!==1 || ($raw->mode??null)!=='tutorial') return null;
    $stage=$raw->stage??null;$steps=onboardingSteps()['main'];
    if (!is_int($stage)||$stage<0||$stage>7||$steps[$stage]!==$step) return null;
    $out=['version'=>1,'mode'=>'tutorial','stage'=>$stage,'workout'=>null,'rest'=>null];
    if ($stage>=1) {
        $w=$raw->workout??null;
        if (!$w instanceof stdClass||($w->id??null)!=='tutorial-workout'||!is_array($w->items??null)||count($w->items)!==($stage>=3?1:0)) return null;
        $out['workout']=['id'=>'tutorial-workout','name'=>'Учебная тренировка','items'=>[],'finished'=>$stage>=7];
        if ($stage>=3) {
            $i=$w->items[0];
            if (!$i instanceof stdClass||($i->tracking??null)!=='strength'||!is_string($i->id??null)||trim($i->id)===''||strlen($i->id)>640||!is_string($i->name??null)||trim($i->name)===''||strlen($i->name)>800||!is_array($i->sets??null)||count($i->sets)!==($stage>=5?2:($stage>=4?1:0))) return null;
            $sets=[];
            foreach($i->sets as $s){
                if(!$s instanceof stdClass) return null;
                $kg=$s->kg??null;$reps=$s->reps??null;
                if((!is_int($kg)&&!is_float($kg))||!is_finite((float)$kg)||$kg<0||$kg>1000||!is_int($reps)||$reps<1||$reps>1000)return null;
                $sets[]=['kg'=>$kg,'reps'=>$reps,'completed'=>true];
            }
            $out['workout']['items'][]=['id'=>$i->id,'name'=>$i->name,'tracking'=>'strength','sets'=>$sets];
        }
    }
    if($stage>=6){
        $r=$raw->rest??null;$at=$r instanceof stdClass?($r->startedAt??null):null;
        if((!is_int($at)&&!is_float($at))||!is_finite((float)$at)||$at<0||$at>9007199254740991||($r->durationSeconds??null)!==90)return null;
        $out['rest']=['startedAt'=>$at,'durationSeconds'=>90];
    }
    return $out;
}
function onboardingEventNames(): array {return ['start','resume','step_view','step_complete','paused','skipped','complete'];}
function onboardingEventCounts(mixed $events,array $steps): ?array {
    if (!$events instanceof stdClass) return null;
    $out=[];
    foreach(get_object_vars($events) as $step=>$counts){
        if(!in_array($step,$steps,true)||!$counts instanceof stdClass)return null;
        foreach(get_object_vars($counts) as $event=>$count){
            if(!in_array($event,onboardingEventNames(),true)||!is_int($count)||$count<1||$count>1000)return null;
            $out[$step][$event]=$count;
        }
    }
    return $out;
}

function onboardingApply(array $state, stdClass $body, ?string $hintDay=null): ?array {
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
    } elseif ($kind==='winter_theme') {
        if(!is_bool($body->enabled??null))return null;
        $state['winterTheme']=$body->enabled;
    } elseif (in_array($kind,['hint_mode','hint_claim','hint_outcome','hint_used'],true)) {
        $next=smartHintApply($state,$body,$hintDay);
        if($next===null)return null;
        $state=$next;
    } elseif ($kind==='tour') {
        $tour=$body->tour??null;$step=$body->stepId??null;$status=$body->status??null;
        $steps=onboardingSteps();
        if (!is_string($tour)||!isset($steps[$tour])||!in_array($step,$steps[$tour],true)||
            !in_array($status,['in_progress','completed','skipped'],true)) return null;
        if ($status==='completed'&&$step!==end($steps[$tour])) return null;
        $entry=['status'=>$status,'stepId'=>$step];
        if($tour==='main'&&$status==='in_progress'){
            $draft=onboardingDraft($body->draft??null,$step);
            if($draft===null)return null;
            $entry['draft']=$draft;
        }
        // Operation ID and aggregate event counts are optional for older clients.
        if(isset($body->op)){
            if(!is_string($body->op)||!preg_match('/^[a-z0-9-]{16,80}$/D',$body->op))return null;
            $events=onboardingEventCounts($body->events??null,$steps[$tour]);
            if($events===null)return null;
            $previous=$state['tours'][$tour]['op']??null;
            if($previous===$body->op)return $state;
            $timing=$body->timing??new stdClass();
            if(!$timing instanceof stdClass)return null;
            foreach(get_object_vars($timing) as $timedStep=>$sample){
                if(!in_array($timedStep,$steps[$tour],true)||!$sample instanceof stdClass)return null;
                $n=$sample->samples??null;$ms=$sample->totalMs??null;
                if(!is_int($n)||$n<1||$n>1000||!is_int($ms)||$ms<0||$ms>$n*1800000||$n>($events[$timedStep]['step_complete']??0))return null;
                $previousTiming=$state['timing'][$tour][$timedStep]??['samples'=>0,'totalMs'=>0];
                if($previousTiming['samples']+$n<=1000000000){
                    $state['timing'][$tour][$timedStep]=['samples'=>$previousTiming['samples']+$n,'totalMs'=>$previousTiming['totalMs']+$ms];
                }
            }
            $entry['op']=$body->op;
            foreach($events as $eventStep=>$counts)foreach($counts as $event=>$count){
                $old=(int)($state['analytics'][$tour][$eventStep][$event]??0);
                $state['analytics'][$tour][$eventStep][$event]=min(1000000000,$old+$count);
            }
        }
        $state['tours'][$tour]=$entry;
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
        if(($body->kind??null)==='tour'&&is_string($body->tour??null)&&is_string($body->op??null)&&($state['tours'][$body->tour]['op']??null)===$body->op)return ['onboarding'=>$state];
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


// Aggregate report; neither owner IDs nor tutorial drafts are returned.
function onboardingAggregate(iterable $documents): array {
    $out=['version'=>1,'accountsWithState'=>0,'tours'=>[]];
    foreach(onboardingSteps() as $tour=>$steps){
        $out['tours'][$tour]=['started'=>0,'completed'=>0,'skipped'=>0,'inProgress'=>0,'steps'=>[]];
        foreach($steps as $step)$out['tours'][$tour]['steps'][$step]=['viewedAccounts'=>0,'completedAccounts'=>0,'timedSamples'=>0,'totalElapsedMs'=>0];
    }
    foreach($documents as $raw){
        $state=onboardingRead($raw);
        $out['accountsWithState']++;
        foreach(onboardingSteps() as $tour=>$steps){
            $entry=$state['tours'][$tour]??[];
            $events=$state['analytics'][$tour]??[];
            $status=$entry['status']??null;
            $started=in_array($status,['in_progress','completed'],true);
            foreach($steps as $step){
                $e=$events[$step]??[];
                if(($e['start']??0)>0||($e['resume']??0)>0||($e['step_view']??0)>0)$started=true;
                if(($e['step_view']??0)>0)$out['tours'][$tour]['steps'][$step]['viewedAccounts']++;
                if(($e['step_complete']??0)>0)$out['tours'][$tour]['steps'][$step]['completedAccounts']++;
                $t=$state['timing'][$tour][$step]??[];
                $out['tours'][$tour]['steps'][$step]['timedSamples']+=(int)($t['samples']??0);
                $out['tours'][$tour]['steps'][$step]['totalElapsedMs']+=(int)($t['totalMs']??0);
            }
            if($started)$out['tours'][$tour]['started']++;
            if($status==='completed')$out['tours'][$tour]['completed']++;
            if($status==='skipped')$out['tours'][$tour]['skipped']++;
            if($status==='in_progress')$out['tours'][$tour]['inProgress']++;
        }
    }
    return $out;
}
// Cohort is new accounts created with onboarding enabled. UTC calendar-day retention.
function onboardingDay(int $ms): int {return intdiv($ms,86400000);}
function onboardingActivity(array $state,int $now,bool $workout=false): array {
    if($state['welcome']==='legacy'||$now<0)return $state;
    $m=$state['cohort']??[];
    if(!isset($m['firstSeenAt'])){
        if($workout)return $state;
        $m=['firstSeenAt'=>$now,'activeDays'=>[]];
    }
    $delta=onboardingDay($now)-onboardingDay($m['firstSeenAt']);
    if(in_array($delta,[1,7,30],true))$m['activeDays']['d'.$delta]=true;
    if($workout&&!isset($m['firstWorkoutAt'])&&$now>=$m['firstSeenAt'])$m['firstWorkoutAt']=$now;
    $state['cohort']=$m;return $state;
}
// Best effort: instrumentation must never turn a valid diary request into an error.
function onboardingObserve(PDO $db,array $user,bool $workout=false): void {
    if(!empty($user['admin'])||!empty($user['temporary']))return;
    try{
        $now=nowMs();
        // Fast path: no lock on legacy accounts or already observed days.
        $raw=query($db,'SELECT onboarding_data FROM accounts WHERE login=?',$user['login'])->fetchColumn();
        $state=onboardingRead($raw);
        if(onboardingActivity($state,$now,$workout)===$state)return;
        transaction($db,function()use($db,$user,$now,$workout){
            $raw=query($db,'SELECT onboarding_data FROM accounts WHERE login=? FOR UPDATE',$user['login'])->fetchColumn();
            $state=onboardingRead($raw);$next=onboardingActivity($state,$now,$workout);
            if($next!==$state)query($db,'UPDATE accounts SET onboarding_data=? WHERE login=?',encodeJson($next),$user['login']);
        });
    }catch(Throwable $e){error_log('Onboarding activity observation failed');}
}
function onboardingMedian(array $values): ?float {
    if(!$values)return null;
    sort($values,SORT_NUMERIC);$n=count($values);$i=intdiv($n,2);
    return $n%2?(float)$values[$i]:($values[$i-1]+$values[$i])/2;
}
function onboardingCohortMetrics(iterable $documents,int $now): array {
    $out=['eligibleAccounts'=>0,'activated'=>0,'activationRate'=>null,'medianHoursToWorkout'=>null,
        'activation7'=>['eligible'=>0,'activated'=>0,'rate'=>null],
        'retention'=>['d1'=>['eligible'=>0,'active'=>0,'rate'=>null],'d7'=>['eligible'=>0,'active'=>0,'rate'=>null],'d30'=>['eligible'=>0,'active'=>0,'rate'=>null]]];
    $hours=[];
    foreach($documents as $raw){
        $state=onboardingRead($raw);$m=$state['cohort']??[];
        $first=$m['firstSeenAt']??null;
        if(!is_int($first)||$first<0||$first>$now||$state['welcome']==='legacy')continue;
        $out['eligibleAccounts']++;
        $at=$m['firstWorkoutAt']??null;
        $activated=is_int($at)&&$at>=$first&&$at<=$now;
        if($activated){$out['activated']++;$hours[]=($at-$first)/3600000;}
        if($now-$first>=7*86400000){
            $out['activation7']['eligible']++;
            if($activated&&$at-$first<=7*86400000)$out['activation7']['activated']++;
        }
        foreach([1,7,30] as $day){
            // Denominator includes only accounts whose full UTC target day has ended.
            if(onboardingDay($now)-onboardingDay($first)<=$day)continue;
            $key='d'.$day;$out['retention'][$key]['eligible']++;
            if(($m['activeDays'][$key]??false)===true)$out['retention'][$key]['active']++;
        }
    }
    if($out['eligibleAccounts'])$out['activationRate']=$out['activated']/$out['eligibleAccounts'];
    if($out['activation7']['eligible'])$out['activation7']['rate']=$out['activation7']['activated']/$out['activation7']['eligible'];
    foreach($out['retention'] as &$row)if($row['eligible'])$row['rate']=$row['active']/$row['eligible'];
    unset($row);
    $out['medianHoursToWorkout']=onboardingMedian($hours);
    return $out;
}

function onboardingReport(PDO $db,array $user): void {
    if(!$user['admin']){fail('Недостаточно прав.',403);return;}
    $rows=query($db,'SELECT onboarding_data FROM accounts WHERE onboarding_data IS NOT NULL AND admin=0');
    // Reuse a single bounded projection: discard drafts and any non-report fields.
    $documents=[];
    while(($raw=$rows->fetchColumn())!==false){
        $state=onboardingRead($raw);
        foreach($state['tours'] as &$entry)unset($entry['draft']);unset($entry);
        $documents[]=encodeJson($state);
    }
    $now=nowMs();$report=onboardingAggregate($documents);
    $report['cohort']=onboardingCohortMetrics($documents,$now);
    $report['smartHints']=smartHintAggregate($documents);
    $report['asOf']=$now;
    respond(['report'=>$report]);
}
