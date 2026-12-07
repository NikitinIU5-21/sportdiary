<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit;
require_once __DIR__.'/api.php';
$config=pushConfigured();if(!$config){fwrite(STDERR,"Push not configured\n");exit(2);}
require __DIR__.'/vendor/autoload.php';
$lock=fopen(__DIR__.'/.push-cron.lock','c');if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))exit;
$db=connectDatabase(require __DIR__.'/config.php');
$clock=new DateTimeImmutable('now',new DateTimeZone('Europe/Moscow'));
$today=$clock->format('Y-m-d');$yesterday=$clock->modify('-1 day')->format('Y-m-d');$time=$clock->format('H:i');
function duePlan(array $p,string $date): bool {
 if($date<$p['date'])return false;
 if(empty($p['recurrence']))return $date===$p['date'];
 $r=$p['recurrence'];if($date>$r['until'])return false;
 $a=new DateTimeImmutable($p['date']);$b=new DateTimeImmutable($date);$days=(int)$a->diff($b)->format('%a');$interval=(int)$r['interval'];
 if($interval<1)return false;
 if($r['frequency']==='daily')return $days%$interval===0;
 $weekday=(int)$b->format('N')-1;$first=(int)$a->format('N')-1;
 return intdiv($days+$first,7)%$interval===0&&in_array($weekday,$r['weekdays']??[$first],true);
}
function quietNow(array $s,string $time): bool {
 if(!$s['quiet'])return false;$a=$s['quietStart'];$b=$s['quietEnd'];
 return $a===$b||($a<$b?$time>=$a&&$time<$b:$time>=$a||$time<$b);
}
$push=new Minishlink\WebPush\WebPush(['VAPID'=>$config],['TTL'=>300,'urgency'=>'normal']);
foreach(query($db,'SELECT a.login,p.settings FROM accounts a JOIN push_settings p ON p.owner=a.login WHERE a.active=1 AND a.temporary=0')->fetchAll() as $row){
 $id=$row['login'];$s=pushClean(json_decode($row['settings']));if(!$s||!$s['enabled']||quietNow($s,$time))continue;
 $subscriptions=query($db,'SELECT endpoint_hash,subscription FROM push_subscriptions WHERE owner=?',$id)->fetchAll();if(!$subscriptions)continue;
 $events=[];$records=query($db,'SELECT kind,data FROM records WHERE owner=? AND deleted=0 AND kind IN (?,?)',$id,'plan','workout')->fetchAll();
 $done=[];$plans=[];$workouts=[];
 foreach($records as $r){$v=json_decode($r['data'],true);if($r['kind']==='plan')$plans[]=$v;else{$workouts[]=$v;if(isset($v['planId'],$v['planDate']))$done[$v['planId'].'|'.$v['planDate']]=true;}}
 foreach($plans as $p){
 if($s['upcoming']&&$time>=$s['reminderTime']&&duePlan($p,$today)&&!isset($done[$p['id'].'|'.$today]))$events['upcoming:'.$p['id'].':'.$today]='Сегодня запланирована тренировка.';
 if($s['missed']&&duePlan($p,$yesterday)&&!isset($done[$p['id'].'|'.$yesterday]))$events['missed:'.$p['id'].':'.$yesterday]='Вчерашняя тренировка не отмечена выполненной.';
 }
 if($s['assigned']||$s['changes']||$s['comments'])foreach(query($db,'SELECT id,kind,record_id,action FROM coach_audit WHERE athlete=? AND at_ms>=? ORDER BY id DESC LIMIT 50',$id,nowMs()-86400000)->fetchAll() as $a){
 $isNew=$a['action']==='create'&&$a['kind']==='plan';$isChange=$a['action']==='edit'||$a['action']==='delete';
 if(($isNew&&$s['assigned'])||($isChange&&$s['changes']))$events['coach:'.$a['id']]=$isNew?'Тренер назначил тренировку.':'Тренер изменил запись в дневнике.';
 if($s['comments']&&$a['action']!=='delete'){ $data=query($db,'SELECT data FROM records WHERE owner=? AND kind=? AND id=? AND deleted=0',$id,$a['kind'],$a['record_id'])->fetchColumn();if($data&&!empty(json_decode($data,true)['coachNote']))$events['comment:'.$a['id']]='В дневнике есть комментарий тренера.';}
 }
 if($s['measurements']){$raw=query($db,'SELECT data FROM body_profiles WHERE owner=?',$id)->fetchColumn();$p=$raw?json_decode($raw,true):null;$days=(int)($p['reminder']??0);if($days>0){$last=query($db,'SELECT MAX(day) FROM body_measurements WHERE owner=?',$id)->fetchColumn();if(!$last||$last<=$clock->modify('-'.$days.' days')->format('Y-m-d'))$events['measurement:'.$today]='Пора обновить замеры тела.';}}
 if($s['achievements']){
 $ws=array_values(array_filter($workouts,fn($w)=>$w['date']<=$today));usort($ws,fn($a,$b)=>[$a['date'],$a['createdAt']??'',$a['id']]<=>[$b['date'],$b['createdAt']??'',$b['id']]);
 $thresholds=achievementSettings($db)['thresholds'];foreach(['levels','count'] as $type)foreach($thresholds[$type] as $n)if($n>0&&isset($ws[$n-1])&&$ws[$n-1]['date']===$today)$events['achievement:'.$type.':'.$n.':'.$today]='В дневнике открыт новый уровень или медаль.';
 }
 foreach($subscriptions as $sub)foreach($events as $key=>$message){
  $event=hash('sha256',$sub['endpoint_hash'].'|'.$key);
  if(query($db,'SELECT 1 FROM push_events WHERE owner=? AND event_key=?',$id,$event)->fetchColumn())continue;
  if(!pushSettings($db,$id)['enabled']||!query($db,'SELECT 1 FROM push_subscriptions WHERE owner=? AND endpoint_hash=?',$id,$sub['endpoint_hash'])->fetchColumn())continue;
  try{$data=json_decode($sub['subscription'],true);$valid=pushSubscription(json_decode($sub['subscription']));if(!$valid)continue;
   $report=$push->sendOneNotification(Minishlink\WebPush\Subscription::create($data),encodeJson(['message'=>$message,'tag'=>$event]));
   if($report->isSuccess())query($db,'INSERT IGNORE INTO push_events VALUES (?,?,?)',$id,$event,nowMs());
   elseif($report->isSubscriptionExpired())query($db,'DELETE FROM push_subscriptions WHERE owner=? AND endpoint_hash=?',$id,$sub['endpoint_hash']);
  }catch(Throwable $ex){error_log('Push delivery failed: '.$ex::class);}
 }
}
query($db,'DELETE FROM push_events WHERE created_at<?',nowMs()-30*86400000);
