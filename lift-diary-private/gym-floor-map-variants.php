<?php
declare(strict_types=1);

function gymFloorMapVariantsState(PDO $db): string {
 if(gymFloorMapState($db)!=='ready')throw new RuntimeException('Base floor map schema required');
 $tables=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_floor_plan_variants'")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==1||($tables['gym_floor_plan_variants']??null)!=='InnoDB')throw new RuntimeException('Incompatible floor map variants table');
 $expected=['id'=>'char(32)','gym_id'=>'varchar(64)','floor_id'=>'char(32)','room_id'=>'char(32)','name'=>'varchar(120)','layout_json'=>'json','placements_json'=>'json','created_by'=>'varchar(48)','updated_by'=>'varchar(48)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'];
 $actual=[];
 foreach(query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_floor_plan_variants'")->fetchAll() as $r){
  $c=$r['COLUMN_NAME'];if(!isset($expected[$c]))throw new RuntimeException('Unexpected variants column');$actual[$c]=strtolower($r['COLUMN_TYPE']);
  $nullable=in_array($c,['created_by','updated_by'],true)?'YES':'NO';if($r['IS_NULLABLE']!==$nullable)throw new RuntimeException('Variants nullability mismatch');
  $ascii=in_array($c,['id','gym_id','floor_id','room_id','created_by','updated_by'],true);
  if($ascii&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Variants collation mismatch');
  if(!$ascii&&in_array($c,['layout_json','placements_json','created_at','updated_at'],true)&&$r['COLLATION_NAME']!==null)throw new RuntimeException('Variants column type mismatch');
 }
 ksort($actual);ksort($expected);if($actual!==$expected)throw new RuntimeException('Variants column contract mismatch');
 $indexes=[];
 foreach(query($db,"SELECT INDEX_NAME,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_floor_plan_variants' ORDER BY INDEX_NAME,SEQ_IN_INDEX")->fetchAll() as $r)$indexes[$r['INDEX_NAME']][]=$r['COLUMN_NAME'];
 $want=['PRIMARY'=>['id'],'gym_floor_plan_variants_room_name'=>['room_id','name'],'gym_floor_plan_variants_gym_room_updated'=>['gym_id','room_id','updated_at'],'gym_floor_plan_variants_room_fk_idx'=>['room_id','gym_id','floor_id'],'gym_floor_plan_variants_created_by_fk_idx'=>['created_by'],'gym_floor_plan_variants_updated_by_fk_idx'=>['updated_by']];
 foreach($want as $name=>$columns){if(($indexes[$name]??null)!==$columns)throw new RuntimeException('Variants index contract mismatch');}if(count($indexes)!==count($want))throw new RuntimeException('Unexpected variants index');
 $fk=[];
 foreach(query($db,"SELECT CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_floor_plan_variants' AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY CONSTRAINT_NAME,ORDINAL_POSITION")->fetchAll(PDO::FETCH_NUM) as $r)$fk[]=implode(':',$r);
 sort($fk);
 $wantFk=['gym_floor_plan_variants_created_by_fk:created_by:accounts:login','gym_floor_plan_variants_gym_fk:gym_id:gym_locations:id','gym_floor_plan_variants_room_fk:room_id:gym_floor_rooms:id','gym_floor_plan_variants_room_fk:gym_id:gym_floor_rooms:gym_id','gym_floor_plan_variants_room_fk:floor_id:gym_floor_rooms:floor_id','gym_floor_plan_variants_updated_by_fk:updated_by:accounts:login'];sort($wantFk);
 if($fk!==$wantFk)throw new RuntimeException('Variants foreign key contract mismatch');
 return 'ready';
}
function gymFloorMapVariantsInstall(PDO $db): void {
 $state=gymFloorMapVariantsState($db);if($state==='ready')return;if($state!=='pending')throw new RuntimeException('Variants schema requires manual inspection');
 $file=__DIR__.'/gym-floor-map-variants.sql';if(!is_file($file)||is_link($file))throw new RuntimeException('Variants migration SQL unavailable');
 foreach(array_filter(array_map('trim',explode(';',file_get_contents($file)))) as $statement)$db->exec($statement);
 if(gymFloorMapVariantsState($db)!=='ready')throw new RuntimeException('Variants schema verification failed');
}
function gymFloorMapVariantNormalizePlacements(PDO $db,string $gym,string $room,array $placements,bool $saving=false): array {
 if(!array_is_list($placements)||count($placements)>2000)throw new DomainException('Invalid placements',422);
 $normalized=[];foreach($placements as $p){
  if(!is_array($p)||array_diff(array_keys($p),['instanceId','x','y','width','depth','rotation']))throw new DomainException('Invalid placement',422);
  $id=$p['instanceId']??null;if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id)||isset($normalized[$id]))throw new DomainException('Invalid or duplicate instance',422);
  $v=[];foreach(['x','y','width','depth','rotation'] as $k){$n=$p[$k]??null;if((!is_int($n)&&!is_float($n))||!is_finite((float)$n)||abs($n)>100000)throw new DomainException('Invalid placement coordinate',422);$v[$k]=round((float)$n,3);}
  if($v['width']<=0||$v['depth']<=0)throw new DomainException('Invalid placement dimensions',422);
  $v['rotation']=fmod(fmod($v['rotation'],360.0)+360.0,360.0);
  $instance=query($db,'SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE i.id=? AND e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1',$id,$gym)->fetchColumn();
  if(!$instance)throw new DomainException('Equipment placement unavailable',409);
  if($saving){$owner=query($db,'SELECT gym_id,room_id FROM gym_equipment_placements WHERE instance_id=? FOR UPDATE',$id)->fetch();if($owner&&($owner['gym_id']!==$gym||$owner['room_id']!==$room))throw new DomainException('Equipment already placed in another room',409);}
  $normalized[$id]=['instanceId'=>$id,'x'=>$v['x'],'y'=>$v['y'],'width'=>$v['width'],'depth'=>$v['depth'],'rotation'=>$v['rotation']];
 }
 ksort($normalized);return array_values($normalized);
}
function gymFloorMapVariantList(PDO $db,array $user,string $gym,string $room): array {
 if(gymFloorMapVariantsState($db)!=='ready')throw new DomainException('Saved variants unavailable',503);
 if(!query($db,'SELECT id FROM gym_floor_rooms WHERE id=? AND gym_id=? AND archived_at IS NULL',$room,$gym)->fetchColumn())throw new DomainException('Room unavailable',404);
 $rows=query($db,'SELECT id,name,updated_at FROM gym_floor_plan_variants WHERE gym_id=? AND room_id=? ORDER BY name,id',$gym,$room)->fetchAll();
 return ['variants'=>array_map(static fn($r)=>['id'=>$r['id'],'name'=>$r['name'],'updatedAt'=>$r['updated_at']],$rows)];
}
function gymFloorMapVariantGet(PDO $db,array $user,string $gym,string $room,string $id): array {
 if(gymFloorMapVariantsState($db)!=='ready')throw new DomainException('Saved variants unavailable',503);
 $row=query($db,'SELECT id,name,layout_json,placements_json FROM gym_floor_plan_variants WHERE id=? AND gym_id=? AND room_id=?',$id,$gym,$room)->fetch();
 if(!$row)throw new DomainException('Variant unavailable',404);
 $layout=json_decode($row['layout_json'],true,512,JSON_THROW_ON_ERROR);$layout=gymFloorMapGeometry($layout);
 $placements=json_decode($row['placements_json'],true,512,JSON_THROW_ON_ERROR);
 $placements=gymFloorMapVariantNormalizePlacements($db,$gym,$room,$placements,true);
 return ['variant'=>['id'=>$row['id'],'name'=>$row['name'],'layout'=>$layout,'placements'=>$placements]];
}
function gymFloorMapVariantSave(PDO $db,array $user,string $gym,string $room,?string $variantId,string $name,array $layout,array $placements,bool $renameOnly=false,?int $expectedRevision=null): array {
 if(gymFloorMapVariantsState($db)!=='ready')throw new DomainException('Saved variants unavailable',503);
 $name=gymFloorMapName($name,120);
 if($db->inTransaction())throw new LogicException('Nested variants transaction');
 $db->beginTransaction();
 try{
  $r=query($db,'SELECT r.floor_id FROM gym_floor_rooms r JOIN gym_floor_levels f ON f.id=r.floor_id AND f.gym_id=r.gym_id WHERE r.id=? AND r.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL FOR UPDATE',$room,$gym)->fetch();
  if(!$r)throw new DomainException('Room unavailable',404);
  if(!$renameOnly){
   if($expectedRevision===null||$expectedRevision<0)throw new DomainException('Draft revision required',422);
   $stored=query($db,'SELECT draft_revision FROM gym_floor_plans WHERE gym_id=? AND room_id=? FOR UPDATE',$gym,$room)->fetchColumn();
   $current=$stored===false?0:(int)$stored;
   if($current!==$expectedRevision)throw new DomainException('Draft changed; reload before saving this variant',409);
  }
  if($variantId!==null&&$renameOnly){
   if(!preg_match('/^[a-f0-9]{32}$/D',$variantId))throw new DomainException('Invalid variant',422);
   if(!query($db,'SELECT id FROM gym_floor_plan_variants WHERE id=? AND gym_id=? AND room_id=? FOR UPDATE',$variantId,$gym,$room)->fetchColumn())throw new DomainException('Variant unavailable',404);
   query($db,'UPDATE gym_floor_plan_variants SET name=?,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=? AND room_id=?',$name,$user['login'],$variantId,$gym,$room);
   $db->commit();return ['variantId'=>$variantId,'name'=>$name,'created'=>false,'renamed'=>true];
  }
  if($renameOnly)throw new DomainException('Select an existing variant before renaming',422);
  $normalized=gymFloorMapVariantNormalizePlacements($db,$gym,$room,$placements,true);$placementsJson=json_encode($normalized,JSON_THROW_ON_ERROR);
  $layoutJson=json_encode(gymFloorMapGeometry($layout),JSON_THROW_ON_ERROR);
  if($variantId!==null){
   if(!preg_match('/^[a-f0-9]{32}$/D',$variantId))throw new DomainException('Invalid variant',422);
   if(!query($db,'SELECT id FROM gym_floor_plan_variants WHERE id=? AND gym_id=? AND room_id=? FOR UPDATE',$variantId,$gym,$room)->fetchColumn())throw new DomainException('Variant unavailable',404);
   query($db,'UPDATE gym_floor_plan_variants SET name=?,layout_json=?,placements_json=?,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=? AND room_id=?',$name,$layoutJson,$placementsJson,$user['login'],$variantId,$gym,$room);
   $id=$variantId;$created=false;
  }else{
   $id=bin2hex(random_bytes(16));query($db,'INSERT INTO gym_floor_plan_variants(id,gym_id,floor_id,room_id,name,layout_json,placements_json,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$id,$gym,$r['floor_id'],$room,$name,$layoutJson,$placementsJson,$user['login'],$user['login']);$created=true;
  }
  $db->commit();return ['variantId'=>$id,'name'=>$name,'created'=>$created];
 }catch(PDOException $e){if($db->inTransaction())$db->rollBack();if(($e->errorInfo[1]??null)===1062)throw new DomainException('A variant with this name already exists',409);throw $e;}
 catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function gymFloorMapVariantDelete(PDO $db,array $user,string $gym,string $room,string $id): array {
 if(gymFloorMapVariantsState($db)!=='ready')throw new DomainException('Saved variants unavailable',503);
 $stmt=query($db,'DELETE FROM gym_floor_plan_variants WHERE id=? AND gym_id=? AND room_id=?',$id,$gym,$room);
 if($stmt->rowCount()!==1)throw new DomainException('Variant unavailable',404);
 return ['deleted'=>true,'variantId'=>$id];
}
