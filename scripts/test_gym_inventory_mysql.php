<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/gym.php';
require __DIR__.'/../lift-diary-private/muscle-classification.php';
require __DIR__.'/gym-inventory-import.php';
function inventoryCheck(bool $ok,string $m):void {if(!$ok)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
query($db,'INSERT IGNORE INTO catalog_guard(id) VALUES(1)');
$p=json_decode(file_get_contents(__DIR__.'/gym-inventory-005-028.json'),true,flags:JSON_THROW_ON_ERROR);
$newIds=array_column($p['exercises'],'id');$links=array_unique(array_merge(...array_column($p['machines'],'exerciseIds')));$added=[];
$all=fn()=>query($db,'SELECT id,gym_id,data,photos,revision,archived FROM gym_equipment ORDER BY id')->fetchAll();
$initial=$all();
foreach(array_diff($links,$newIds) as $id){
 if(query($db,"SELECT id FROM exercises WHERE owner='' AND id=?",$id)->fetchColumn())continue;
 $name='Fixture '.$id;
 query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description) VALUES('',?,?,?,?,?)",$id,$name,canonicalExercise($name),'Грудь','Synthetic fixture');
 $added[]=$id;
}
$countNew=function()use($db,$newIds){$n=0;foreach($newIds as $id)$n+=(int)query($db,"SELECT COUNT(*) FROM exercises WHERE owner='' AND id=?",$id)->fetchColumn();return $n;};
inventoryCheck($countNew()===0,'Unexpected existing proposed exercise');
$temp=sys_get_temp_dir().'/gym-inventory-fixture-'.bin2hex(random_bytes(8));mkdir($temp,0700);
try{
 $fixture=__DIR__.'/../lift-diary-private/gym-seed-media/boomerang-001-1.webp';
 foreach($p['machines'] as $m)copy($fixture,$temp.'/'.$m['id'].'-1.webp');
 $media=gymInventoryMedia($temp,array_column($p['machines'],'id'));
 unlink($temp.'/boomerang-028-1.webp');
 try{gymInventoryMedia($temp,array_column($p['machines'],'id'));throw new LogicException('Expected missing media');}catch(RuntimeException $e){inventoryCheck(str_contains($e->getMessage(),'Missing equipment media'),'Wrong media failure');}
}finally{foreach(glob($temp.'/*') as $f)unlink($f);rmdir($temp);}
$expected=['pending'=>24,'existing'=>0,'links'=>76,'newExercises'=>9];
inventoryCheck(gymInventoryImport($db,$p,false,$media)===$expected,'Preview count');
inventoryCheck($all()===$initial&&$countNew()===0,'Preview modified data');
$bad=$p;$bad['machines'][23]['exerciseIds'][]='missing-inventory-exercise';
try{gymInventoryImport($db,$bad,true,$media);throw new LogicException('Expected invalid link rejection');}catch(RuntimeException $e){inventoryCheck(str_contains($e->getMessage(),'inactive'),'Wrong rejection');}
inventoryCheck($all()===$initial&&$countNew()===0,'Invalid link partial write');
inventoryCheck(gymInventoryImport($db,$p,true,$media)===$expected,'Apply count');
$after=$all();
foreach($p['machines'] as $m)inventoryCheck(json_decode(query($db,'SELECT photos FROM gym_equipment WHERE id=?',$m['id'])->fetchColumn(),true,flags:JSON_THROW_ON_ERROR)===$media[$m['id']],'Missing stored photo');
inventoryCheck(count($after)===count($initial)+24&&$countNew()===9,'Missing imports');
inventoryCheck(array_slice($after,0,count($initial))===$initial,'Existing equipment changed');
inventoryCheck(gymInventoryImport($db,$p,true,$media)===['pending'=>0,'existing'=>24,'links'=>76,'newExercises'=>0],'Repeat apply count');
inventoryCheck($all()===$after,'Repeat apply modified rows');
query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.notes','Edited') WHERE id='boomerang-028'");
$edited=$all();
try{gymInventoryImport($db,$p,true,$media);throw new LogicException('Expected conflict');}catch(RuntimeException $e){inventoryCheck(str_contains($e->getMessage(),'Equipment conflict'),'Wrong conflict');}
inventoryCheck($all()===$edited,'Conflict modified records');
// Clean up only the isolated test fixture.
foreach($p['machines'] as $m)query($db,'DELETE FROM gym_equipment WHERE id=?',$m['id']);
foreach(array_merge($added,$newIds) as $id)query($db,"DELETE FROM exercises WHERE owner='' AND id=?",$id);
inventoryCheck($all()===$initial,'Fixture cleanup failed');
echo "GYM_INVENTORY_PREVIEW_APPLY_IDEMPOTENCY_CONFLICT_OK\n";
