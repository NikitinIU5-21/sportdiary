<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/gym.php';
require __DIR__.'/gym-link-update.php';
require __DIR__.'/../lift-diary-private/muscle-classification.php';
function ensureLink(bool $ok,string $m):void {if(!$ok)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
// The legacy fixture lacks this live optional API column; add it only in the isolated CI database.
if(!query($db,"SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='exercises' AND COLUMN_NAME='muscle_detail'")->fetchColumn())$db->exec('ALTER TABLE exercises ADD COLUMN muscle_detail JSON NULL');
gymInstall($db);
query($db,'INSERT IGNORE INTO catalog_guard(id) VALUES(1)');
$plan=json_decode(file_get_contents(__DIR__.'/gym-link-plan.json'),true,flags:JSON_THROW_ON_ERROR);
foreach(['default-chest-press'=>'Жим от груди в тренажёре','ext-ad53b953d70798b69014'=>'Тяга на рычажном тренажёре'] as $id=>$name){
 query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description) VALUES('',?,?,?,?,?)",$id,$name,canonicalExercise($name),$id==='default-chest-press'?'Грудь':'Спина','Synthetic fixture');
}
$exercises=json_decode(file_get_contents(__DIR__.'/gym-new-exercises.json'),true,flags:JSON_THROW_ON_ERROR);
$snapshot=fn()=>array_map(fn($row)=>query($db,'SELECT id,data,photos,revision FROM gym_equipment WHERE id=?',$row['id'])->fetch(),$plan);
$newCount=fn()=>(int)query($db,"SELECT COUNT(*) FROM exercises WHERE owner='' AND id LIKE 'gym-lever-%'")->fetchColumn();
$before=$snapshot();
ensureLink(gymLinkUpdate($db,$plan,false,$exercises)===['pending'=>4,'already'=>0,'links'=>11,'newExercises'=>5],'Preview mismatch');
ensureLink($snapshot()===$before&&$newCount()===0,'Preview wrote rows');
query($db,"UPDATE gym_equipment SET revision=2 WHERE id='boomerang-004'");
$conflict=$snapshot();
try{gymLinkUpdate($db,$plan,true,$exercises);throw new LogicException('Expected conflict');}catch(RuntimeException $e){ensureLink(str_contains($e->getMessage(),'modified'),'Wrong conflict');}
ensureLink($snapshot()===$conflict&&$newCount()===0,'Partial write on conflict');
query($db,"UPDATE gym_equipment SET revision=1 WHERE id='boomerang-004'");
query($db,"UPDATE exercises SET archived=1 WHERE owner='' AND id='ext-ad53b953d70798b69014'");
try{gymLinkUpdate($db,$plan,true,$exercises);throw new LogicException('Expected archived refusal');}catch(RuntimeException $e){ensureLink(str_contains($e->getMessage(),'inactive'),'Wrong archive failure');}
ensureLink($snapshot()===$before&&$newCount()===0,'Inactive exercise wrote rows');
query($db,"UPDATE exercises SET archived=0 WHERE owner='' AND id='ext-ad53b953d70798b69014'");
ensureLink(gymLinkUpdate($db,$plan,true,$exercises)===['pending'=>4,'already'=>0,'links'=>11,'newExercises'=>5],'Apply mismatch');
ensureLink($newCount()===5,'Five new exercises not installed');
$after=$snapshot();foreach($after as $i=>$row){
 ensureLink($row['photos']===$before[$i]['photos'],'Photos changed');
 ensureLink((int)$row['revision']===2,'Revision incorrect');
 ensureLink(json_decode($row['data'],true,flags:JSON_THROW_ON_ERROR)['exerciseIds']===$plan[$i]['after']['exerciseIds'],'Wrong links');
}
ensureLink(gymLinkUpdate($db,$plan,true,$exercises)===['pending'=>0,'already'=>4,'links'=>11,'newExercises'=>0],'Reapply mismatch');
ensureLink($snapshot()===$after,'Reapply changed records');
// Restore only synthetic fixtures so the original gym tests exercise the initial state.
foreach($before as $row)query($db,'UPDATE gym_equipment SET data=?,revision=? WHERE id=?',$row['data'],$row['revision'],$row['id']);
query($db,"DELETE FROM exercises WHERE owner='' AND id LIKE 'gym-lever-%'");
query($db,"DELETE FROM exercises WHERE owner='' AND id IN ('default-chest-press','ext-ad53b953d70798b69014')");
echo "GYM_LINKS_PREVIEW_ATOMIC_APPLY_PHOTOS_AND_IDEMPOTENCY_OK\n";
