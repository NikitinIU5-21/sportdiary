<?php
declare(strict_types=1);

const GYM_GROUPS=['Грудь','Спина','Ноги','Плечи','Руки','Корпус','Кардио','Другое'];
const GYM_RESISTANCE=['Свободные диски','Весовой стек','Собственный вес','Свободные веса','Кардио','Другое'];
function gymId(mixed $v): bool {return is_string($v)&&preg_match('/^[a-z0-9][a-z0-9-]{0,63}$/D',$v)===1;}
function gymText(mixed $v,int $limit,bool $required=false): bool {
 return is_string($v)&&mb_check_encoding($v,'UTF-8')&&mb_strlen($v,'UTF-8')<=$limit&&(!$required||trim($v)!=='');
}
function gymSchemaReady(PDO $db): bool {
 return (int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('gym_locations','gym_equipment') AND ENGINE='InnoDB'")->fetchColumn()===2;
}
function gymPhotoValid(mixed $src): bool {
 if(!is_string($src)||strlen($src)>140000||!preg_match('~^data:image/(webp|jpeg);base64,([A-Za-z0-9+/=]+)$~D',$src,$m))return false;
 $bin=base64_decode($m[2],true);$info=$bin===false?false:@getimagesizefromstring($bin);
 return $info!==false&&$info['mime']==='image/'.$m[1]&&$info[0]<=1000&&$info[1]<=1000&&strlen($bin)<=100000;
}
function gymCleanMachine(stdClass $b,array $activeIds): ?array {
 foreach(['name'=>120,'brand'=>100,'model'=>120,'zone'=>100,'notes'=>1200,'setup'=>1200] as $k=>$max)
  if(!gymText($b->$k??null,$max,$k==='name'))return null;
 if(!is_array($b->groups??null)||count($b->groups)<1||count($b->groups)>count(GYM_GROUPS))return null;
 $seenGroups=[];foreach($b->groups as $g){if(!is_string($g)||!in_array($g,GYM_GROUPS,true)||in_array($g,$seenGroups,true))return null;$seenGroups[]=$g;}
 if(!in_array($b->resistance??null,GYM_RESISTANCE,true)||!is_int($b->quantity??null)||$b->quantity<1||$b->quantity>100||!is_bool($b->verified??null))return null;
 if(!is_array($b->exerciseIds??null)||count($b->exerciseIds)>100)return null;
 $ids=[];foreach($b->exerciseIds as $id){if(!is_string($id)||!isset($activeIds[$id])||in_array($id,$ids,true))return null;$ids[]=$id;}
 if(!$b->verified&&$ids)return null;
 if(!is_array($b->photos??null)||count($b->photos)>5)return null;
 foreach($b->photos as $src)if(!gymPhotoValid($src))return null;
 return ['name'=>trim($b->name),'brand'=>trim($b->brand),'model'=>trim($b->model),'zone'=>trim($b->zone),'notes'=>trim($b->notes),'setup'=>trim($b->setup),'groups'=>array_values($b->groups),'resistance'=>$b->resistance,'quantity'=>$b->quantity,'verified'=>$b->verified,'exerciseIds'=>$ids];
}
function gymActiveExercises(PDO $db): array {
 return array_fill_keys(query($db,"SELECT id FROM exercises WHERE owner='' AND archived=0")->fetchAll(PDO::FETCH_COLUMN),true);
}
// Internal catalogue access is independent of the public QR route.
function gymMemberGymIds(PDO $db,array $user): array {
 if(empty($user['login'])||!is_string($user['login'])||!empty($user['temporary'])||isset($_GET['athlete']))return [];
 if(!empty($user['admin'])||($user['account_type']??'athlete')==='club_admin')return gymManagedGymIds($db,$user);
 if(($user['account_type']??'athlete')!=='athlete')return [];
 try{if(gymClubAccessState($db)!=='ready')return [];}catch(RuntimeException $e){return [];}
 return query($db,"SELECT m.gym_id FROM gym_memberships m JOIN accounts a ON a.login=m.account_login JOIN gym_locations g ON g.id=m.gym_id WHERE m.account_login=? AND m.status='active' AND a.active=1 AND a.temporary=0 AND a.account_type='athlete' AND g.archived=0 ORDER BY m.gym_id",$user['login'])->fetchAll(PDO::FETCH_COLUMN);
}
function gymList(PDO $db,bool $admin,?array $gymIds=null): void {
 if($gymIds!==null){
  if(!$gymIds){respond(['gyms'=>[],'machines'=>[]]);return;}
  $marks=implode(',',array_fill(0,count($gymIds),'?'));
  $gyms=query($db,"SELECT id,name,location,archived,revision FROM gym_locations WHERE id IN ($marks)".($admin?"":" AND archived=0")." ORDER BY name,id",...$gymIds)->fetchAll();
  $rows=query($db,"SELECT id,gym_id,data,archived,revision,JSON_LENGTH(photos) AS photo_count FROM gym_equipment WHERE gym_id IN ($marks)".($admin?"":" AND archived=0 AND gym_id IN (SELECT id FROM gym_locations WHERE archived=0)"),...$gymIds)->fetchAll();
  usort($rows,fn($a,$b)=>strcmp($a['id'],$b['id']));
 }else{
  $gyms=query($db,'SELECT id,name,location,archived,revision FROM gym_locations'.($admin?'':' WHERE archived=0').' ORDER BY name,id')->fetchAll();
  $rows=query($db,'SELECT e.id,e.gym_id,e.data,e.archived,e.revision,JSON_LENGTH(e.photos) AS photo_count FROM gym_equipment e JOIN gym_locations g ON g.id=e.gym_id'.($admin?'':' WHERE e.archived=0 AND g.archived=0').' ORDER BY e.id')->fetchAll();
 }
 $presence=null;
 if(!$admin&&(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_instances'")->fetchColumn()){
  $presence=[];
  foreach(query($db,'SELECT equipment_id,COUNT(*) AS n FROM gym_equipment_instances WHERE archived=0 AND presence_confirmed=1 GROUP BY equipment_id')->fetchAll() as $p)$presence[$p['equipment_id']]=(int)$p['n'];
 }
 $active=gymActiveExercises($db);$machines=[];
 $requirementsByGym=[];
 if(!$admin){
  require_once __DIR__.'/equipment-requirements-matcher.php';
  foreach($gyms as $gymRow){
   try{$requirementsByGym[$gymRow['id']]=equipmentRequirementsGymMatches($db,$gymRow['id']);}
   catch(Throwable $e){error_log('Equipment requirements matcher unavailable: '.$e::class);$requirementsByGym[$gymRow['id']]=['state'=>'invalid','managed'=>[],'matches'=>[]];}
  }
 }
 require_once __DIR__.'/equipment-compatibility.php';
 $displayClasses=[];
 try{if(equipmentCompatibilityState($db)==='ready'){
  foreach(query($db,"SELECT l.equipment_id,r.equipment_class FROM gym_equipment_profile_links l JOIN equipment_profiles p ON p.id=l.profile_id AND p.status='active' JOIN equipment_profile_revisions r ON r.profile_id=l.profile_id AND r.revision=l.profile_revision AND r.status='approved' WHERE l.status='confirmed'")->fetchAll() as $link){
   $displayClasses[$link['equipment_id']][]=$link['equipment_class'];
  }
 }}catch(Throwable $e){error_log('Equipment display classification unavailable: '.$e::class);}
 foreach($gyms as &$g){$g['archived']=(bool)$g['archived'];$g['revision']=(int)$g['revision'];}unset($g);
 foreach($rows as $r){$data=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
  if(!$admin&&$presence!==null)$data['quantity']=min((int)$data['quantity'],$presence[$r['id']]??0);
  if(!$admin){
   $compat=$requirementsByGym[$r['gym_id']]??['state'=>'pending','managed'=>[],'matches'=>[]];
   if($compat['state']==='invalid')$data['exerciseIds']=[];
   else{
    $managed=array_fill_keys($compat['managed'],true);
    $data['exerciseIds']=!empty($data['verified'])?array_values(array_filter($data['exerciseIds'],fn($id)=>isset($active[$id])&&!isset($managed[$id]))):[];
    foreach($compat['matches'] as $exerciseId=>$match)
     if(isset($active[$exerciseId])&&in_array($r['id'],$match['equipment_ids'],true))$data['exerciseIds'][]=$exerciseId;
    $data['exerciseIds']=array_values(array_unique($data['exerciseIds']));
   }
  }
  {
   $classes=array_values(array_unique($displayClasses[$r['id']]??[]));
   $data['displayClass']=count($classes)===1&&in_array($classes[0],['dumbbell','standard_loadable_plate'],true)?$classes[0]:null;
  }
  // Preserve raw eligibility; legacy direct links are only a display hint for unmanaged exercises.
  if(!$admin&&$data['displayClass']==='standard_loadable_plate'){
   $legacy=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
   $managed=array_fill_keys($compat['managed'],true);
   $data['displayExerciseIds']=!empty($legacy['verified'])?array_values(array_filter($data['exerciseIds'],fn($id)=>!isset($managed[$id])&&in_array($id,$legacy['exerciseIds'],true))):[];
   foreach($compat['matches'] as $id=>$match)if(in_array($id,$data['exerciseIds'],true)&&in_array($r['id'],$match['direct_plate_ids']??[],true))$data['displayExerciseIds'][]=$id;
   $data['displayExerciseIds']=array_values(array_unique($data['displayExerciseIds']));
  }
  $machines[]=$data+['id'=>$r['id'],'gymId'=>$r['gym_id'],'archived'=>(bool)$r['archived'],'revision'=>(int)$r['revision'],'photoCount'=>(int)$r['photo_count']];
 }
 if(!$admin){
  try{require_once __DIR__.'/gym-promo.php';foreach($gyms as &$g){$g['promotion']=gymPromoForPlacement($db,$g['id'],'gym');$g['programPromotion']=gymPromoForPlacement($db,$g['id'],'program');}unset($g);}
  catch(Throwable $e){error_log('Optional club promotion unavailable');}
 }
 respond(['gyms'=>$gyms,'machines'=>$machines]);
}
function gymReadPhoto(PDO $db): void {
 $id=$_GET['id']??null;$pos=$_GET['position']??null;
 if(!gymId($id)||!is_string($pos)||!preg_match('/^[0-4]$/D',$pos)){fail('Фото не найдено.',404);return;}
 $row=query($db,'SELECT e.photos FROM gym_equipment e JOIN gym_locations g ON g.id=e.gym_id WHERE e.id=? AND e.archived=0 AND g.archived=0',$id)->fetch();
 $src=$row?(json_decode($row['photos'],true)[(int)$pos]??null):null;
 if(!gymPhotoValid($src)){fail('Фото не найдено.',404);return;}
 preg_match('~^data:image/(webp|jpeg);base64,(.+)$~D',$src,$m);
 header('Content-Type: image/'.$m[1]);header('Cache-Control: private, no-store');echo base64_decode($m[2],true);
}
// Admin-only metadata; approved profile revisions and modes are read, never edited.
function gymEquipmentProfileOptions(PDO $db): ?array {
 require_once __DIR__.'/equipment-compatibility.php';
 require_once __DIR__.'/equipment-requirements.php';
 require_once __DIR__.'/equipment-characteristics.php';
 if(equipmentCompatibilityState($db)!=='ready'||equipmentRequirementsState($db)!=='ready')return null;
 $options=[];
 $requirements=query($db,"SELECT r.equipment_role,r.equipment_class,r.profile_id,r.profile_revision,r.configuration_json FROM exercise_equipment_requirements r JOIN exercise_equipment_requirement_sets s ON s.owner=r.owner AND s.exercise_id=r.exercise_id AND s.set_id=r.set_id WHERE s.owner='' AND s.status='approved'")->fetchAll();
 foreach(query($db,"SELECT p.id,r.revision,r.display_name,r.equipment_class,JSON_UNQUOTE(JSON_EXTRACT(r.profile_data,'$.equipment_role')) AS equipment_role FROM equipment_profiles p JOIN equipment_profile_revisions r ON r.profile_id=p.id WHERE p.status='active' AND r.status='approved' ORDER BY r.display_name,p.id,r.revision")->fetchAll() as $r){
  $key=$r['id'].':'.$r['revision'];$conditions=[];
  foreach($requirements as $req){
   if($req['equipment_role']!==null&&$req['equipment_role']!==$r['equipment_role'])continue;
   if($req['equipment_class']!==null&&$req['equipment_class']!==$r['equipment_class'])continue;
   if($req['profile_id']!==null&&($req['profile_id']!==$r['id']||($req['profile_revision']!==null&&(int)$req['profile_revision']!==(int)$r['revision'])))continue;
   $conditions[]=json_decode($req['configuration_json'],true,flags:JSON_THROW_ON_ERROR);
  }
  $options[$key]=['id'=>$r['id'],'revision'=>(int)$r['revision'],'name'=>$r['display_name'],'class'=>$r['equipment_class'],'fields'=>equipmentEditableFields($r['equipment_class'],$conditions),'modes'=>[]];
 }
 foreach(query($db,"SELECT profile_id,profile_revision,mode_id,name FROM equipment_profile_modes WHERE status='approved' ORDER BY name,mode_id")->fetchAll() as $r){
  $key=$r['profile_id'].':'.$r['profile_revision'];
  if(isset($options[$key]))$options[$key]['modes'][]=['id'=>$r['mode_id'],'name'=>$r['name']];
 }
 return array_values($options);
}
function gymEquipmentProfileEditor(PDO $db,?string $id=null): array {
 $profiles=gymEquipmentProfileOptions($db);
 if($profiles===null)return ['available'=>false,'profiles'=>[],'current'=>null];
 $current=null;
 if($id!==null){
  $link=query($db,'SELECT profile_id,profile_revision,status FROM gym_equipment_profile_links WHERE equipment_id=?',$id)->fetch();
  if($link)$current=['id'=>$link['profile_id'],'revision'=>(int)$link['profile_revision'],'status'=>$link['status'],'modes'=>query($db,'SELECT mode_id FROM gym_equipment_mode_config WHERE equipment_id=? AND enabled=1 ORDER BY mode_id',$id)->fetchAll(PDO::FETCH_COLUMN)];
 }
 return ['available'=>true,'profiles'=>$profiles,'current'=>$current];
}
// Called inside the existing model save transaction, after successful revision check.
function gymSaveEquipmentProfile(PDO $db,string $id,stdClass $b,array $user): void {
 if(!property_exists($b,'equipmentProfile'))return;
 require_once __DIR__.'/equipment-compatibility.php';
 require_once __DIR__.'/equipment-requirements.php';
 $p=$b->equipmentProfile;
 if(!($p instanceof stdClass)||!is_string($p->id??null)||!preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/D',$p->id)||!is_int($p->revision??null)||!is_array($p->modes??null)||equipmentCompatibilityState($db)!=='ready'||equipmentRequirementsState($db)!=='ready')gymAccessError('Некорректный профиль оборудования.',400);
 $profile=query($db,"SELECT r.revision FROM equipment_profiles p JOIN equipment_profile_revisions r ON r.profile_id=p.id WHERE p.id=? AND p.status='active' AND r.revision=? AND r.status='approved' FOR UPDATE",$p->id,$p->revision)->fetch();
 if(!$profile)gymAccessError('Профиль не утверждён.',400);
 $modes=query($db,"SELECT mode_id FROM equipment_profile_modes WHERE profile_id=? AND profile_revision=? AND status='approved' FOR UPDATE",$p->id,$p->revision)->fetchAll(PDO::FETCH_COLUMN);
 $seen=[];
 foreach($p->modes as $mode){if(!is_string($mode)||!in_array($mode,$modes,true)||isset($seen[$mode]))gymAccessError('Недопустимый режим оборудования.',400);$seen[$mode]=true;}
 $existing=query($db,'SELECT profile_id,profile_revision,status FROM gym_equipment_profile_links WHERE equipment_id=? FOR UPDATE',$id)->fetch();
 $same=$existing&&$existing['profile_id']===$p->id&&(int)$existing['profile_revision']===$p->revision;
 // A different profile requires replacing its dependent config (FK); same profile preserves row metadata.
 if(!$same)query($db,'DELETE FROM gym_equipment_mode_config WHERE equipment_id=?',$id);
 query($db,"INSERT INTO gym_equipment_profile_links(equipment_id,profile_id,profile_revision,status,match_source,reviewed_by,reviewed_at) VALUES(?,?,?,'confirmed','manual',?,CURRENT_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE profile_id=VALUES(profile_id),profile_revision=VALUES(profile_revision),status='confirmed',match_source='manual',reviewed_by=VALUES(reviewed_by),reviewed_at=VALUES(reviewed_at),revision=revision+1",$id,$p->id,$p->revision,$user['login']);
 foreach($modes as $mode)query($db,"INSERT INTO gym_equipment_mode_config(equipment_id,profile_id,profile_revision,mode_id,enabled,reason) VALUES(?,?,?,?,?,'') ON DUPLICATE KEY UPDATE revision=revision+IF(enabled<>VALUES(enabled),1,0),enabled=VALUES(enabled)",$id,$p->id,$p->revision,$mode,(int)isset($seen[$mode]));
}
function gymAdminSave(PDO $db,stdClass $b,array $user): void {
 $action=$b->action??null;$id=$b->id??null;$rev=$b->revision??null;$archived=$b->archived??null;
 if(!gymId($id)||!is_int($rev)||$rev<0||!is_bool($archived)||!in_array($action,['gym','machine'],true)){fail('Некорректная запись.');return;}
 if($action==='gym'){
  if(empty($user['admin'])){fail('Недостаточно прав.',403);return;}
  if(!gymText($b->name??null,120,true)||!gymText($b->location??null,200)){fail('Проверь название и адрес.');return;}
  $ok=transaction($db,function()use($db,$id,$rev,$archived,$b){
   if($rev===0){if(query($db,'SELECT id FROM gym_locations WHERE id=? FOR UPDATE',$id)->fetchColumn())return false;
    return query($db,'INSERT INTO gym_locations(id,name,location,archived) VALUES(?,?,?,?)',$id,trim($b->name),trim($b->location),(int)$archived)->rowCount()===1;}
   return query($db,'UPDATE gym_locations SET name=?,location=?,archived=?,revision=revision+1 WHERE id=? AND revision=?',trim($b->name),trim($b->location),(int)$archived,$id,$rev)->rowCount()===1;
  });
 }else{
  $gym=$b->gymId??null;if(!gymId($gym)){fail('Выбери зал.');return;}
  try{
   $ok=catalogTransaction($db,function()use($db,$id,$rev,$archived,$b,$gym,$user){
    $data=gymCleanMachine($b,gymActiveExercises($db));if($data===null)return null;
    if(!query($db,'SELECT id FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetchColumn())return null;
    if(!gymCanManage($db,$user,$gym,true))gymAccessError('Зал не найден или нет прав.',404);
     $previousRow=$rev===0?false:query($db,'SELECT gym_id,data FROM gym_equipment WHERE id=? FOR UPDATE',$id)->fetch();
     $previous=$previousRow['gym_id']??false;
     if($previous&&empty($user['admin'])&&$previous!==$gym)gymAccessError('Оборудование не найдено или нет прав.',404);
     $oldData=$previousRow?json_decode($previousRow['data'],true,flags:JSON_THROW_ON_ERROR):[];
     $data=array_replace($oldData,$data);
     if(property_exists($b,'characteristics')){
      if(!($b->characteristics instanceof stdClass))return null;
      $options=gymEquipmentProfileOptions($db);if($options===null)return null;
      $p=$b->equipmentProfile??null;
      if($p===null&&$previousRow){
       $link=query($db,"SELECT profile_id AS id,profile_revision AS revision FROM gym_equipment_profile_links WHERE equipment_id=? AND status='confirmed'",$id)->fetch();
       if($link)$p=(object)['id'=>$link['id'],'revision'=>(int)$link['revision']];
      }
      $fields=null;
      foreach($options as $option)if($p instanceof stdClass&&$option['id']===($p->id??null)&&$option['revision']===($p->revision??null)){$fields=$option['fields'];break;}
      if($fields===null)return null;
      foreach(get_object_vars($b->characteristics) as $key=>$value)if(!array_key_exists($key,$fields))return null;
      $data['characteristics']=equipmentMergeCharacteristicEdits((array)($oldData['characteristics']??[]),$b->characteristics,$fields);
      if($data['characteristics']===null)return null;
     }

    $json=encodeJson($data);$photos=encodeJson($b->photos);
    if($rev===0){if(query($db,'SELECT id FROM gym_equipment WHERE id=? FOR UPDATE',$id)->fetchColumn())return false;
     $saved=query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos,archived) VALUES(?,?,?,?,?)',$id,$gym,$json,$photos,(int)$archived)->rowCount()===1;
     if($saved)gymSaveEquipmentProfile($db,$id,$b,$user);if($saved&&!$archived)gymProvisionPendingInstances($db,$id,(int)$data['quantity']);return $saved;}
    if($previous&&$previous!==$gym&&(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_instances'")->fetchColumn()&&query($db,'SELECT id FROM gym_equipment_instances WHERE equipment_id=? LIMIT 1 FOR UPDATE',$id)->fetchColumn())return false;
    if((int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_instances'")->fetchColumn()){
     $activeInstances=(int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND archived=0',$id)->fetchColumn();
     if($data['quantity']<$activeInstances)gymAccessError('Нельзя уменьшить количество ниже числа существующих экземпляров без выбора удаляемых экземпляров.',409);
    }
    $saved=query($db,'UPDATE gym_equipment SET gym_id=?,data=?,photos=?,archived=?,revision=revision+1 WHERE id=? AND revision=?',$gym,$json,$photos,(int)$archived,$id,$rev)->rowCount()===1;
    if($saved)gymSaveEquipmentProfile($db,$id,$b,$user);if($saved&&!$archived)gymProvisionPendingInstances($db,$id,(int)$data['quantity']);return $saved;
   });
  }catch(DomainException $e){fail($e->getMessage(),$e->getCode());return;}
 }
 if($ok===null){fail('Проверь поля, фотографии и подтверждённые упражнения.');return;}
 if(!$ok){fail('Запись уже изменена. Обнови каталог.',409);return;}
 respond(['id'=>$id,'revision'=>$rev+1]);
}
// Caller holds the club and model locks in the catalog transaction.
function gymProvisionPendingInstances(PDO $db,string $id,int $quantity): void {
 if(!(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_instances'")->fetchColumn())return;
 $active=(int)query($db,'SELECT COUNT(*) FROM gym_equipment_instances WHERE equipment_id=? AND archived=0',$id)->fetchColumn();
 $count=max(0,$quantity-$active);
 if(!$count)return;
 $key=bin2hex(random_bytes(16));
 $key=substr($key,0,8).'-'.substr($key,8,4).'-4'.substr($key,13,3).'-8'.substr($key,17,3).'-'.substr($key,20,12);
 for($i=1;$i<=$count;$i++)query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone,presence_confirmed) VALUES(?,?,?,?,?,0)',bin2hex(random_bytes(16)),$id,$key,$i,'');
}
function gymEndpoint(PDO $db,array $user,string $path,bool $post,stdClass $body): void {
 require_once __DIR__.'/gym-club-access.php';
 if($path==='/api/gym/admin'&&(!empty($user['temporary'])||!gymCanManageAny($db,$user))){fail('Недостаточно прав.',403);return;}
 if(!gymSchemaReady($db)){fail('Каталог оборудования ещё не установлен.',503);return;}
 if($path==='/api/gym'&&!$post){gymList($db,false,gymMemberGymIds($db,$user));return;}
 if($path==='/api/gym/photo'&&!$post){
  $id=$_GET['id']??null;
  $gym=gymId($id)?query($db,'SELECT gym_id FROM gym_equipment WHERE id=?',$id)->fetchColumn():false;
  if(!is_string($gym)||!in_array($gym,gymMemberGymIds($db,$user),true)){fail('Фото не найдено.',404);return;}
  gymReadPhoto($db);return;
 }
 if($path==='/api/gym/admin'){
  if($post){gymAdminSave($db,$body,$user);return;}
  if(($_GET['profiles']??null)==='1'){respond(['profileEditor'=>gymEquipmentProfileEditor($db)]);return;}
  if(isset($_GET['id'])){
   if(!gymId($_GET['id'])){fail('Некорректный ID.');return;}
   $r=query($db,'SELECT gym_id,photos FROM gym_equipment WHERE id=?',$_GET['id'])->fetch();
   if(!$r||!gymCanManage($db,$user,$r['gym_id'])){fail('Тренажёр не найден.',404);return;}
   respond(['photos'=>json_decode($r['photos'],true,flags:JSON_THROW_ON_ERROR),'profileEditor'=>gymEquipmentProfileEditor($db,$_GET['id'])]);return;
  }
  gymList($db,true,!empty($user['admin'])?null:gymManagedGymIds($db,$user));return;
 }
 fail('Раздел недоступен.',404);
}
// Read-only preflight refuses partial or incompatible prior installations.
function gymMigrationState(PDO $db): string {
 $tables=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('gym_locations','gym_equipment')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==2||($tables['gym_locations']??null)!=='InnoDB'||($tables['gym_equipment']??null)!=='InnoDB')throw new RuntimeException('Partial or incompatible gym schema');
 $expected=['gym_locations'=>['id'=>'varchar(64)','name'=>'varchar(120)','location'=>'varchar(200)','archived'=>'tinyint(1)','revision'=>'int unsigned'],'gym_equipment'=>['id'=>'varchar(64)','gym_id'=>'varchar(64)','data'=>'json','photos'=>'json','archived'=>'tinyint(1)','revision'=>'int unsigned']];
 $actual=[];
 foreach(query($db,"SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('gym_locations','gym_equipment')")->fetchAll() as $row){
  if($row['IS_NULLABLE']!=='NO'||(in_array($row['COLUMN_NAME'],['id','gym_id'],true)&&$row['COLLATION_NAME']!=='ascii_bin'))throw new RuntimeException('Gym column mismatch');
  $actual[$row['TABLE_NAME']][$row['COLUMN_NAME']]=strtolower($row['COLUMN_TYPE']);
 }
 if($actual!=$expected)throw new RuntimeException('Gym column type mismatch');
 foreach(array_keys($expected) as $table){
  $pk=query($db,"SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX",$table)->fetchAll(PDO::FETCH_COLUMN);
  if($pk!==['id'])throw new RuntimeException('Gym primary key mismatch');
 }
 $fk=query($db,"SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment' AND COLUMN_NAME='gym_id' AND REFERENCED_TABLE_NAME='gym_locations' AND REFERENCED_COLUMN_NAME='id'")->fetchColumn();
 if((int)$fk!==1)throw new RuntimeException('Gym foreign key mismatch');
 return 'ready';
}
function gymSeedData(): array {
 $items=json_decode(file_get_contents(__DIR__.'/gym-seed.json'),true,flags:JSON_THROW_ON_ERROR);
 if(count($items)!==4)throw new RuntimeException('Expected four seed machines');
 $ids=[];
 foreach($items as &$item){
  $id=$item['id']??null;
  if(!is_string($id)||!preg_match('/^boomerang-00[1-4]$/D',$id)||isset($ids[$id]))throw new RuntimeException('Unexpected seed ID');
  $ids[$id]=true;$photos=[];
  for($i=1;$i<=2;$i++){
   $path=__DIR__.'/gym-seed-media/'.$id.'-'.$i.'.webp';
   if(!is_file($path)||is_link($path))throw new RuntimeException('Seed photo missing');
   $bin=file_get_contents($path);
   $src='data:image/webp;base64,'.base64_encode($bin);
   if(!gymPhotoValid($src))throw new RuntimeException('Invalid seed photo');
   $photos[]=$src;
  }
  $item['photos']=$photos;
  if(gymCleanMachine((object)$item,[])===null||$item['verified'])throw new RuntimeException('Invalid provisional seed');
 }
 unset($item);
 return $items;
}
function gymInstall(PDO $db): void {
 $items=gymSeedData();
 $state=gymMigrationState($db);
 if($state==='pending'){
  foreach(explode(';',file_get_contents(__DIR__.'/gym.sql')) as $sql)if(trim($sql)!=='')$db->exec($sql);
 }
 if(gymMigrationState($db)!=='ready')throw new RuntimeException('Gym schema not ready after migration');
 transaction($db,function()use($db,$items){
  query($db,"INSERT INTO gym_locations(id,name,location) VALUES('boomerang','Бумеранг','') ON DUPLICATE KEY UPDATE id=id");
  foreach($items as $item){$id=$item['id'];$photos=$item['photos'];unset($item['id'],$item['photos']);query($db,"INSERT INTO gym_equipment(id,gym_id,data,photos) VALUES(?,'boomerang',?,?) ON DUPLICATE KEY UPDATE id=id",$id,encodeJson($item),encodeJson($photos));}
 });
}
