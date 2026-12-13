<?php
declare(strict_types=1);
// Additive import for the existing gym catalog. No HTTP entry point.
function gymInventoryImport(PDO $db,array $p,bool $apply):array {
 if(gymMigrationState($db)!=='ready'||($p['gymId']??null)!=='boomerang')throw new RuntimeException('Invalid gym or schema');
 $expected=array_map(fn($i)=>sprintf('boomerang-%03d',$i),range(5,28));
 if(array_column($p['machines'],'id')!==$expected||count($p['exercises'])!==9)throw new RuntimeException('Invalid inventory');
 $work=function()use($db,$p,$apply){
  if($apply&&(int)query($db,'SELECT id FROM catalog_guard WHERE id=1 FOR UPDATE')->fetchColumn()!==1)throw new RuntimeException('Catalog guard missing');
  $gym=query($db,"SELECT archived FROM gym_locations WHERE id='boomerang'".($apply?' FOR UPDATE':''))->fetch();
  if(!$gym||(bool)$gym['archived'])throw new RuntimeException('Gym missing or archived');
  $active=gymActiveExercises($db);$new=[];$pending=[];$existing=0;$links=0;$seen=[];
  $normalize=function(array $v):array {ksort($v);return $v;};
  foreach($p['exercises'] as $e){
   if(!exerciseId($e['id'])||!str_starts_with($e['id'],'gym-')||isset($seen[$e['id']])||!textWithin($e['name'],100)||!textWithin($e['description'],600)||!in_array($e['group'],GYM_GROUPS,true)||$e['tracking']!=='strength')throw new RuntimeException('Invalid exercise');
   $seen[$e['id']]=true;$canonical=canonicalExercise($e['name']);
   $muscles=validateMuscleDetail(array_map(fn($m)=>(object)$m,$e['muscleDetail']),$e['group']);
   $found=query($db,"SELECT id,name,canonical,muscle,description,tracking,muscle_detail,archived FROM exercises WHERE owner='' AND (id=? OR canonical=?)",$e['id'],$canonical)->fetchAll();
   if($found){
    if(count($found)!==1)throw new RuntimeException('Exercise identity conflict');
    $r=$found[0];$roles=function($s){$a=json_decode($s,true,flags:JSON_THROW_ON_ERROR);foreach($a as &$m)ksort($m);unset($m);return $a;};
    if($r['id']!==$e['id']||$r['name']!==$e['name']||$r['canonical']!==$canonical||$r['muscle']!==$e['group']||$r['description']!==$e['description']||$r['tracking']!==$e['tracking']||(int)$r['archived']!==0||$r['muscle_detail']===null||$roles($r['muscle_detail'])!==$roles($muscles))throw new RuntimeException('Exercise conflict: '.$e['id']);
   }else $new[]=[$e['id'],$e['name'],$canonical,$e['group'],$e['description'],$muscles,$e['tracking']];
   $active[$e['id']]=true;
  }
  $current=query($db,"SELECT id,data FROM gym_equipment WHERE gym_id='boomerang'".($apply?' FOR UPDATE':''))->fetchAll();
  foreach($p['machines'] as $m){
   $id=$m['id'];unset($m['id']);$clean=gymCleanMachine((object)($m+['photos'=>[]]),$active);
   if($clean===null||$normalize($clean)!==$normalize($m))throw new RuntimeException('Invalid or inactive links: '.$id);
   $links+=count($clean['exerciseIds']);
   $old=query($db,'SELECT gym_id,data,archived FROM gym_equipment WHERE id=?'.($apply?' FOR UPDATE':''),$id)->fetch();
   if($old){
    if($old['gym_id']!=='boomerang'||(bool)$old['archived']||$normalize(json_decode($old['data'],true,flags:JSON_THROW_ON_ERROR))!==$normalize($clean))throw new RuntimeException('Equipment conflict: '.$id);
    $existing++;continue;
   }
   foreach($current as $r){
    $d=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
    if(canonicalExercise($d['name'])===canonicalExercise($clean['name']))throw new RuntimeException('Possible duplicate: '.$id);
   }
   $pending[]=[$id,encodeJson($clean)];
  }
  if($apply){
   foreach($new as $e)if(query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description,muscle_detail,tracking) VALUES('',?,?,?,?,?,?,?)",...$e)->rowCount()!==1)throw new RuntimeException('Exercise insert conflict');
   foreach($pending as $m)if(query($db,"INSERT INTO gym_equipment(id,gym_id,data,photos) VALUES(?,'boomerang',?,'[]')",...$m)->rowCount()!==1)throw new RuntimeException('Equipment insert conflict');
  }
  return ['pending'=>count($pending),'existing'=>$existing,'links'=>$links,'newExercises'=>count($new)];
 };
 if($apply)return transaction($db,$work);
 $db->exec('START TRANSACTION READ ONLY');
 try{$r=$work();$db->rollBack();return $r;}catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
if(PHP_SAPI==='cli'&&realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 ini_set('display_errors','0');
 try{
  if($argc!==3||!in_array($argv[1],['--preview','--apply'],true))throw new RuntimeException('Usage: gym-inventory-import.php --preview|--apply PRIVATE_DIR');
  $private=realpath($argv[2]);
  if(!$private||!is_file($private.'/config.php')||is_link($private.'/config.php'))throw new RuntimeException('Invalid private directory');
  require_once $private.'/storage.php';require_once $private.'/gym.php';require_once $private.'/muscle-classification.php';
  $p=json_decode(file_get_contents(__DIR__.'/gym-inventory-005-028.json'),true,flags:JSON_THROW_ON_ERROR);
  $r=gymInventoryImport(connectDatabase(require $private.'/config.php'),$p,$argv[1]==='--apply');
  echo json_encode($r,JSON_THROW_ON_ERROR)."\n";
 }catch(Throwable $e){fwrite(STDERR,"GYM_INVENTORY_FAILED; review schema, IDs and conflicts\n");exit(1);}
}
