<?php
declare(strict_types=1);
// Only called by CLI from a trusted temporary directory; never a public endpoint.
function gymLinkUpdate(PDO $db,array $plan,bool $apply): array {
 if(gymMigrationState($db)!=='ready')throw new RuntimeException('Gym schema not ready');
 $expected=['boomerang-001'=>['default-chest-press','ext-ad53b953d70798b69014'],'boomerang-002'=>['default-chest-press'],'boomerang-003'=>['default-chest-press'],'boomerang-004'=>['default-chest-press']];
 if(array_column($plan,'id')!==array_keys($expected))throw new RuntimeException('Unexpected equipment IDs');
 $normalize=function(array $data): array {ksort($data);return $data;};
 $work=function()use($db,$plan,$apply,$expected,$normalize){
  if($apply&&(int)query($db,'SELECT id FROM catalog_guard WHERE id=1 FOR UPDATE')->fetchColumn()!==1)throw new RuntimeException('Catalog guard missing');
  $gym=query($db,"SELECT archived FROM gym_locations WHERE id='boomerang'".($apply?' FOR UPDATE':''))->fetch();
  if(!$gym||(bool)$gym['archived'])throw new RuntimeException('Gym missing or archived');
  $active=gymActiveExercises($db);$updates=[];$links=0;$already=0;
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
  if($apply)foreach($updates as $u){
   if(query($db,"UPDATE gym_equipment SET data=?,revision=revision+1 WHERE id=? AND revision=? AND gym_id='boomerang' AND archived=0",encodeJson($u['data']),$u['id'],$u['revision'])->rowCount()!==1)throw new RuntimeException('Equipment revision conflict');
  }
  return ['pending'=>count($updates),'already'=>$already,'links'=>$links];
 };
 if($apply)return transaction($db,$work);
 $db->exec('START TRANSACTION READ ONLY');
 try{$result=$work();$db->rollBack();return $result;}catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
if(PHP_SAPI==='cli'&&realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 ini_set('display_errors','0');
 try{
  if($argc!==4||!in_array($argv[1],['--preview','--apply'],true))throw new RuntimeException('Invalid mode');
  $private=realpath($argv[2]);
  if(!$private||!is_dir($private)||!is_file($private.'/config.php')||is_link($private.'/config.php'))throw new RuntimeException('Invalid private directory');
  require_once $private.'/storage.php';
  require_once $private.'/gym.php';
  $db=connectDatabase(require $private.'/config.php');
  $plan=json_decode(file_get_contents($argv[3]),true,flags:JSON_THROW_ON_ERROR);
  $apply=$argv[1]==='--apply';
  $r=gymLinkUpdate($db,$plan,$apply);
  echo 'GYM_LINKS_PENDING='.$r['pending']."\n".'GYM_LINKS_ALREADY='.$r['already']."\n".'GYM_LINKS_TOTAL='.$r['links']."\n";
  echo $apply?"GYM_LINKS_APPLY_OK\n":"GYM_LINKS_PREVIEW_OK\n";
 }catch(Throwable $e){fwrite(STDERR,"GYM_LINKS_FAILED; check active exercises and equipment revisions\n");exit(1);}
}
