<?php
declare(strict_types=1);
// Only called by CLI from a trusted temporary directory; never a public endpoint.
function gymLinkUpdate(PDO $db,array $plan,bool $apply,array $exercises): array {
 if(gymMigrationState($db)!=='ready')throw new RuntimeException('Gym schema not ready');
 $expected=['boomerang-001'=>['default-chest-press','ext-ad53b953d70798b69014','gym-lever-incline-press','gym-lever-single-arm-press','gym-lever-pulldown','gym-lever-single-arm-pulldown'],'boomerang-002'=>['default-chest-press','gym-lever-single-arm-press'],'boomerang-003'=>['default-chest-press','gym-lever-single-arm-press'],'boomerang-004'=>['default-chest-press']];
 if(array_column($plan,'id')!==array_keys($expected))throw new RuntimeException('Unexpected equipment IDs');
 $normalize=function(array $data): array {ksort($data);return $data;};
 $work=function()use($db,$plan,$apply,$expected,$normalize,$exercises){
  if($apply&&(int)query($db,'SELECT id FROM catalog_guard WHERE id=1 FOR UPDATE')->fetchColumn()!==1)throw new RuntimeException('Catalog guard missing');
  $gym=query($db,"SELECT archived FROM gym_locations WHERE id='boomerang'".($apply?' FOR UPDATE':''))->fetch();
  if(!$gym||(bool)$gym['archived'])throw new RuntimeException('Gym missing or archived');
  $active=gymActiveExercises($db);$updates=[];$links=0;$already=0;
  $expectedNew=['gym-lever-incline-press','gym-lever-decline-press','gym-lever-single-arm-press','gym-lever-pulldown','gym-lever-single-arm-pulldown'];
  if(array_column($exercises,'id')!==$expectedNew)throw new RuntimeException('Unexpected new exercise IDs');
  $columns=query($db,"SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='exercises' AND COLUMN_NAME IN ('tracking','muscle_detail')")->fetchAll(PDO::FETCH_COLUMN);
  if(count($columns)!==2)throw new RuntimeException('Exercise tracking or muscle metadata schema missing');
  $new=[];
  foreach($exercises as $e){
   if(!exerciseId($e['id'])||!textWithin($e['name'],100)||!textWithin($e['description'],600)||!in_array($e['group'],['Грудь','Спина'],true)||$e['tracking']!=='strength')throw new RuntimeException('Invalid new exercise');
   $canonical=canonicalExercise($e['name']);
   $muscles=validateMuscleDetail(array_map(fn($m)=>(object)$m,$e['muscleDetail']),$e['group']);
   $found=query($db,"SELECT id,name,canonical,muscle,description,tracking,muscle_detail,archived FROM exercises WHERE owner='' AND (id=? OR canonical=?)",$e['id'],$canonical)->fetchAll();
   if($found){
    if(count($found)!==1)throw new RuntimeException('New exercise identity conflict');
    $r=$found[0];
    $sortRoles=function($v){$v=json_decode($v,true,flags:JSON_THROW_ON_ERROR);foreach($v as &$m)ksort($m);unset($m);return $v;};
    if($r['id']!==$e['id']||$r['name']!==$e['name']||$r['canonical']!==$canonical||$r['muscle']!==$e['group']||$r['description']!==$e['description']||$r['tracking']!==$e['tracking']||(int)$r['archived']!==0||$r['muscle_detail']===null||$sortRoles($r['muscle_detail'])!==$sortRoles($muscles))throw new RuntimeException('New exercise exists with different data; refusing overwrite');
   }else $new[]=[$e['id'],$e['name'],$canonical,$e['group'],$e['description'],$muscles,$e['tracking']];
   $active[$e['id']]=true;
  }
  foreach($plan as $entry){
   $id=$entry['id'];$before=$entry['before'];$after=$entry['after'];
   if(($before['verified']??null)!==false||($before['exerciseIds']??null)!==[]||($after['verified']??null)!==true||($after['exerciseIds']??null)!==$expected[$id])throw new RuntimeException('Unexpected link set');
   foreach(['brand','zone','quantity','groups','resistance'] as $k)if($before[$k]!==$after[$k])throw new RuntimeException('Unexpected equipment field change');
   $row=query($db,'SELECT gym_id,data,photos,revision,archived FROM gym_equipment WHERE id=?'.($apply?' FOR UPDATE':''),$id)->fetch();
   if(!$row||$row['gym_id']!=='boomerang'||(bool)$row['archived'])throw new RuntimeException('Equipment missing or archived');
   $old=json_decode($row['data'],true,flags:JSON_THROW_ON_ERROR);
   $photos=json_decode($row['photos'],true,flags:JSON_THROW_ON_ERROR);
   $clean=gymCleanMachine((object)($after+['photos'=>$photos]),$active);
   if($clean===null||$normalize($clean)!==$normalize($after))throw new RuntimeException('Invalid equipment fields or inactive exercise');
   $links+=count($after['exerciseIds']);
   if($normalize($old)===$normalize($after)){$already++;continue;}
   if((int)$row['revision']!==1||$normalize($old)!==$normalize($before))throw new RuntimeException('Equipment modified since initial installation; refusing overwrite');
   $updates[]=['id'=>$id,'data'=>$clean,'revision'=>(int)$row['revision']];
  }
  if($apply)foreach($new as $e){
   if(query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description,muscle_detail,tracking) VALUES('',?,?,?,?,?,?,?)",...$e)->rowCount()!==1)throw new RuntimeException('Exercise insert conflict');
  }
  if($apply)foreach($updates as $u){
   if(query($db,"UPDATE gym_equipment SET data=?,revision=revision+1 WHERE id=? AND revision=? AND gym_id='boomerang' AND archived=0",encodeJson($u['data']),$u['id'],$u['revision'])->rowCount()!==1)throw new RuntimeException('Equipment revision conflict');
  }
  return ['pending'=>count($updates),'already'=>$already,'links'=>$links,'newExercises'=>count($new)];
 };
 if($apply)return transaction($db,$work);
 $db->exec('START TRANSACTION READ ONLY');
 try{$result=$work();$db->rollBack();return $result;}catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
if(PHP_SAPI==='cli'&&realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 ini_set('display_errors','0');
 try{
  if($argc!==5||!in_array($argv[1],['--preview','--apply'],true))throw new RuntimeException('Invalid mode');
  $private=realpath($argv[2]);
  if(!$private||!is_dir($private)||!is_file($private.'/config.php')||is_link($private.'/config.php'))throw new RuntimeException('Invalid private directory');
  require_once $private.'/storage.php';
  require_once $private.'/gym.php';
  require_once $private.'/muscle-classification.php';
  $db=connectDatabase(require $private.'/config.php');
  $plan=json_decode(file_get_contents($argv[3]),true,flags:JSON_THROW_ON_ERROR);
  $apply=$argv[1]==='--apply';
  $exercises=json_decode(file_get_contents($argv[4]),true,flags:JSON_THROW_ON_ERROR);
  $r=gymLinkUpdate($db,$plan,$apply,$exercises);
  echo 'GYM_LINKS_PENDING='.$r['pending']."\n".'GYM_LINKS_ALREADY='.$r['already']."\n".'GYM_LINKS_TOTAL='.$r['links']."\n";
  echo 'GYM_NEW_EXERCISES_PENDING='.$r['newExercises']."\n";
  echo $apply?"GYM_LINKS_APPLY_OK\n":"GYM_LINKS_PREVIEW_OK\n";
 }catch(Throwable $e){fwrite(STDERR,"GYM_LINKS_FAILED; check active exercises and equipment revisions\n");exit(1);}
}
