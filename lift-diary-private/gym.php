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
function gymList(PDO $db,bool $admin): void {
 $gyms=query($db,'SELECT id,name,location,archived,revision FROM gym_locations'.($admin?'':' WHERE archived=0').' ORDER BY name,id')->fetchAll();
 $rows=query($db,'SELECT e.id,e.gym_id,e.data,e.archived,e.revision,JSON_LENGTH(e.photos) AS photo_count FROM gym_equipment e JOIN gym_locations g ON g.id=e.gym_id'.($admin?'':' WHERE e.archived=0 AND g.archived=0').' ORDER BY e.id')->fetchAll();
 $active=gymActiveExercises($db);$machines=[];
 foreach($gyms as &$g){$g['archived']=(bool)$g['archived'];$g['revision']=(int)$g['revision'];}unset($g);
 foreach($rows as $r){$data=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
  if(!$admin)$data['exerciseIds']=!empty($data['verified'])?array_values(array_filter($data['exerciseIds'],fn($id)=>isset($active[$id]))):[];
  $machines[]=$data+['id'=>$r['id'],'gymId'=>$r['gym_id'],'archived'=>(bool)$r['archived'],'revision'=>(int)$r['revision'],'photoCount'=>(int)$r['photo_count']];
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
function gymAdminSave(PDO $db,stdClass $b): void {
 $action=$b->action??null;$id=$b->id??null;$rev=$b->revision??null;$archived=$b->archived??null;
 if(!gymId($id)||!is_int($rev)||$rev<0||!is_bool($archived)||!in_array($action,['gym','machine'],true)){fail('Некорректная запись.');return;}
 if($action==='gym'){
  if(!gymText($b->name??null,120,true)||!gymText($b->location??null,200)){fail('Проверь название и адрес.');return;}
  $ok=transaction($db,function()use($db,$id,$rev,$archived,$b){
   if($rev===0){if(query($db,'SELECT id FROM gym_locations WHERE id=? FOR UPDATE',$id)->fetchColumn())return false;
    return query($db,'INSERT INTO gym_locations(id,name,location,archived) VALUES(?,?,?,?)',$id,trim($b->name),trim($b->location),(int)$archived)->rowCount()===1;}
   return query($db,'UPDATE gym_locations SET name=?,location=?,archived=?,revision=revision+1 WHERE id=? AND revision=?',trim($b->name),trim($b->location),(int)$archived,$id,$rev)->rowCount()===1;
  });
 }else{
  $gym=$b->gymId??null;if(!gymId($gym)){fail('Выбери зал.');return;}
  $ok=catalogTransaction($db,function()use($db,$id,$rev,$archived,$b,$gym){
   $data=gymCleanMachine($b,gymActiveExercises($db));if($data===null)return null;
   if(!query($db,'SELECT id FROM gym_locations WHERE id=? FOR UPDATE',$gym)->fetchColumn())return null;
   $json=encodeJson($data);$photos=encodeJson($b->photos);
   if($rev===0){if(query($db,'SELECT id FROM gym_equipment WHERE id=? FOR UPDATE',$id)->fetchColumn())return false;
    return query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos,archived) VALUES(?,?,?,?,?)',$id,$gym,$json,$photos,(int)$archived)->rowCount()===1;}
   return query($db,'UPDATE gym_equipment SET gym_id=?,data=?,photos=?,archived=?,revision=revision+1 WHERE id=? AND revision=?',$gym,$json,$photos,(int)$archived,$id,$rev)->rowCount()===1;
  });
 }
 if($ok===null){fail('Проверь поля, фотографии и подтверждённые упражнения.');return;}
 if(!$ok){fail('Запись уже изменена. Обнови каталог.',409);return;}
 respond(['id'=>$id,'revision'=>$rev+1]);
}
function gymEndpoint(PDO $db,array $user,string $path,bool $post,stdClass $body): void {
 if($path==='/api/gym/admin'&&!$user['admin']){fail('Недостаточно прав.',403);return;}
 if(!gymSchemaReady($db)){fail('Каталог оборудования ещё не установлен.',503);return;}
 if($path==='/api/gym'&&!$post){gymList($db,false);return;}
 if($path==='/api/gym/photo'&&!$post){gymReadPhoto($db);return;}
 if($path==='/api/gym/admin'){
  if($post){gymAdminSave($db,$body);return;}
  if(isset($_GET['id'])){
   if(!gymId($_GET['id'])){fail('Некорректный ID.');return;}
   $r=query($db,'SELECT photos FROM gym_equipment WHERE id=?',$_GET['id'])->fetch();
   if(!$r){fail('Тренажёр не найден.',404);return;}
   respond(['photos'=>json_decode($r['photos'],true,flags:JSON_THROW_ON_ERROR)]);return;
  }
  gymList($db,true);return;
 }
 fail('Раздел недоступен.',404);
}
function gymInstall(PDO $db): void {
 foreach(explode(';',file_get_contents(__DIR__.'/gym.sql')) as $sql)if(trim($sql)!=='')$db->exec($sql);
 $items=json_decode(file_get_contents(__DIR__.'/gym-seed.json'),true,flags:JSON_THROW_ON_ERROR);
 transaction($db,function()use($db,$items){
  query($db,"INSERT IGNORE INTO gym_locations(id,name,location) VALUES('boomerang','Бумеранг','')");
  foreach($items as $item){$id=$item['id'];unset($item['id']);query($db,"INSERT IGNORE INTO gym_equipment(id,gym_id,data,photos) VALUES(?,'boomerang',?,'[]')",$id,encodeJson($item));}
 });
}
