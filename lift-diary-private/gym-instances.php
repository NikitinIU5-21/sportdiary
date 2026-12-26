<?php
declare(strict_types=1);
require_once __DIR__.'/gym.php';

const GYM_INSTANCE_TABLES="'gym_equipment_instances','gym_qr_gym_policy','gym_qr_model_policy'";
function gymRegistryState(PDO $db): string {
 if(!gymSchemaReady($db))throw new RuntimeException('Gym catalog required');
 $tables=query($db,'SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_INSTANCE_TABLES.')')->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==3||array_filter($tables,fn($e)=>$e!=='InnoDB'))throw new RuntimeException('Partial or incompatible registry');
 $expected=[
  'gym_equipment_instances'=>['id'=>'char(32)','equipment_id'=>'varchar(64)','inventory_no'=>'bigint unsigned','batch_key'=>'char(36)','batch_pos'=>'smallint unsigned','zone'=>'varchar(100)','archived'=>'tinyint(1)','presence_confirmed'=>'tinyint(1)','revision'=>'int unsigned','created_at'=>'timestamp'],
  'gym_qr_gym_policy'=>['gym_id'=>'varchar(64)','allowed'=>'tinyint(1)','reviewed_revision'=>'int unsigned','revision'=>'int unsigned'],
  'gym_qr_model_policy'=>['equipment_id'=>'varchar(64)','text_allowed'=>'tinyint(1)','photos_allowed'=>'tinyint(1)','reviewed_revision'=>'int unsigned','gym_policy_revision'=>'int unsigned','revision'=>'int unsigned']
 ];
 $actual=[];foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_INSTANCE_TABLES.')')->fetchAll() as $r){
  $t=$r['TABLE_NAME'];$c=$r['COLUMN_NAME'];
  if($r['IS_NULLABLE']!=='NO'||(in_array($c,['id','equipment_id','gym_id','batch_key'],true)&&$r['COLLATION_NAME']!=='ascii_bin')||($c==='inventory_no'&&$r['EXTRA']!=='auto_increment'))throw new RuntimeException('Registry column contract mismatch');
  $actual[$t][$c]=$r['COLUMN_TYPE'];
 }
 $needsUpgrade=false;
 foreach($expected as $t=>$cols){
  $got=$actual[$t]??[];
  if($t==='gym_equipment_instances'&&!array_key_exists('presence_confirmed',$got)){
   $legacy=$cols;unset($legacy['presence_confirmed']);ksort($got);ksort($legacy);
   if($got!==$legacy)throw new RuntimeException('Registry column contract mismatch');
   $needsUpgrade=true;continue;
  }
  ksort($got);ksort($cols);if($got!==$cols)throw new RuntimeException('Registry column contract mismatch');
 }
 $indexes=[];foreach(query($db,'SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_INSTANCE_TABLES.') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX')->fetchAll() as $r){if((int)$r['NON_UNIQUE']===0)$indexes[$r['TABLE_NAME']][$r['INDEX_NAME']][]=$r['COLUMN_NAME'];}
 foreach(['gym_equipment_instances'=>['PRIMARY'=>['id'],'gym_instance_inventory'=>['inventory_no'],'gym_instance_batch'=>['equipment_id','batch_key','batch_pos']],'gym_qr_gym_policy'=>['PRIMARY'=>['gym_id']],'gym_qr_model_policy'=>['PRIMARY'=>['equipment_id']]] as $t=>$ix)foreach($ix as $name=>$cols)if(($indexes[$t][$name]??null)!==$cols)throw new RuntimeException('Registry unique index mismatch');
 $fk=query($db,'SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_INSTANCE_TABLES.') AND REFERENCED_TABLE_NAME IS NOT NULL')->fetchAll(PDO::FETCH_NUM);
 $links=array_map(fn($r)=>implode(':',$r),$fk);sort($links);$want=['gym_equipment_instances:equipment_id:gym_equipment:id','gym_qr_gym_policy:gym_id:gym_locations:id','gym_qr_model_policy:equipment_id:gym_equipment:id'];sort($want);
 if($links!==$want)throw new RuntimeException('Registry FK mismatch');
 return $needsUpgrade?'upgrade':'ready';
}
function gymPresenceAuditState(PDO $db): string {
 $engine=query($db,"SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_presence_audit'")->fetchColumn();
 if(!$engine)return 'pending';
 if($engine!=='InnoDB')throw new RuntimeException('Invalid presence audit engine');
 $expected=['id'=>'bigint unsigned','gym_id'=>'varchar(64)','equipment_id'=>'varchar(64)','instance_id'=>'char(32)','actor_login'=>'varchar(48)','was_confirmed'=>'tinyint(1)','is_confirmed'=>'tinyint(1)','created_at'=>'datetime(6)'];
 $actual=[];foreach(query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_presence_audit'")->fetchAll() as $r){
  $c=$r['COLUMN_NAME'];$actual[$c]=$r['COLUMN_TYPE'];
  if($r['IS_NULLABLE']!=='NO'||(in_array($c,['gym_id','equipment_id','instance_id','actor_login'],true)&&$r['COLLATION_NAME']!=='ascii_bin')||($c==='id'&&$r['EXTRA']!=='auto_increment'))throw new RuntimeException('Presence audit column mismatch');
 }
 ksort($actual);ksort($expected);if($actual!==$expected)throw new RuntimeException('Presence audit schema mismatch');
 $ix=[];foreach(query($db,"SELECT INDEX_NAME,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_presence_audit' ORDER BY INDEX_NAME,SEQ_IN_INDEX")->fetchAll() as $r)$ix[$r['INDEX_NAME']][]=$r['COLUMN_NAME'];
 foreach(['PRIMARY'=>['id'],'gym_presence_audit_instance'=>['instance_id','id'],'gym_presence_audit_club'=>['gym_id','id']] as $name=>$cols)if(($ix[$name]??null)!==$cols)throw new RuntimeException('Presence audit index mismatch');
 $fk=query($db,"SELECT COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_presence_audit' AND REFERENCED_TABLE_NAME IS NOT NULL")->fetchAll(PDO::FETCH_NUM);
 $links=array_map(fn($r)=>implode(':',$r),$fk);sort($links);$want=['equipment_id:gym_equipment:id','gym_id:gym_locations:id','instance_id:gym_equipment_instances:id'];sort($want);
 if($links!==$want)throw new RuntimeException('Presence audit FK mismatch');
 return 'ready';
}
function gymRegistryInstall(PDO $db): void {
 $state=gymRegistryState($db);
 if($state==='pending'){
  foreach(explode(';',file_get_contents(__DIR__.'/gym-instances.sql')) as $sql){if(trim($sql)!=='')$db->exec($sql);}
 }elseif($state==='upgrade'){
  $db->exec('ALTER TABLE gym_equipment_instances ADD COLUMN presence_confirmed BOOLEAN NOT NULL DEFAULT TRUE AFTER archived');
 }
 // Upgrade is complete only after both the presence column and audit table exist.
 // Re-check the registry after the additive audit migration, not between DDL steps.
 if(gymPresenceAuditState($db)==='pending'){$audit=__DIR__.'/gym-presence-audit.sql';if(!is_file($audit))throw new RuntimeException('Presence audit schema missing');$db->exec(file_get_contents($audit));}
 if(gymPresenceAuditState($db)!=='ready')throw new RuntimeException('Presence audit schema not ready');
 $postState=gymRegistryState($db);
 if($postState!=='ready')throw new RuntimeException('Registry not ready after migration (state: '.$postState.')');
}
function gymInventoryCode(int|string $number): string {return 'MSD-'.str_pad((string)$number,6,'0',STR_PAD_LEFT);}
function gymInstanceView(array $r): array {return ['id'=>$r['id'],'code'=>gymInventoryCode($r['inventory_no']),'zone'=>$r['zone'],'archived'=>(bool)$r['archived'],'confirmed'=>(bool)$r['presence_confirmed'],'revision'=>(int)$r['revision']];}
function gymRegistryUuid(mixed $v): bool {return is_string($v)&&preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D',$v)===1;}
function gymRegistryModel(PDO $db,string $id,bool $lock=false): ?array {
 // Lock parent before child, consistent with gymAdminSave. Recheck after a concurrent move.
 $gymId=query($db,'SELECT gym_id FROM gym_equipment WHERE id=?',$id)->fetchColumn();
 if(!$gymId)return null;
 $gym=query($db,'SELECT id,name,archived,revision FROM gym_locations WHERE id=?'.($lock?' FOR UPDATE':''),$gymId)->fetch();
 $model=query($db,'SELECT id,gym_id,data,archived,revision FROM gym_equipment WHERE id=?'.($lock?' FOR UPDATE':''),$id)->fetch();
 return $gym&&$model&&$model['gym_id']===$gymId?['gym'=>$gym,'model'=>$model]:null;
}
function gymRegistryPermissions(PDO $db,array $context,bool $lock=false): array {
 $g=$context['gym'];$m=$context['model'];
 $gp=query($db,'SELECT * FROM gym_qr_gym_policy WHERE gym_id=?'.($lock?' FOR UPDATE':''),$g['id'])->fetch()?:[];
 $mp=query($db,'SELECT * FROM gym_qr_model_policy WHERE equipment_id=?'.($lock?' FOR UPDATE':''),$m['id'])->fetch()?:[];
 $gymActive=!(bool)$g['archived']&&(!$gp||!empty($gp['allowed']));
 $text=$gymActive&&!(bool)$m['archived']&&(!$mp||!empty($mp['text_allowed']));
 $photos=$text&&!empty($mp['photos_allowed'])&&$gp&&(int)$gp['reviewed_revision']===(int)$g['revision']&&(int)$mp['reviewed_revision']===(int)$m['revision']&&(int)$mp['gym_policy_revision']===(int)$gp['revision'];
 return ['gym'=>['allowed'=>$gymActive,'revision'=>(int)($gp['revision']??0),'catalogRevision'=>(int)$g['revision']],
  'model'=>['textAllowed'=>$text,'photosAllowed'=>$photos,'revision'=>(int)($mp['revision']??0),'catalogRevision'=>(int)$m['revision']]];
}
function gymRegistrySnapshot(PDO $db,array $context,bool $lock=false): array {
 $m=$context['model'];$g=$context['gym'];$data=json_decode($m['data'],true,flags:JSON_THROW_ON_ERROR);
 $rows=query($db,'SELECT * FROM gym_equipment_instances WHERE equipment_id=? ORDER BY inventory_no'.($lock?' FOR UPDATE':''),$m['id'])->fetchAll();
 $active=count(array_filter($rows,fn($r)=>!$r['archived']));$confirmed=count(array_filter($rows,fn($r)=>!$r['archived']&&!empty($r['presence_confirmed'])));
 return ['equipmentId'=>$m['id'],'gymName'=>$g['name'],'quantity'=>(int)$data['quantity'],'activeCount'=>$active,'confirmedCount'=>$confirmed,'pendingCount'=>$active-$confirmed,'available'=>!$m['archived']&&!$g['archived'],'instances'=>array_map('gymInstanceView',$rows),'history'=>query($db,'SELECT id,instance_id,actor_login,was_confirmed,is_confirmed,created_at FROM gym_equipment_presence_audit WHERE equipment_id=? ORDER BY id DESC LIMIT 20',$m['id'])->fetchAll(),'permissions'=>gymRegistryPermissions($db,$context,$lock)];
}
function gymRegistryError(string $message,int $status=400): never {throw new DomainException($message,$status);}
function gymRegistryChange(PDO $db,stdClass $b,?array $user=null): array {
 $id=$b->equipmentId??null;$action=$b->action??null;
 if(!gymId($id)||!in_array($action,['create','instance','presence','presence-batch','gym-policy','model-policy'],true))gymRegistryError('Некорректный запрос.');
 return transaction($db,function()use($db,$b,$id,$action,$user){
  $ctx=gymRegistryModel($db,$id,true);if(!$ctx)gymRegistryError('Карточка не найдена или изменена.',404);
  if($user!==null&&!gymCanManage($db,$user,$ctx['gym']['id'],true))gymRegistryError('Клуб не найден или нет прав.',404);
  $g=$ctx['gym'];$m=$ctx['model'];$snap=gymRegistrySnapshot($db,$ctx,true);$available=$snap['available'];
  if($action==='create'){
   $count=$b->count??null;$key=$b->requestId??null;$zone=$b->zone??'';
   if(!is_int($count)||$count<1||$count>100||!gymRegistryUuid($key)||!gymText($zone,100))gymRegistryError('Проверь количество, зону и номер операции.');
   $old=query($db,'SELECT batch_pos FROM gym_equipment_instances WHERE equipment_id=? AND batch_key=? ORDER BY batch_pos FOR UPDATE',$id,$key)->fetchAll(PDO::FETCH_COLUMN);
   if($old){if(count($old)!==$count)gymRegistryError('Этот номер операции уже использован.',409);return $snap;}
   if(!$available||$snap['activeCount']+$count>$snap['quantity'])gymRegistryError('Количество превышает учтённое в карточке или оборудование в архиве.',409);
   for($i=1;$i<=$count;$i++)query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone) VALUES(?,?,?,?,?)',bin2hex(random_bytes(16)),$id,$key,$i,trim($zone));
  }elseif($action==='instance'){
   $instance=$b->id??null;$rev=$b->revision??null;$archived=$b->archived??null;$zone=$b->zone??null;
   if(!is_string($instance)||!preg_match('/^[0-9a-f]{32}$/D',$instance)||!is_int($rev)||$rev<1||!is_bool($archived)||!gymText($zone,100))gymRegistryError('Некорректный экземпляр.');
   $row=query($db,'SELECT archived,revision FROM gym_equipment_instances WHERE id=? AND equipment_id=? FOR UPDATE',$instance,$id)->fetch();
   if(!$row)gymRegistryError('Экземпляр не найден.',404);
   if((int)$row['revision']!==$rev)gymRegistryError('Запись уже изменена.',409);
   if(!$archived&&(!$available||($row['archived']&&$snap['activeCount']>=$snap['quantity'])))gymRegistryError('Восстановление невозможно: проверь карточку и количество.',409);
   query($db,'UPDATE gym_equipment_instances SET zone=?,archived=?,revision=revision+1 WHERE id=?',trim($zone),(int)$archived,$instance);
   if($archived&&(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports'")->fetchColumn())query($db,'UPDATE gym_qr_passports SET revoked_at=CURRENT_TIMESTAMP WHERE instance_id=? AND revoked_at IS NULL',$instance);
  }elseif($action==='presence'){
   $instance=$b->id??null;$rev=$b->revision??null;$confirmed=$b->confirmed??null;
   if(!is_string($instance)||!preg_match('/^[0-9a-f]{32}$/D',$instance)||!is_int($rev)||$rev<1||!is_bool($confirmed))gymRegistryError('Некорректное подтверждение наличия.');
   $row=query($db,'SELECT archived,presence_confirmed,revision FROM gym_equipment_instances WHERE id=? AND equipment_id=? FOR UPDATE',$instance,$id)->fetch();
   if(!$row)gymRegistryError('Экземпляр не найден.',404);
   if((int)$row['revision']!==$rev)gymRegistryError('Запись уже изменена.',409);
   if($row['archived']||!$available)gymRegistryError('Архивный или недоступный экземпляр нельзя менять.',409);
   if((bool)$row['presence_confirmed']!==$confirmed){query($db,'UPDATE gym_equipment_instances SET presence_confirmed=?,revision=revision+1 WHERE id=?',(int)$confirmed,$instance);if($user!==null)query($db,'INSERT INTO gym_equipment_presence_audit(gym_id,equipment_id,instance_id,actor_login,was_confirmed,is_confirmed,created_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))',$g['id'],$id,$instance,$user['login'],(int)$row['presence_confirmed'],(int)$confirmed);}
  }elseif($action==='presence-batch'){
   $changes=$b->changes??null;
   if(!is_array($changes)||count($changes)<1||count($changes)>100)gymRegistryError('Выбери от 1 до 100 экземпляров.');
   $seen=[];$rows=[];
   foreach($changes as $change){
    if(!is_object($change)||!is_string($change->id??null)||!preg_match('/^[0-9a-f]{32}$/D',$change->id)||!is_int($change->revision??null)||$change->revision<1||!is_bool($change->confirmed??null)||isset($seen[$change->id]))gymRegistryError('Некорректный список экземпляров.');
    $seen[$change->id]=true;
   }
   $ids=array_keys($seen);sort($ids,SORT_STRING);
   foreach($ids as $instance){
    $row=query($db,'SELECT archived,presence_confirmed,revision FROM gym_equipment_instances WHERE id=? AND equipment_id=? FOR UPDATE',$instance,$id)->fetch();
    if(!$row)gymRegistryError('Один из экземпляров не найден.',404);
    $change=null;foreach($changes as $candidate)if($candidate->id===$instance){$change=$candidate;break;}
    if((int)$row['revision']!==$change->revision)gymRegistryError('Список изменился. Обнови оборудование и повтори операцию.',409);
    if($row['archived']||!$available)gymRegistryError('Архивный или недоступный экземпляр нельзя менять.',409);
    $rows[]=[$instance,$row,(bool)$change->confirmed];
   }
   foreach($rows as [$instance,$row,$confirmed])if((bool)$row['presence_confirmed']!==$confirmed){query($db,'UPDATE gym_equipment_instances SET presence_confirmed=?,revision=revision+1 WHERE id=?',(int)$confirmed,$instance);if($user!==null)query($db,'INSERT INTO gym_equipment_presence_audit(gym_id,equipment_id,instance_id,actor_login,was_confirmed,is_confirmed,created_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))',$g['id'],$id,$instance,$user['login'],(int)$row['presence_confirmed'],(int)$confirmed);}
  }else{
   $rev=$b->revision??null;$catalogRev=$b->catalogRevision??null;
   if(!is_int($rev)||$rev<0||!is_int($catalogRev))gymRegistryError('Некорректная версия.');
   if($action==='gym-policy'){
    $allowed=$b->allowed??null;if(!is_bool($allowed))gymRegistryError('Некорректное разрешение.');
    $old=$snap['permissions']['gym'];
    if($rev!==$old['revision']||$catalogRev!==$old['catalogRevision'])gymRegistryError('Разрешение или карточка изменены.',409);
    if($allowed&&($g['archived']||($b->confirmed??null)!==true))gymRegistryError('Подтверди разрешение владельца зала.');
    if($rev===0)query($db,'INSERT INTO gym_qr_gym_policy(gym_id,allowed,reviewed_revision) VALUES(?,?,?)',$g['id'],(int)$allowed,$catalogRev);
    else query($db,'UPDATE gym_qr_gym_policy SET allowed=?,reviewed_revision=?,revision=revision+1 WHERE gym_id=?',(int)$allowed,$catalogRev,$g['id']);
   }else{
    $text=$b->textAllowed??null;$photos=$b->photosAllowed??null;$old=$snap['permissions']['model'];$gp=$snap['permissions']['gym'];
    if(!is_bool($text)||!is_bool($photos)||($photos&&!$text))gymRegistryError('Некорректные разрешения материалов.');
    if($rev!==$old['revision']||$catalogRev!==$old['catalogRevision']||($b->gymPolicyRevision??null)!==$gp['revision'])gymRegistryError('Разрешение или карточка изменены.',409);
    if($text&&(!$available||!$gp['allowed']||(($photos||!$old['textAllowed'])&&($b->confirmed??null)!==true)))gymRegistryError('Сначала подтверди разрешение зала и материалов.');
    if($rev===0)query($db,'INSERT INTO gym_qr_model_policy(equipment_id,text_allowed,photos_allowed,reviewed_revision,gym_policy_revision) VALUES(?,?,?,?,?)',$id,(int)$text,(int)$photos,$catalogRev,$gp['revision']);
    else query($db,'UPDATE gym_qr_model_policy SET text_allowed=?,photos_allowed=?,reviewed_revision=?,gym_policy_revision=?,revision=revision+1 WHERE equipment_id=?',(int)$text,(int)$photos,$catalogRev,$gp['revision'],$id);
   }
  }
  return gymRegistrySnapshot($db,$ctx,true);
 });
}
// Club-wide presence changes: validate every row before writing any.
function gymRegistryClubPresence(PDO $db,array $user,stdClass $body): array {
 $gym=$body->gymId??null;$changes=$body->changes??null;
 if(!gymId($gym)||!is_array($changes)||count($changes)<1||count($changes)>100)gymRegistryError('Выбери от 1 до 100 экземпляров.');
 $byId=[];
 foreach($changes as $c){
  if(!is_object($c)||!is_string($c->id??null)||!preg_match('/^[0-9a-f]{32}$/D',$c->id)||!is_int($c->revision??null)||$c->revision<1||!is_bool($c->confirmed??null)||isset($byId[$c->id]))gymRegistryError('Некорректный список экземпляров.');
  $byId[$c->id]=$c;
 }
 ksort($byId,SORT_STRING);
 return transaction($db,function()use($db,$user,$gym,$byId){
  $club=query($db,'SELECT id,archived FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetch();
  if(!$club||$club['archived']||!gymCanManage($db,$user,$gym,true))gymRegistryError('Клуб не найден или нет прав.',404);
  $rows=[];
  foreach($byId as $id=>$c){
   $r=query($db,'SELECT i.id,i.equipment_id,i.archived,i.presence_confirmed,i.revision,m.archived AS model_archived FROM gym_equipment_instances i JOIN gym_equipment m ON m.id=i.equipment_id WHERE i.id=? AND m.gym_id=? FOR UPDATE',$id,$gym)->fetch();
   if(!$r)gymRegistryError('Экземпляр не найден.',404);
   if((int)$r['revision']!==$c->revision||$r['archived']||$r['model_archived'])gymRegistryError('Список изменился. Обнови оборудование.',409);
   $rows[]=[$r,$c->confirmed];
  }
  $changed=0;
  foreach($rows as [$r,$confirmed])if((bool)$r['presence_confirmed']!==$confirmed){
   query($db,'UPDATE gym_equipment_instances SET presence_confirmed=?,revision=revision+1 WHERE id=?',(int)$confirmed,$r['id']);
   query($db,'INSERT INTO gym_equipment_presence_audit(gym_id,equipment_id,instance_id,actor_login,was_confirmed,is_confirmed,created_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))',$gym,$r['equipment_id'],$r['id'],$user['login'],(int)$r['presence_confirmed'],(int)$confirmed);
   $changed++;
  }
  return ['changed'=>$changed,'selected'=>count($rows)];
 });
}
function gymRegistryClubList(PDO $db,array $user,string $gym): array {
 if(!gymId($gym)||!gymCanManage($db,$user,$gym))gymRegistryError('Клуб не найден или нет прав.',404);
 $models=query($db,'SELECT id,data,archived,revision FROM gym_equipment WHERE gym_id=? ORDER BY id',$gym)->fetchAll();
 $rows=query($db,'SELECT i.* FROM gym_equipment_instances i JOIN gym_equipment m ON m.id=i.equipment_id WHERE m.gym_id=? ORDER BY i.inventory_no',$gym)->fetchAll();
 $grouped=[];foreach($rows as $r)$grouped[$r['equipment_id']][]=gymInstanceView($r);
 $result=[];
 foreach($models as $m){
  $data=json_decode($m['data'],true,flags:JSON_THROW_ON_ERROR);
  $instances=$grouped[$m['id']]??[];
  $active=count(array_filter($instances,fn($i)=>!$i['archived']));
  $confirmed=count(array_filter($instances,fn($i)=>!$i['archived']&&$i['confirmed']));
  $quantity=(int)($data['quantity']??0);
  $result[]=['equipmentId'=>$m['id'],'name'=>$data['name']??$m['id'],'archived'=>(bool)$m['archived'],'revision'=>(int)$m['revision'],'quantity'=>$quantity,'activeCount'=>$active,'confirmedCount'=>$confirmed,'pendingCount'=>$active-$confirmed,'missingCount'=>max(0,$quantity-$active),'instances'=>$instances];
 }
 return ['gymId'=>$gym,'models'=>$result];
}
function gymRegistryClubCreate(PDO $db,array $user,stdClass $body): array {
 $gym=$body->gymId??null;$changes=$body->changes??null;$key=$body->requestId??null;
 if(!gymId($gym)||!gymRegistryUuid($key)||!is_array($changes)||!count($changes)||count($changes)>100)gymRegistryError('Некорректная операция учёта.');
 $models=[];$total=0;
 foreach($changes as $c){
  if(!is_object($c)||!gymId($c->equipmentId??null)||!is_int($c->count??null)||$c->count<1||$c->count>100||!is_int($c->revision??null)||isset($models[$c->equipmentId]))gymRegistryError('Некорректный список моделей.');
  $models[$c->equipmentId]=$c;$total+=$c->count;
 }
 if($total>100)gymRegistryError('Не более 100 экземпляров за операцию.');
 ksort($models,SORT_STRING);
 return transaction($db,function()use($db,$user,$gym,$models,$key,$total){
  $club=query($db,'SELECT id,archived FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetch();
  if(!$club||$club['archived']||!gymCanManage($db,$user,$gym,true))gymRegistryError('Клуб не найден или нет прав.',404);
  $existing=query($db,'SELECT i.equipment_id,COUNT(*) AS n FROM gym_equipment_instances i JOIN gym_equipment m ON m.id=i.equipment_id WHERE m.gym_id=? AND i.batch_key=? GROUP BY i.equipment_id',$gym,$key)->fetchAll();
  if($existing){
   $actual=[];foreach($existing as $r)$actual[$r['equipment_id']]=(int)$r['n'];
   $expected=[];foreach($models as $id=>$c)$expected[$id]=$c->count;
   ksort($actual,SORT_STRING);ksort($expected,SORT_STRING);
   if($actual!==$expected)gymRegistryError('Номер операции уже использован для другого списка.',409);
   return ['created'=>0,'selected'=>$total];
  }
  $pending=[];
  foreach($models as $id=>$c){
   $m=query($db,'SELECT id,data,archived,revision FROM gym_equipment WHERE id=? AND gym_id=? FOR UPDATE',$id,$gym)->fetch();
   if(!$m)gymRegistryError('Модель не найдена.',404);
   $old=query($db,'SELECT batch_pos FROM gym_equipment_instances WHERE equipment_id=? AND batch_key=? ORDER BY batch_pos FOR UPDATE',$id,$key)->fetchAll(PDO::FETCH_COLUMN);
   if($old){if(count($old)!==$c->count)gymRegistryError('Номер операции уже использован.',409);continue;}
   $data=json_decode($m['data'],true,flags:JSON_THROW_ON_ERROR);
   $active=(int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND archived=0',$id)->fetchColumn();
   if($m['archived']||(int)$m['revision']!==$c->revision||$active+$c->count>(int)$data['quantity'])gymRegistryError('Количество или карточка изменились.',409);
   $pending[$id]=$c->count;
  }
  $created=0;foreach($pending as $id=>$count)for($i=1;$i<=$count;$i++){
   query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone) VALUES(?,?,?,?,?)',bin2hex(random_bytes(16)),$id,$key,$i,'');$created++;
  }
  return ['created'=>$created,'selected'=>$total];
 });
}
function gymRegistryClubArchive(PDO $db,array $user,stdClass $body): array {
 $gym=$body->gymId??null;$changes=$body->changes??null;$archived=$body->archived??null;
 if(!gymId($gym)||!is_bool($archived)||!is_array($changes)||!count($changes)||count($changes)>100||($archived&&($body->confirmRevoke??null)!==true))gymRegistryError('Некорректная операция архива.');
 $ids=[];foreach($changes as $c){
  if(!is_object($c)||!is_string($c->id??null)||!preg_match('/^[0-9a-f]{32}$/D',$c->id)||!is_int($c->revision??null)||$c->revision<1||isset($ids[$c->id]))gymRegistryError('Некорректный список экземпляров.');
  $ids[$c->id]=$c->revision;
 }
 ksort($ids,SORT_STRING);
 return transaction($db,function()use($db,$user,$gym,$ids,$archived){
  $club=query($db,'SELECT id,archived FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetch();
  if(!$club||$club['archived']||!gymCanManage($db,$user,$gym,true))gymRegistryError('Клуб не найден или нет прав.',404);
  $rows=[];$restore=[];
  foreach($ids as $id=>$rev){
   $r=query($db,'SELECT i.id,i.equipment_id,i.archived,i.revision,m.archived AS model_archived,m.data FROM gym_equipment_instances i JOIN gym_equipment m ON m.id=i.equipment_id WHERE i.id=? AND m.gym_id=? FOR UPDATE',$id,$gym)->fetch();
   if(!$r)gymRegistryError('Экземпляр не найден.',404);
   if((int)$r['revision']!==$rev)gymRegistryError('Список изменился.',409);
   if(!$archived&&$r['model_archived'])gymRegistryError('Модель в архиве.',409);
   if((bool)$r['archived']===$archived)continue;
   $rows[]=$r;
   if(!$archived){$m=$r['equipment_id'];$restore[$m]??=['count'=>0,'quantity'=>(int)json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR)['quantity']];$restore[$m]['count']++;}
  }
  foreach($restore as $m=>$v)if((int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND archived=0',$m)->fetchColumn()+$v['count']>$v['quantity'])gymRegistryError('Восстановление превышает количество в карточке.',409);
  $qr=(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports'")->fetchColumn();
  foreach($rows as $r){
   query($db,'UPDATE gym_equipment_instances SET archived=?,revision=revision+1 WHERE id=?',(int)$archived,$r['id']);
   if($archived&&$qr)query($db,'UPDATE gym_qr_passports SET revoked_at=CURRENT_TIMESTAMP WHERE instance_id=? AND revoked_at IS NULL',$r['id']);
  }
  return ['changed'=>count($rows),'selected'=>count($ids)];
 });
}
function gymRegistryEnsureInstances(PDO $db,array $user,stdClass $body): array {
 $gym=$body->gymId??null;$id=$body->equipmentId??null;$revision=$body->revision??null;
 if(!gymId($gym)||!gymId($id)||!is_int($revision)||$revision<1)gymRegistryError('Некорректная карточка.');
 return transaction($db,function()use($db,$user,$gym,$id,$revision){
  $club=query($db,'SELECT id,archived FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetch();
  if(!$club||$club['archived']||!gymCanManage($db,$user,$gym,true))gymRegistryError('Клуб не найден или нет прав.',404);
  $m=query($db,'SELECT data,archived,revision FROM gym_equipment WHERE id=? AND gym_id=? FOR UPDATE',$id,$gym)->fetch();
  if(!$m)gymRegistryError('Модель не найдена.',404);
  if($m['archived']||(int)$m['revision']!==$revision)gymRegistryError('Карточка изменилась.',409);
  $data=json_decode($m['data'],true,flags:JSON_THROW_ON_ERROR);
  $active=(int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND archived=0',$id)->fetchColumn();
  $missing=max(0,(int)($data['quantity']??0)-$active);
  $count=min(100,$missing);
  if($count){
   $key=bin2hex(random_bytes(16));
   $key=substr($key,0,8).'-'.substr($key,8,4).'-4'.substr($key,13,3).'-8'.substr($key,17,3).'-'.substr($key,20,12);
   for($i=1;$i<=$count;$i++)query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone,presence_confirmed) VALUES(?,?,?,?,?,0)',bin2hex(random_bytes(16)),$id,$key,$i,'');
  }
  return ['created'=>$count,'remaining'=>$missing-$count];
 });
}

function gymRegistryAddConfirmed(PDO $db,array $user,stdClass $body): array {
 $gym=$body->gymId??null;$id=$body->equipmentId??null;$count=$body->count??null;$key=$body->requestId??null;$revision=$body->revision??null;
 if(!gymId($gym)||!gymId($id)||!is_int($count)||$count<1||$count>100||!gymRegistryUuid($key)||!is_int($revision)||$revision<1)gymRegistryError('Укажи корректное количество экземпляров.');
 return transaction($db,function()use($db,$user,$gym,$id,$count,$key,$revision){
  $club=query($db,'SELECT id,archived FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetch();
  if(!$club||$club['archived']||!gymCanManage($db,$user,$gym,true))gymRegistryError('Клуб не найден или нет прав.',404);
  $m=query($db,'SELECT id,data,archived,revision FROM gym_equipment WHERE id=? AND gym_id=? FOR UPDATE',$id,$gym)->fetch();
  if(!$m)gymRegistryError('Модель не найдена.',404);
  $ctx=gymRegistryModel($db,$id,true);
  if(!$ctx)gymRegistryError('Карточка не найдена.',404);
  if($m['archived']||(int)$m['revision']!==$revision)gymRegistryError('Карточка изменилась. Обнови каталог.',409);
  $replayed=query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND batch_key=?',$id,$key)->fetchColumn();
  if((int)$replayed>0){if((int)$replayed!==$count)gymRegistryError('Номер операции уже использован.',409);return gymRegistrySnapshot($db,$ctx,true);}
  $data=json_decode($m['data'],true,flags:JSON_THROW_ON_ERROR);$quantity=(int)($data['quantity']??0);
  $instances=query($db,'SELECT id,revision FROM gym_equipment_instances WHERE equipment_id=? AND archived=0 AND presence_confirmed=0 ORDER BY inventory_no LIMIT '.(int)$count.' FOR UPDATE',$id)->fetchAll();
  $use=min($count,count($instances));$create=$count-$use;
  if($quantity+$create>100)gymRegistryError('Максимум 100 экземпляров одной модели.',409);
  if($use){
   foreach($instances as $pos=>$instance){
    if($pos>=$use)break;
    query($db,'UPDATE gym_equipment_instances SET presence_confirmed=1,revision=revision+1,batch_key=?,batch_pos=? WHERE id=?',$key,$pos+1,$instance['id']);
    query($db,'INSERT INTO gym_equipment_presence_audit(gym_id,equipment_id,instance_id,actor_login,was_confirmed,is_confirmed,created_at) VALUES(?,?,?,?,0,1,UTC_TIMESTAMP(6))',$gym,$id,$instance['id'],$user['login']);
   }
  }
  for($i=1;$i<=$create;$i++){
   $instance=bin2hex(random_bytes(16));
   query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone,presence_confirmed) VALUES(?,?,?,?,?,1)',$instance,$id,$key,$use+$i,'');
   query($db,'INSERT INTO gym_equipment_presence_audit(gym_id,equipment_id,instance_id,actor_login,was_confirmed,is_confirmed,created_at) VALUES(?,?,?,?,0,1,UTC_TIMESTAMP(6))',$gym,$id,$instance,$user['login']);
  }
  if($create){
   $data['quantity']=$quantity+$create;
   query($db,'UPDATE gym_equipment SET data=?,revision=revision+1 WHERE id=? AND revision=?',json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),$id,$revision);
  }
  $fresh=gymRegistryModel($db,$id,true);
  return gymRegistrySnapshot($db,$fresh,true);
 });
}
function gymRegistryEndpoint(PDO $db,array $user,bool $post,stdClass $body): void {
 require_once __DIR__.'/gym-club-access.php';
 if(!empty($user['temporary'])||isset($_GET['athlete'])||empty($user['login'])){fail('Недостаточно прав.',403);return;}
 try{if(gymRegistryState($db)!=='ready'||gymPresenceAuditState($db)!=='ready'){fail('Реестр экземпляров ещё не установлен.',503);return;}}
 catch(RuntimeException $e){fail('Реестр экземпляров недоступен.',503);return;}
 try{
  if($post){respond(match($body->action??null){'ensure-instances'=>gymRegistryEnsureInstances($db,$user,$body),'add-confirmed'=>gymRegistryAddConfirmed($db,$user,$body),'club-presence-batch'=>gymRegistryClubPresence($db,$user,$body),'club-create-batch'=>gymRegistryClubCreate($db,$user,$body),'club-archive-batch'=>gymRegistryClubArchive($db,$user,$body),default=>gymRegistryChange($db,$body,$user)});return;}
  if(isset($_GET['gym'])){if(!is_string($_GET['gym']))gymRegistryError('Некорректный клуб.');respond(gymRegistryClubList($db,$user,$_GET['gym']));return;}
  $id=$_GET['equipment']??null;if(!gymId($id)){fail('Некорректная карточка.');return;}
  $ctx=gymRegistryModel($db,$id);if(!$ctx||!gymCanManage($db,$user,$ctx['gym']['id'])){fail('Карточка не найдена.',404);return;}
  respond(gymRegistrySnapshot($db,$ctx));
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
}
