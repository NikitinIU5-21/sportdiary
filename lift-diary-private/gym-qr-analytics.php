<?php
declare(strict_types=1);
require_once __DIR__.'/gym-qr.php';
// Operator-approved, opt-in aggregate metrics. No persistent account attribution.
// Account-linked activation is not enabled by this release.
function gymQrAnalyticsEnabled(array $config): bool {
 return ($config['gym_qr_analytics_enabled']??true)===true;
}
function gymQrAnalyticsState(PDO $db): string {
 if(gymQrState($db)!=='ready')throw new RuntimeException('Passport schema required');
 $tables=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('gym_qr_daily','gym_qr_activation_pending')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==2||array_filter($tables,fn($e)=>$e!=='InnoDB'))throw new RuntimeException('Analytics schema partial or invalid');
 $expected=['instance_id'=>'char(32)','day'=>'date','opens'=>'bigint unsigned','signup_clicks'=>'bigint unsigned','registrations'=>'bigint unsigned','first_workouts'=>'bigint unsigned'];
 $got=[];foreach(query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_daily'")->fetchAll() as $r){
  $c=$r['COLUMN_NAME'];$got[$c]=$r['COLUMN_TYPE'];
  if($r['IS_NULLABLE']!=='NO'||($c==='instance_id'&&$r['COLLATION_NAME']!=='ascii_bin'))throw new RuntimeException('Analytics column mismatch');
 }
 ksort($expected);ksort($got);if($expected!==$got)throw new RuntimeException('Analytics columns mismatch');
 $pk=query($db,"SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_daily' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX")->fetchAll(PDO::FETCH_COLUMN);
 if($pk!==['instance_id','day'])throw new RuntimeException('Analytics primary key mismatch');
 if((int)query($db,"SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_daily' AND COLUMN_NAME='instance_id' AND REFERENCED_TABLE_NAME='gym_equipment_instances' AND REFERENCED_COLUMN_NAME='id'")->fetchColumn()!==1)throw new RuntimeException('Analytics FK mismatch');
 $columns=query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_activation_pending'")->fetchAll();
 $expected=['owner'=>'varchar(48)','instance_id'=>'char(32)','expires'=>'bigint unsigned'];$got=[];
 foreach($columns as $c){$name=$c['COLUMN_NAME'];$got[$name]=$c['COLUMN_TYPE'];if($c['IS_NULLABLE']!=='NO'||(in_array($name,['owner','instance_id'],true)&&$c['COLLATION_NAME']!=='ascii_bin'))throw new RuntimeException('Activation column mismatch');}
 ksort($expected);ksort($got);if($expected!==$got)throw new RuntimeException('Activation columns mismatch');
 $pk=query($db,"SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_activation_pending' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX")->fetchAll(PDO::FETCH_COLUMN);
 if($pk!==['owner'])throw new RuntimeException('Activation primary key mismatch');
 $links=query($db,"SELECT COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_activation_pending' AND REFERENCED_TABLE_NAME IS NOT NULL")->fetchAll(PDO::FETCH_NUM);
 $links=array_map(fn($r)=>implode(':',$r),$links);sort($links);if($links!==['instance_id:gym_equipment_instances:id','owner:accounts:login'])throw new RuntimeException('Activation FK mismatch');
 return 'ready';
}
function gymQrAnalyticsInstall(PDO $db): void {
 if(gymQrAnalyticsState($db)==='pending')foreach(explode(';',file_get_contents(__DIR__.'/gym-qr-analytics.sql')) as $sql)if(trim($sql)!=='')$db->exec($sql);
 if(gymQrAnalyticsState($db)!=='ready')throw new RuntimeException('Analytics schema not ready');
}
// Only aggregate counters; no cookie, account, IP, fingerprint, session or raw event log.
function gymQrCount(PDO $db,string $token,string $event): bool {
 $column=['open'=>'opens','signup-click'=>'signup_clicks','registration'=>'registrations'][$event]??null;
 if(!$column||!gymQrToken($token))return false;
 // Recheck the public permission in the same INSERT statement. The counter never contains the QR token.
 return query($db,"INSERT INTO gym_qr_daily(instance_id,day,$column)
 SELECT i.id,UTC_DATE(),1 FROM gym_qr_passports p JOIN gym_equipment_instances i ON i.id=p.instance_id
 JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_locations g ON g.id=e.gym_id
 JOIN gym_qr_gym_policy gp ON gp.gym_id=g.id AND gp.allowed=1 AND gp.reviewed_revision=g.revision
 JOIN gym_qr_model_policy mp ON mp.equipment_id=e.id AND mp.text_allowed=1 AND mp.reviewed_revision=e.revision AND mp.gym_policy_revision=gp.revision
 WHERE p.token=? AND p.revoked_at IS NULL AND i.archived=0 AND e.archived=0 AND g.archived=0
 ON DUPLICATE KEY UPDATE $column=gym_qr_daily.$column+1",$token)->rowCount()>0;
}
function gymQrAnalyticsReport(PDO $db,string $gymId,int $days,bool $activationEnabled=false): array {
 if(!in_array($days,[7,30,90],true)||!gymId($gymId))gymRegistryError('Некорректный период.');
 $gym=query($db,'SELECT name FROM gym_locations WHERE id=?',$gymId)->fetchColumn();
 if(!$gym)gymRegistryError('Зал не найден.',404);
 $since=gmdate('Y-m-d',time()-($days-1)*86400);
 $rows=query($db,'SELECT i.inventory_no,e.data,SUM(d.opens) AS opens,SUM(d.signup_clicks) AS clicks,SUM(d.registrations) AS registrations,SUM(d.first_workouts) AS firstWorkouts
 FROM gym_qr_daily d JOIN gym_equipment_instances i ON i.id=d.instance_id JOIN gym_equipment e ON e.id=i.equipment_id
 WHERE e.gym_id=? AND d.day>=? AND d.day<=UTC_DATE() GROUP BY i.id,i.inventory_no,e.data ORDER BY opens DESC,i.inventory_no',$gymId,$since)->fetchAll();
 $items=[];$totals=['opens'=>0,'clicks'=>0,'registrations'=>0,'firstWorkouts'=>0];
 foreach($rows as $r){$d=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);$item=['code'=>gymInventoryCode($r['inventory_no']),'name'=>$d['name']];foreach(array_keys($totals) as $k){$item[$k]=(int)$r[$k];$totals[$k]+=$item[$k];}$items[]=$item;}
 return ['gymName'=>$gym,'days'=>$days,'since'=>$since,'totals'=>$totals,'items'=>$items,'firstWorkoutAvailable'=>$activationEnabled,'registrationCoverage'=>'local-and-external-opt-in','activationHours'=>24];
}
function gymQrAnalyticsEndpoint(PDO $db,string $path,bool $post,stdClass $body,array $user=[],bool $enabled=false): void {
 header('Cache-Control: no-store, private');header('X-Robots-Tag: noindex, nofollow');
 if($path==='/api/gym/qr/analytics/admin'){
  require_once __DIR__.'/gym-club-access.php';
  if(empty($user['login'])||!empty($user['temporary'])||isset($_GET['athlete'])){fail('Недостаточно прав.',403);return;}
  if($post){fail('Метод недоступен.',405);return;}
 }elseif(!$post){fail('Метод недоступен.',405);return;}
 if(!$enabled){fail('QR-аналитика пока отключена.',503);return;}
 try{if(gymQrAnalyticsState($db)!=='ready'){fail('Аналитика пока недоступна.',503);return;}}
 catch(RuntimeException $e){fail('Аналитика пока недоступна.',503);return;}
 if($path==='/api/gym/qr/analytics/admin'){
  $days=$_GET['days']??'30';$gym=$_GET['gym']??null;
  if(!gymId($gym)||!is_string($days)||!in_array($days,['7','30','90'],true)){fail('Некорректный период или зал.');return;}
  if(!gymCanManage($db,$user,$gym)){fail('Зал не найден или нет прав.',404);return;}
  try{respond(gymQrAnalyticsReport($db,$gym,(int)$days));}catch(DomainException $e){fail($e->getMessage(),$e->getCode());}return;
 }
 $token=$body->token??null;$event=$body->event??null;
 if(($body->consent??null)!==true||!gymQrToken($token)||!in_array($event,['open','signup-click'],true)){fail('Некорректное событие.');return;}
 if(gymQrRateLimited($db,(string)($_SERVER['REMOTE_ADDR']??'unknown'))){fail('Слишком много запросов.',429);return;}
 respond(['counted'=>gymQrCount($db,$token,$event)]);
}
// Pending attribution is pseudonymous/account-linked, NOT anonymous. Never expose it
// in an admin report. Consume atomically or delete on expiry or withdrawal.
function gymQrActivationTable(PDO $db): bool {
 return (bool)query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_activation_pending'")->fetchColumn();
}
function gymQrCountRegistration(PDO $db,stdClass $body,array $user,bool $activationEnabled=false): void {
 if(($body->qrAnalyticsConsent??null)!==true||!gymQrToken($body->qrToken??null)||empty($user['login'])||!empty($user['admin'])||!empty($user['temporary']))return;
 try{
  if(gymQrAnalyticsState($db)!=='ready')return;
  transaction($db,function()use($db,$body,$user,$activationEnabled){
   // Only the account creation success path invokes this function.
   if(!gymQrCount($db,$body->qrToken,'registration'))return;
   if(!$activationEnabled||($body->qrActivationConsent??null)!==true)return;
   $instance=query($db,'SELECT instance_id FROM gym_qr_passports WHERE token=?',$body->qrToken)->fetchColumn();
   if($instance)query($db,'INSERT INTO gym_qr_activation_pending(owner,instance_id,expires) VALUES(?,?,?)',$user['login'],$instance,nowMs()+86400000);
  });
 }catch(Throwable $e){error_log('Optional QR aggregate counter unavailable');}
}
function gymQrFirstWorkout(PDO $db,array $user): bool {
 if(empty($user['login'])||!empty($user['admin'])||!empty($user['temporary']))return false;
 try{
  if(!gymQrActivationTable($db))return false;
  return transaction($db,function()use($db,$user){
   $active=query($db,'SELECT active FROM accounts WHERE login=? FOR UPDATE',$user['login'])->fetchColumn();
   $r=query($db,'SELECT instance_id,expires FROM gym_qr_activation_pending WHERE owner=? FOR UPDATE',$user['login'])->fetch();
   if(!$r)return false;
   query($db,'DELETE FROM gym_qr_activation_pending WHERE owner=?',$user['login']);
   if(!$active||(int)$r['expires']<=nowMs())return false;
   query($db,'INSERT INTO gym_qr_daily(instance_id,day,first_workouts) VALUES(?,UTC_DATE(),1) ON DUPLICATE KEY UPDATE first_workouts=first_workouts+1',$r['instance_id']);
   return true;
  });
 }catch(Throwable $e){error_log('Optional QR activation counter unavailable');return false;}
}
function gymQrActivationEndpoint(PDO $db,array $user,bool $post,stdClass $body): void {
 header('Cache-Control: no-store, private');
 if(!empty($user['temporary'])||isset($_GET['athlete'])){fail('Недостаточно прав.',403);return;}
 if(!gymQrActivationTable($db)){respond(['pending'=>false]);return;}
 if($post){
  if(get_object_vars($body)!==['action'=>'withdraw']){fail('Некорректный запрос.');return;}
  query($db,'DELETE FROM gym_qr_activation_pending WHERE owner=?',$user['login']);respond(['pending'=>false]);return;
 }
 $pending=(bool)query($db,'SELECT 1 FROM gym_qr_activation_pending WHERE owner=? AND expires>?',$user['login'],nowMs())->fetchColumn();
 respond(['pending'=>$pending]);
}
