<?php
declare(strict_types=1);
require_once __DIR__.'/gym-instances.php';
function gymQrState(PDO $db,bool $legacy=false): string {
 if(gymRegistryState($db)!=='ready')throw new RuntimeException('Registry required');
 $engine=query($db,"SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports'")->fetchColumn();
 if(!$engine)return 'pending';
 if($engine!=='InnoDB')throw new RuntimeException('Invalid passport engine');
 $expected=['id'=>'char(32)','instance_id'=>'char(32)','gym_id'=>'varchar(64)','category'=>'varchar(32)','token'=>'char(32)','issued_at'=>'timestamp','revoked_at'=>'timestamp','active_slot'=>'tinyint'];
 if($legacy){unset($expected['gym_id'],$expected['category']);}
 $got=[];foreach(query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports'")->fetchAll() as $r){
  $c=$r['COLUMN_NAME'];$got[$c]=$r['COLUMN_TYPE'];
  if(in_array($c,['id','instance_id','gym_id','category','token'],true)&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Passport collation mismatch');
  if($r['IS_NULLABLE']!==(in_array($c,$legacy?['revoked_at','active_slot']:['instance_id','gym_id','category','revoked_at','active_slot'],true)?'YES':'NO'))throw new RuntimeException('Passport null contract mismatch');
  if($c==='active_slot'&&(!str_contains($r['EXTRA'],'STORED GENERATED')||!preg_match('/^if\(\(?revoked_at is null\)?,1,null\)$/i',str_replace(['`',' '],['',' '],$r['GENERATION_EXPRESSION'])))){
   $normalized=strtolower(str_replace(['`',' ','(',')'],'',$r['GENERATION_EXPRESSION']));
   if($normalized!=='ifrevoked_atisnull,1,null'||!str_contains($r['EXTRA'],'STORED GENERATED'))throw new RuntimeException('Passport generated slot mismatch');
  }
 }
 ksort($got);ksort($expected);if($got!==$expected)throw new RuntimeException('Passport column mismatch');
 $ix=[];foreach(query($db,"SELECT INDEX_NAME,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports' AND NON_UNIQUE=0 ORDER BY INDEX_NAME,SEQ_IN_INDEX")->fetchAll() as $r)$ix[$r['INDEX_NAME']][]=$r['COLUMN_NAME'];
 $required=['PRIMARY'=>['id'],'gym_qr_token'=>['token'],'gym_qr_active'=>['instance_id','active_slot']];if(!$legacy)$required['gym_qr_category_active']=['gym_id','category','active_slot'];
 foreach($required as $name=>$cols)if(($ix[$name]??null)!==$cols)throw new RuntimeException('Passport unique index mismatch');
 if((int)query($db,"SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports' AND COLUMN_NAME='instance_id' AND REFERENCED_TABLE_NAME='gym_equipment_instances' AND REFERENCED_COLUMN_NAME='id'")->fetchColumn()!==1)throw new RuntimeException('Passport FK mismatch');
 if(!$legacy&&(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports' AND CONSTRAINT_NAME='gym_qr_target_check' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'")->fetchColumn()!==1)throw new RuntimeException('Category passport target check missing');
 if(!$legacy&&(int)query($db,"SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports' AND COLUMN_NAME='gym_id' AND REFERENCED_TABLE_NAME='gym_locations' AND REFERENCED_COLUMN_NAME='id'")->fetchColumn()!==1)throw new RuntimeException('Category passport FK mismatch');
 return 'ready';
}
function gymQrInstall(PDO $db): void {
 if(gymQrState($db)==='pending')$db->exec(file_get_contents(__DIR__.'/gym-qr.sql'));
 if(gymQrState($db)!=='ready')throw new RuntimeException('Passport schema not ready');
}
// Explicit migration only; never run DDL from a public or admin request.
function gymQrMigrateCategoryTargets(PDO $db): void {
 $columns=query($db,"SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports'")->fetchAll(PDO::FETCH_COLUMN);
 if(in_array('gym_id',$columns,true)||in_array('category',$columns,true)){
  if(gymQrState($db)!=='ready')throw new RuntimeException('Unexpected QR schema');
  return;
 }
 $expected=['id','instance_id','token','issued_at','revoked_at','active_slot'];
 sort($columns);sort($expected);
 if($columns!==$expected||gymQrState($db,true)!=='ready')throw new RuntimeException('Unexpected legacy QR schema');
 $db->exec("ALTER TABLE gym_qr_passports
 MODIFY instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD category VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD UNIQUE KEY gym_qr_category_active (gym_id,category,active_slot),
 ADD CONSTRAINT gym_qr_category_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id),
 ADD CONSTRAINT gym_qr_target_check CHECK ((instance_id IS NOT NULL AND gym_id IS NULL AND category IS NULL) OR (instance_id IS NULL AND gym_id IS NOT NULL AND category IS NOT NULL AND category IN ('dumbbell','standard_loadable_plate')))");
 if(gymQrState($db)!=='ready')throw new RuntimeException('QR migration verification failed');
}
function gymQrToken(mixed $v): bool{return is_string($v)&&preg_match('/^[0-9a-f]{32}$/D',$v)===1;}
function gymQrCategoryChange(PDO $db,stdClass $b,array $user): array {
 $gym=$b->gymId??null;$category=$b->category??null;$action=$b->action??null;$expected=$b->expectedToken??null;
 if(!gymId($gym)||!in_array($category,['dumbbell','standard_loadable_plate'],true)||!in_array($action,['category-issue','category-revoke','category-replace'],true)||($expected!==null&&!gymQrToken($expected)))gymRegistryError('Некорректный паспорт категории.');
 return transaction($db,function()use($db,$gym,$category,$action,$expected,$user){
  $row=query($db,'SELECT id,archived FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetch();
  if(!$row||!gymCanManage($db,$user,$gym,true))gymRegistryError('Клуб не найден или нет прав.',404);
  $active=query($db,'SELECT token FROM gym_qr_passports WHERE gym_id=? AND category=? AND revoked_at IS NULL FOR UPDATE',$gym,$category)->fetchColumn()?:null;
  if($action==='category-issue'&&$active!==null)return ['token'=>$active];
  if($action!=='category-issue'&&($expected===null||$active!==$expected))gymRegistryError('Паспорт уже изменён.',409);
  if($action!=='category-revoke'){
   if($row['archived'])gymRegistryError('Зал недоступен.',409);
   if(!query($db,"SELECT 1 FROM gym_equipment e JOIN gym_equipment_profile_links l ON l.equipment_id=e.id JOIN equipment_profile_revisions r ON r.profile_id=l.profile_id AND r.revision=l.profile_revision JOIN equipment_profiles p ON p.id=l.profile_id LEFT JOIN gym_qr_gym_policy gp ON gp.gym_id=e.gym_id LEFT JOIN gym_qr_model_policy mp ON mp.equipment_id=e.id WHERE e.gym_id=? AND e.archived=0 AND COALESCE(gp.allowed,1)=1 AND COALESCE(mp.text_allowed,1)=1 AND l.status='confirmed' AND p.status='active' AND r.status='approved' AND r.equipment_class=? LIMIT 1",$gym,$category)->fetchColumn())gymRegistryError('Категория отсутствует.',409);
  }
  if($active!==null)query($db,'UPDATE gym_qr_passports SET revoked_at=CURRENT_TIMESTAMP WHERE gym_id=? AND category=? AND revoked_at IS NULL',$gym,$category);
  $token=null;
  if($action!=='category-revoke'){$token=bin2hex(random_bytes(16));query($db,'INSERT INTO gym_qr_passports(id,gym_id,category,token) VALUES(?,?,?,?)',bin2hex(random_bytes(16)),$gym,$category,$token);}
  return ['token'=>$token];
 });
}
function gymQrIsCategoryEquipment(PDO $db,string $equipment): bool {
 require_once __DIR__.'/equipment-compatibility.php';
 if(equipmentCompatibilityState($db)!=='ready')return false;
 return (bool)query($db,"SELECT 1 FROM gym_equipment_profile_links l JOIN equipment_profiles p ON p.id=l.profile_id JOIN equipment_profile_revisions r ON r.profile_id=l.profile_id AND r.revision=l.profile_revision WHERE l.equipment_id=? AND l.status='confirmed' AND p.status='active' AND r.status='approved' AND r.equipment_class IN ('dumbbell','standard_loadable_plate') LIMIT 1",$equipment)->fetchColumn();
}
function gymQrAdminList(PDO $db,string $equipment): array {
 $rows=query($db,'SELECT i.id AS instance_id,i.archived,i.presence_confirmed,p.token,p.issued_at FROM gym_equipment_instances i LEFT JOIN gym_qr_passports p ON p.instance_id=i.id AND p.revoked_at IS NULL WHERE i.equipment_id=? ORDER BY i.inventory_no',$equipment)->fetchAll();
 return array_map(fn($r)=>['instanceId'=>$r['instance_id'],'archived'=>(bool)$r['archived'],'confirmed'=>(bool)$r['presence_confirmed'],'token'=>$r['token'],'issuedAt'=>$r['issued_at']],$rows);
}
function gymQrChange(PDO $db,stdClass $b,?array $user=null): array {
 $equipment=$b->equipmentId??null;$instance=$b->instanceId??null;$action=$b->action??null;$expected=$b->expectedToken??null;
 if(!gymId($equipment)||!gymQrToken($instance)||!in_array($action,['issue','revoke','replace'],true)||($expected!==null&&!gymQrToken($expected)))gymRegistryError('Некорректный паспорт.');
 return transaction($db,function()use($db,$equipment,$instance,$action,$expected,$user){
  $ctx=gymRegistryModel($db,$equipment,true);if(!$ctx)gymRegistryError('Тренажёр не найден.',404);
  if($user!==null&&!gymCanManage($db,$user,$ctx['gym']['id'],true))gymRegistryError('Клуб не найден или нет прав.',404);
  if($action!=='revoke'&&gymQrIsCategoryEquipment($db,$equipment))gymRegistryError('Для этой категории используется общий QR.',409);
  $row=query($db,'SELECT id,archived,presence_confirmed FROM gym_equipment_instances WHERE id=? AND equipment_id=? FOR UPDATE',$instance,$equipment)->fetch();if(!$row)gymRegistryError('Экземпляр не найден.',404);
  $active=query($db,'SELECT token FROM gym_qr_passports WHERE instance_id=? AND revoked_at IS NULL FOR UPDATE',$instance)->fetchColumn()?:null;
  if($action==='issue'&&$active!==null)return ['token'=>$active,'passports'=>gymQrAdminList($db,$equipment)];
  if($action!=='issue'&&($expected===null||$active!==$expected))gymRegistryError('Паспорт уже изменён. Обнови список.',409);
  if($action!=='revoke'){
   if($row['archived']||!$row['presence_confirmed']||$ctx['model']['archived']||$ctx['gym']['archived'])gymRegistryError('Оборудование в архиве.',409);
   $permission=gymRegistryPermissions($db,$ctx,true);if(!$permission['model']['textAllowed'])gymRegistryError('Сначала подтверди публичные материалы.',409);
  }
  if($active!==null)query($db,'UPDATE gym_qr_passports SET revoked_at=CURRENT_TIMESTAMP WHERE instance_id=? AND revoked_at IS NULL',$instance);
  $token=null;
  if($action!=='revoke'){$token=bin2hex(random_bytes(16));query($db,'INSERT INTO gym_qr_passports(id,instance_id,token) VALUES(?,?,?)',bin2hex(random_bytes(16)),$instance,$token);}
  return ['token'=>$token,'passports'=>gymQrAdminList($db,$equipment)];
 });
}
function gymQrGymList(PDO $db,string $gymId): array {
 $gym=query($db,'SELECT name,archived FROM gym_locations WHERE id=?',$gymId)->fetch();
 if(!$gym)gymRegistryError('Зал не найден.',404);
 $rows=query($db,'SELECT i.id,i.inventory_no,i.zone AS instance_zone,i.archived AS instance_archived,i.presence_confirmed,e.id AS equipment_id,e.data,e.archived AS model_archived,g.archived AS gym_archived,p.token,
  (COALESCE(gp.allowed,1)=1 AND COALESCE(mp.text_allowed,1)=1) AS permitted
  FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_locations g ON g.id=e.gym_id
  LEFT JOIN gym_qr_gym_policy gp ON gp.gym_id=g.id LEFT JOIN gym_qr_model_policy mp ON mp.equipment_id=e.id
  LEFT JOIN gym_qr_passports p ON p.instance_id=i.id AND p.revoked_at IS NULL
  WHERE g.id=? ORDER BY i.inventory_no',$gymId)->fetchAll();
 $items=[];$categoryModels=[];foreach($rows as $r){
  $categoryModels[$r['equipment_id']]??=gymQrIsCategoryEquipment($db,$r['equipment_id']);
  // Existing individual passports remain visible for management; do not offer new ones.
  if($categoryModels[$r['equipment_id']]&&!$r['token'])continue;
  $d=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
  $active=!$r['instance_archived']&&!$r['model_archived']&&!$r['gym_archived']&&!empty($r['presence_confirmed']);
  $items[]=['instanceId'=>$r['id'],'equipmentId'=>$r['equipment_id'],'code'=>gymInventoryCode($r['inventory_no']),'name'=>$d['name'],'zone'=>$r['instance_zone']?:$d['zone'],'active'=>$active,'confirmed'=>(bool)$r['presence_confirmed'],'eligible'=>$active&&!empty($r['permitted']),'token'=>$r['token']];
 }
 return ['gymId'=>$gymId,'gymName'=>$gym['name'],'items'=>$items];
}
function gymQrIssueBatch(PDO $db,stdClass $b,?array $user=null): array {
 $gymId=$b->gymId??null;$ids=$b->instanceIds??null;
 if(!gymId($gymId)||!is_array($ids)||count($ids)<1||count($ids)>100||count(array_filter($ids,'gymQrToken'))!==count($ids)||count(array_unique($ids))!==count($ids))gymRegistryError('Выбери от 1 до 100 разных экземпляров.');
 sort($ids,SORT_STRING);
 return transaction($db,function()use($db,$gymId,$ids,$user){
  $gym=query($db,'SELECT id,name,archived,revision FROM gym_locations WHERE id=? FOR UPDATE',$gymId)->fetch();
  if(!$gym||$gym['archived'])gymRegistryError('Зал недоступен.',409);
  if($user!==null&&!gymCanManage($db,$user,$gymId,true))gymRegistryError('Зал не найден или нет прав.',404);
  $marks=implode(',',array_fill(0,count($ids),'?'));
  // All mutations for this gym serialize on the same gym row.
  $models=query($db,"SELECT e.id,e.gym_id,e.data,e.archived,e.revision FROM gym_equipment e WHERE e.gym_id=? AND EXISTS (SELECT 1 FROM gym_equipment_instances i WHERE i.equipment_id=e.id AND i.id IN ($marks)) ORDER BY e.id FOR UPDATE",$gymId,...$ids)->fetchAll();
  $byModel=array_column($models,null,'id');
  $rows=query($db,"SELECT id,equipment_id,archived,presence_confirmed FROM gym_equipment_instances WHERE id IN ($marks) ORDER BY id FOR UPDATE",...$ids)->fetchAll();
  if(count($rows)!==count($ids))gymRegistryError('Один из экземпляров не найден.',409);
  // Validate the entire selection before inserting any passport.
  foreach($rows as $row){
   $m=$byModel[$row['equipment_id']]??null;
   if(gymQrIsCategoryEquipment($db,$row['equipment_id']))gymRegistryError('Для этой категории используется общий QR.',409);
   if(!$m||$m['archived']||$row['archived']||!$row['presence_confirmed']||!gymRegistryPermissions($db,['gym'=>$gym,'model'=>$m],true)['model']['textAllowed'])gymRegistryError('Проверь разрешения и состояние всех выбранных экземпляров.',409);
  }
  $issued=0;$existing=0;
  foreach($rows as $row){
   if(query($db,'SELECT token FROM gym_qr_passports WHERE instance_id=? AND revoked_at IS NULL FOR UPDATE',$row['id'])->fetchColumn()){$existing++;continue;}
   query($db,'INSERT INTO gym_qr_passports(id,instance_id,token) VALUES(?,?,?)',bin2hex(random_bytes(16)),$row['id'],bin2hex(random_bytes(16)));$issued++;
  }
  return ['issued'=>$issued,'existing'=>$existing];
 });
}
function gymQrAdminEndpoint(PDO $db,array $user,bool $post,stdClass $body): void {
 require_once __DIR__.'/gym-club-access.php';
 if(empty($user['login'])||!empty($user['temporary'])||isset($_GET['athlete'])){fail('Недостаточно прав.',403);return;}
 try{if(gymQrState($db)!=='ready'){fail('Выпуск паспортов ещё не установлен.',503);return;}}
 catch(RuntimeException $e){fail('Выпуск паспортов недоступен.',503);return;}
 try{
  if($post){
   if(in_array($body->action??null,['category-issue','category-revoke','category-replace'],true)){respond(gymQrCategoryChange($db,$body,$user));return;}
   respond(($body->action??null)==='issue-batch'?gymQrIssueBatch($db,$body,$user):gymQrChange($db,$body,$user));return;
  }
  if(isset($_GET['gym'])){
   if(!gymId($_GET['gym'])){fail('Некорректный зал.');return;}
   if(!gymCanManage($db,$user,$_GET['gym'])){fail('Зал не найден или нет прав.',404);return;}
   if(isset($_GET['category'])){
    $category=$_GET['category'];
    if(!in_array($category,['dumbbell','standard_loadable_plate'],true)){fail('Некорректная категория.');return;}
    $token=query($db,'SELECT token FROM gym_qr_passports WHERE gym_id=? AND category=? AND revoked_at IS NULL',$_GET['gym'],$category)->fetchColumn()?:null;
    respond(['token'=>$token]);return;
   }
   respond(gymQrGymList($db,$_GET['gym']));return;
  }
  $id=$_GET['equipment']??null;if(!gymId($id)){fail('Некорректная карточка.');return;}
  $ctx=gymRegistryModel($db,$id);
  if(!$ctx||!gymCanManage($db,$user,$ctx['gym']['id'])){fail('Карточка не найдена.',404);return;}
  respond(['passports'=>gymQrAdminList($db,$id)]);
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
}
// Single SQL statement gates every public read by the current permission and archive revisions.
// No account data, private notes, internal IDs, or unauthorised photos in the public DTO.
function gymQrPublicRow(PDO $db,string $token,bool $photo=false): array|false {
 return query($db,'SELECT i.inventory_no,i.zone AS instance_zone,e.data,g.id AS promo_gym_id,g.name AS gym_name,(mp.photos_allowed=1 AND gp.allowed=1 AND gp.reviewed_revision=g.revision AND mp.reviewed_revision=e.revision AND mp.gym_policy_revision=gp.revision) AS photos_allowed,'.($photo?'e.photos':'JSON_LENGTH(e.photos) AS photo_count').' FROM gym_qr_passports p
 JOIN gym_equipment_instances i ON i.id=p.instance_id
 JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_locations g ON g.id=e.gym_id
 LEFT JOIN gym_qr_gym_policy gp ON gp.gym_id=g.id
 LEFT JOIN gym_qr_model_policy mp ON mp.equipment_id=e.id
 WHERE p.token=? AND p.revoked_at IS NULL AND i.archived=0 AND i.presence_confirmed=1 AND e.archived=0 AND g.archived=0 AND COALESCE(gp.allowed,1)=1 AND COALESCE(mp.text_allowed,1)=1',$token)->fetch();
}
function gymQrCategoryPublicCard(PDO $db,string $token): ?array {
 $target=query($db,"SELECT p.gym_id,p.category,g.name FROM gym_qr_passports p JOIN gym_locations g ON g.id=p.gym_id LEFT JOIN gym_qr_gym_policy gp ON gp.gym_id=g.id WHERE p.token=? AND p.revoked_at IS NULL AND g.archived=0 AND COALESCE(gp.allowed,1)=1",$token)->fetch();
 if(!$target)return null;
 $rows=query($db,"SELECT e.id,e.data,COUNT(DISTINCT i.id) AS n FROM gym_equipment e JOIN gym_equipment_instances i ON i.equipment_id=e.id AND i.archived=0 AND i.presence_confirmed=1 LEFT JOIN gym_qr_model_policy mp ON mp.equipment_id=e.id WHERE e.gym_id=? AND e.archived=0 AND COALESCE(mp.text_allowed,1)=1 AND EXISTS (SELECT 1 FROM gym_equipment_profile_links l JOIN equipment_profiles p ON p.id=l.profile_id JOIN equipment_profile_revisions r ON r.profile_id=l.profile_id AND r.revision=l.profile_revision WHERE l.equipment_id=e.id AND l.status='confirmed' AND p.status='active' AND r.status='approved' AND r.equipment_class=?) GROUP BY e.id,e.data",$target['gym_id'],$target['category'])->fetchAll();
 if(!$rows)return null;
 $weights=[];$quantity=0;
 foreach($rows as $row){$d=json_decode($row['data'],true,flags:JSON_THROW_ON_ERROR);$n=(int)$row['n'];$quantity+=$n;$w=$d['characteristics']['weight_kg']??null;if((is_int($w)||is_float($w))&&$w>0){$key=(string)$w;$weights[$key]=($weights[$key]??0)+$n;}}
 $exercises=[];
 if($rows){
  require_once __DIR__.'/equipment-requirements-matcher.php';
  $matches=equipmentRequirementsGymMatches($db,$target['gym_id']);
  $visible=array_column($rows,'id');$ids=[];
  if($matches['state']==='ready')foreach($matches['matches'] as $id=>$match){
   if(array_intersect($visible,$target['category']==='dumbbell'?$match['equipment_ids']:($match['direct_plate_ids']??[])))$ids[]=$id;
  }
  if($matches['state']!=='invalid'){
   $managed=array_fill_keys($matches['managed']??[],true);
   foreach($rows as $row){
    $legacy=json_decode($row['data'],true,flags:JSON_THROW_ON_ERROR);
    if(!empty($legacy['verified']))foreach($legacy['exerciseIds']??[] as $id)if(!isset($managed[$id]))$ids[]=$id;
   }
  }
  $ids=array_values(array_unique($ids));
  if($ids){
   $marks=implode(',',array_fill(0,count($ids),'?'));
   $exercises=query($db,"SELECT id,name,description FROM exercises WHERE owner='' AND archived=0 AND id IN ($marks) ORDER BY name",...$ids)->fetchAll();
  }
 }
 ksort($weights,SORT_NUMERIC);$nominals=[];foreach($weights as $w=>$n)$nominals[]=['weightKg'=>(float)$w,'quantity'=>$n];
 return ['code'=>'','gym'=>$target['name'],'name'=>$target['category']==='dumbbell'?'Гантели':'Диски (блины)','brand'=>'','model'=>'','zone'=>'','groups'=>[],'resistance'=>'','setup'=>'','photoCount'=>0,'exercises'=>$exercises,'category'=>$target['category'],'quantity'=>$quantity,'weights'=>$nominals];
}
function gymQrPublicCard(PDO $db,string $token): ?array {
 $r=gymQrPublicRow($db,$token);if(!$r)return gymQrCategoryPublicCard($db,$token);
 $d=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
 $exercises=[];if(!empty($d['verified'])&&!empty($d['exerciseIds'])){
  $ids=array_values($d['exerciseIds']);$marks=implode(',',array_fill(0,count($ids),'?'));
  $rows=query($db,"SELECT id,name,description FROM exercises WHERE owner='' AND archived=0 AND id IN ($marks)",...$ids)->fetchAll();
  $byId=array_column($rows,null,'id');foreach($ids as $id)if(isset($byId[$id]))$exercises[]=['id'=>$id,'name'=>$byId[$id]['name'],'description'=>$byId[$id]['description']];
 }
 return ['code'=>gymInventoryCode($r['inventory_no']),'gym'=>$r['gym_name'],'name'=>$d['name'],'brand'=>$d['brand'],'model'=>$d['model'],'zone'=>$r['instance_zone']?:$d['zone'],'groups'=>$d['groups'],'resistance'=>$d['resistance'],'setup'=>$d['setup'],'photoCount'=>$r['photos_allowed']?min(5,(int)$r['photo_count']):0,'exercises'=>$exercises];
}
// Rate limiting is technical abuse protection, not acquisition analytics. Reuse short-lived
// login_attempts buckets with a separate prefix, no raw IP or QR token stored.
function gymQrRateLimited(PDO $db,string $ip): bool {
 $now=nowMs();$key='qr:'.hash('sha256',$ip);$global='qr:global';
 return transaction($db,function()use($db,$now,$key,$global){
  $sql='INSERT INTO login_attempts(bucket,expires,attempts) VALUES(?,?,1) ON DUPLICATE KEY UPDATE attempts=IF(expires<=?,1,attempts+1),expires=IF(expires<=?,VALUES(expires),expires)';
  foreach([[$global,3000],[$key,120]] as [$bucket,$max]){
   query($db,$sql,$bucket,$now+60000,$now,$now);
   if((int)query($db,'SELECT attempts FROM login_attempts WHERE bucket=?',$bucket)->fetchColumn()>$max)return true;
  }
  return false;
 });
}
function gymQrTemporarilyUnavailable(PDO $db,string $token): bool {
 return (bool)query($db,'SELECT 1 FROM gym_qr_passports p
  JOIN gym_equipment_instances i ON i.id=p.instance_id
  JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_locations g ON g.id=e.gym_id
  LEFT JOIN gym_qr_gym_policy gp ON gp.gym_id=g.id
  LEFT JOIN gym_qr_model_policy mp ON mp.equipment_id=e.id
  WHERE p.token=? AND p.revoked_at IS NULL AND i.archived=0 AND i.presence_confirmed=0
   AND e.archived=0 AND g.archived=0 AND COALESCE(gp.allowed,1)=1 AND COALESCE(mp.text_allowed,1)=1',$token)->fetchColumn();
}
function gymQrPublicEndpoint(PDO $db,string $path,bool $post,bool $analyticsEnabled=false): void {
 header('Cache-Control: no-store, private');header('X-Robots-Tag: noindex, nofollow');header('Referrer-Policy: no-referrer');
 $token=$_GET['token']??null;
 if($post||!gymQrToken($token)||isset($_GET['athlete'])){fail('QR-паспорт недоступен.',404);return;}
 try{if(gymQrState($db)!=='ready'){fail('QR-паспорт недоступен.',404);return;}}catch(RuntimeException $e){fail('QR-паспорт недоступен.',404);return;}
 if(gymQrRateLimited($db,(string)($_SERVER['REMOTE_ADDR']??'unknown'))){fail('Слишком много запросов. Попробуй позже.',429);return;}
 if($path==='/api/gym/qr/public'){$card=gymQrPublicCard($db,$token);if(!$card){if(gymQrTemporarilyUnavailable($db,$token)){fail('Этот тренажёр временно недоступен.',410);return;}fail('QR-паспорт недоступен.',404);return;}$promo=null;try{require_once __DIR__.'/gym-promo.php';$row=gymQrPublicRow($db,$token);if($row)$promo=gymPromoForPlacement($db,$row['promo_gym_id'],'qr');}catch(Throwable $e){error_log('Optional club promotion unavailable');}respond($card+['analyticsEnabled'=>$analyticsEnabled&&!isset($card['category']),'promotion'=>$promo]);return;}
 $pos=$_GET['position']??null;if(!is_string($pos)||!preg_match('/^[0-4]$/D',$pos)){fail('QR-паспорт недоступен.',404);return;}
 $r=gymQrPublicRow($db,$token,true);$src=$r&&$r['photos_allowed']?(json_decode($r['photos'],true)[(int)$pos]??null):null;
 if(!gymPhotoValid($src)){fail('QR-паспорт недоступен.',404);return;}
 preg_match('~^data:image/(webp|jpeg);base64,(.+)$~D',$src,$m);header('Content-Type: image/'.$m[1]);echo base64_decode($m[2],true);
}
