<?php
declare(strict_types=1);
// Explicit additive import; never modify existing equipment or photos.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/../lift-diary-private/storage.php';
require_once __DIR__.'/../lift-diary-private/gym.php';
function gymBatchPlan(PDO $db,array $items): array {
 if(gymMigrationState($db)!=='ready')throw new RuntimeException('Gym schema not ready');
 if(!query($db,"SELECT id FROM gym_locations WHERE id='boomerang' AND archived=0")->fetchColumn())throw new RuntimeException('Gym unavailable');
 $rows=query($db,"SELECT id,gym_id,data,archived FROM gym_equipment ORDER BY id")->fetchAll();
 $existing=[];foreach($rows as $r)$existing[$r['id']]=$r;
 $normalize=fn($s)=>mb_strtolower(trim(preg_replace('/\s+/u',' ',$s)),'UTF-8');
 $seen=[];$new=[];$skipped=0;
 foreach($items as $i=>$item){
  $expected='boomerang-'.str_pad((string)($i+5),3,'0',STR_PAD_LEFT);
  if(($item['id']??null)!==$expected||isset($seen[$expected])||($item['verified']??null)!==false||($item['photos']??null)!==[]||($item['exerciseIds']??null)!==[])throw new RuntimeException('Invalid batch');
  $data=gymCleanMachine((object)$item,[]);if($data===null)throw new RuntimeException('Invalid equipment fields');
  $seen[$expected]=true;
  if(isset($existing[$expected])){
   $r=$existing[$expected];$old=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
   if($r['gym_id']!=='boomerang'||$normalize($old['name'])!==$normalize($data['name']))throw new RuntimeException('Occupied ID: '.$expected);
   $skipped++;continue;
  }
  foreach($rows as $r){
   if($r['gym_id']!=='boomerang')continue;
   $old=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
   if($normalize($old['name'])===$normalize($data['name'])||($data['brand']!==''&&$data['model']!==''&&$normalize($old['brand'])===$normalize($data['brand'])&&$normalize($old['model'])===$normalize($data['model'])))throw new RuntimeException('Possible duplicate: '.$expected);
  }
  $new[$expected]=$data;
 }
 if(count($items)!==24)throw new RuntimeException('Expected 24 items');
 return [$new,$skipped];
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 try{
  if(!in_array($argv[1]??null,['--preview','--apply'],true)||$argc>3)throw new RuntimeException('Use --preview or --apply [config path]');
  $db=connectDatabase(require($argv[2]??__DIR__.'/../lift-diary-private/config.php'));
  $items=json_decode(file_get_contents(__DIR__.'/gym-equipment-batch-005-028.json'),true,flags:JSON_THROW_ON_ERROR);
  if($argv[1]==='--preview'){
   $db->exec('START TRANSACTION READ ONLY');
   try{[$new,$skipped]=gymBatchPlan($db,$items);}finally{$db->rollBack();}
  }else{
   [$new,$skipped]=catalogTransaction($db,function()use($db,$items){
    query($db,"SELECT id FROM gym_locations WHERE id='boomerang' FOR UPDATE");
    query($db,"SELECT id FROM gym_equipment WHERE gym_id='boomerang' FOR UPDATE")->fetchAll();
    [$new,$skipped]=gymBatchPlan($db,$items);
    foreach($new as $id=>$data)query($db,"INSERT INTO gym_equipment(id,gym_id,data,photos) VALUES(?,'boomerang',?,'[]')",$id,encodeJson($data));
    return [$new,$skipped];
   });
  }
  echo 'GYM_BATCH_NEW='.count($new)."\nGYM_BATCH_EXISTING=".$skipped."\nGYM_BATCH_".($argv[1]==='--preview'?'PREVIEW':'APPLY')."_OK\n";
 }catch(Throwable $e){fwrite(STDERR,"GYM_BATCH_FAILED: ".$e->getMessage()."\n");exit(1);}
}
