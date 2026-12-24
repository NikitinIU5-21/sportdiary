<?php
declare(strict_types=1);
require_once __DIR__.'/gym-floor-map-publication.php';

function gymFloorMapDraftEdit(PDO $db,array $user,string $gymId,int $expected,callable $edit): array {
    if($db->inTransaction())throw new LogicException('Nested draft transaction');
    if(gymFloorMapState($db)!=='ready')throw new DomainException('Floor map unavailable',503);
    $db->beginTransaction();
    try {
        gymFloorMapLockDraft($db,$user,$gymId,$expected);
        if($expected>=4294967295)throw new DomainException('Revision exhausted',409);
        $result=$edit();
        query($db,'UPDATE gym_floor_map_state SET draft_revision=draft_revision+1 WHERE gym_id=?',$gymId);
        $db->commit();
        return ['revision'=>$expected+1,'result'=>$result];
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function gymFloorMapName(string $name,int $limit): string {
    $name=trim($name);
    if($name===''||!preg_match('//u',$name)||mb_strlen($name,'UTF-8')>$limit||preg_match('/[\\x00-\\x1f\\x7f]/u',$name))throw new DomainException('Invalid name',422);
    return $name;
}
function gymFloorMapCreateFloor(PDO $db,array $user,string $gymId,int $expected,string $name,int $order=0): array {
    $name=gymFloorMapName($name,100);
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$gymId,$name,$order){
        $id=bin2hex(random_bytes(16));
        query($db,'INSERT INTO gym_floor_levels(id,gym_id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$id,$gymId,$name,$order);
        return ['id'=>$id];
    });
}
function gymFloorMapCreateRoom(PDO $db,array $user,string $gymId,int $expected,string $floorId,string $name,int $order=0): array {
    $name=gymFloorMapName($name,120);
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$gymId,$floorId,$name,$order){
        if(!query($db,'SELECT id FROM gym_floor_levels WHERE id=? AND gym_id=? AND archived_at IS NULL FOR UPDATE',$floorId,$gymId)->fetchColumn())throw new DomainException('Floor unavailable',404);
        $id=bin2hex(random_bytes(16));
        query($db,'INSERT INTO gym_floor_rooms(id,gym_id,floor_id,name,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$id,$gymId,$floorId,$name,$order);
        return ['id'=>$id];
    });
}

function gymFloorMapEditNode(PDO $db,array $user,string $gymId,int $expected,string $kind,string $id,string $name,int $order): array {
    $table=match($kind){'floor'=>'gym_floor_levels','room'=>'gym_floor_rooms',default=>throw new DomainException('Invalid node type',422)};
    $name=gymFloorMapName($name,$kind==='floor'?100:120);
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$gymId,$table,$id,$name,$order){
        if(!query($db,"SELECT id FROM $table WHERE id=? AND gym_id=? AND archived_at IS NULL FOR UPDATE",$id,$gymId)->fetchColumn())throw new DomainException('Node unavailable',404);
        query($db,"UPDATE $table SET name=?,sort_order=?,revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?",$name,$order,$id,$gymId);
        return ['id'=>$id];
    });
}
function gymFloorMapArchiveNode(PDO $db,array $user,string $gymId,int $expected,string $kind,string $id): array {
    $table=match($kind){'floor'=>'gym_floor_levels','room'=>'gym_floor_rooms',default=>throw new DomainException('Invalid node type',422)};
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$gymId,$kind,$table,$id){
        if(!query($db,"SELECT id FROM $table WHERE id=? AND gym_id=? AND archived_at IS NULL FOR UPDATE",$id,$gymId)->fetchColumn())throw new DomainException('Node unavailable',404);
        if($kind==='floor'&&query($db,'SELECT id FROM gym_floor_rooms WHERE gym_id=? AND floor_id=? AND archived_at IS NULL LIMIT 1 FOR UPDATE',$gymId,$id)->fetchColumn())throw new DomainException('Archive rooms first',409);
        if($kind==='room'&&query($db,'SELECT instance_id FROM gym_equipment_placements WHERE gym_id=? AND room_id=? LIMIT 1 FOR UPDATE',$gymId,$id)->fetchColumn())throw new DomainException('Remove placements first',409);
        query($db,"UPDATE $table SET archived_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6),revision=revision+1 WHERE id=? AND gym_id=?",$id,$gymId);
        return ['id'=>$id];
    });
}
function gymFloorMapTransformRoom(PDO $db,array $user,string $gymId,int $expected,string $id,float $x,float $y,float $rotation): array {
    if(!is_finite($x)||!is_finite($y)||!is_finite($rotation)||abs($x)>9999999.999||abs($y)>9999999.999)throw new DomainException('Invalid room transform',422);
    $rotation=fmod(fmod($rotation,360.0)+360.0,360.0);
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$gymId,$id,$x,$y,$rotation){
        if(!query($db,'SELECT r.id FROM gym_floor_rooms r JOIN gym_floor_levels f ON f.id=r.floor_id AND f.gym_id=r.gym_id WHERE r.id=? AND r.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL FOR UPDATE',$id,$gymId)->fetchColumn())throw new DomainException('Room unavailable',404);
        query($db,'UPDATE gym_floor_rooms SET origin_x_m=?,origin_y_m=?,rotation_deg=?,revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?',$x,$y,$rotation,$id,$gymId);
        return ['id'=>$id];
    });
}

function gymFloorMapSaveGeometry(PDO $db,array $user,string $gymId,int $expected,string $roomId,array $layout): array {
    $json=json_encode(gymFloorMapGeometry($layout),JSON_THROW_ON_ERROR);
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$user,$gymId,$roomId,$json){
        $room=query($db,'SELECT r.floor_id,r.name FROM gym_floor_rooms r JOIN gym_floor_levels f ON f.id=r.floor_id AND f.gym_id=r.gym_id WHERE r.id=? AND r.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL FOR UPDATE',$roomId,$gymId)->fetch();
        if(!$room)throw new DomainException('Room unavailable',404);
        $plan=query($db,'SELECT id FROM gym_floor_plans WHERE room_id=? AND gym_id=? FOR UPDATE',$roomId,$gymId)->fetchColumn();
        if($plan)query($db,'UPDATE gym_floor_plans SET layout_json=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?',$json,$user['login'],$plan,$gymId);
        else {
            $plan=bin2hex(random_bytes(16));
            query($db,'INSERT INTO gym_floor_plans(id,gym_id,floor_id,room_id,name,layout_json,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$plan,$gymId,$room['floor_id'],$roomId,$room['name'],$json,$user['login']);
        }
        return ['id'=>$plan];
    });
}

function gymFloorMapPlaceEquipment(PDO $db,array $user,string $gymId,int $expected,string $instanceId,string $roomId,float $x,float $y,float $width,float $depth,float $rotation): array {
    foreach([$x,$y,$width,$depth,$rotation] as $v)if(!is_finite($v)||abs($v)>100000)throw new DomainException('Invalid placement coordinate',422);
    if(round($width,3)<=0||round($depth,3)<=0)throw new DomainException('Invalid placement dimensions',422);
    $rotation=fmod(fmod($rotation,360.0)+360.0,360.0);
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$user,$gymId,$instanceId,$roomId,$x,$y,$width,$depth,$rotation){
        $room=query($db,'SELECT r.floor_id FROM gym_floor_rooms r JOIN gym_floor_levels f ON f.id=r.floor_id AND f.gym_id=r.gym_id WHERE r.id=? AND r.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL FOR UPDATE',$roomId,$gymId)->fetch();
        if(!$room)throw new DomainException('Room unavailable',404);
        $instance=query($db,'SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE i.id=? AND e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1 FOR UPDATE',$instanceId,$gymId)->fetchColumn();
        if(!$instance)throw new DomainException('Equipment unavailable',404);
        $existing=query($db,'SELECT gym_id FROM gym_equipment_placements WHERE instance_id=? FOR UPDATE',$instanceId)->fetchColumn();
        if($existing!==false&&$existing!==$gymId)throw new DomainException('Placement ownership conflict',409);
        if($existing!==false)query($db,'UPDATE gym_equipment_placements SET floor_id=?,room_id=?,x_m=?,y_m=?,width_m=?,depth_m=?,rotation_deg=?,updated_by=?,revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE instance_id=? AND gym_id=?',$room['floor_id'],$roomId,$x,$y,$width,$depth,$rotation,$user['login'],$instanceId,$gymId);
        else query($db,'INSERT INTO gym_equipment_placements(instance_id,gym_id,floor_id,room_id,x_m,y_m,width_m,depth_m,rotation_deg,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$instanceId,$gymId,$room['floor_id'],$roomId,$x,$y,$width,$depth,$rotation,$user['login']);
        return ['instanceId'=>$instanceId,'roomId'=>$roomId];
    });
}
function gymFloorMapRemoveEquipment(PDO $db,array $user,string $gymId,int $expected,string $instanceId): array {
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$gymId,$instanceId){
        $row=query($db,'DELETE FROM gym_equipment_placements WHERE instance_id=? AND gym_id=?',$instanceId,$gymId);
        if($row->rowCount()!==1)throw new DomainException('Placement unavailable',404);
        return ['instanceId'=>$instanceId];
    });
}

// Restore only existing structural identities; never recreate deleted inventory.
// Historical rooms moved to another floor require explicit reconciliation.
function gymFloorMapRestoreDraft(PDO $db,array $user,string $gymId,int $expected,int $sourceRevision): array {
    return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$user,$gymId,$sourceRevision){
        $preview=gymFloorMapRestorePreview($db,$user,$gymId,$sourceRevision);
        if(!$preview['inventoryCompatible'])throw new DomainException('Historical inventory unavailable',409);
        $map=$preview['map'];
        foreach($map['plans'] as $p)gymFloorMapGeometry($p['layout']);
        // Reject unsupported historical structure before mutating anything.
        foreach($map['floors'] as $f)if(!query($db,'SELECT id FROM gym_floor_levels WHERE id=? AND gym_id=? FOR UPDATE',$f['id'],$gymId)->fetchColumn())throw new DomainException('Historical floor unavailable',409);
        foreach($map['rooms'] as $r)if(!query($db,'SELECT id FROM gym_floor_rooms WHERE id=? AND gym_id=? AND floor_id=? FOR UPDATE',$r['id'],$gymId,$r['floor_id'])->fetchColumn())throw new DomainException('Historical room unavailable',409);
        foreach($map['placements'] as $p){
            if(!query($db,'SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE i.id=? AND e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1 FOR UPDATE',$p['instance_id'],$gymId)->fetchColumn())throw new DomainException('Historical equipment unavailable',409);
            $owner=query($db,'SELECT gym_id FROM gym_equipment_placements WHERE instance_id=? FOR UPDATE',$p['instance_id'])->fetchColumn();
            if($owner!==false&&$owner!==$gymId)throw new DomainException('Historical placement ownership conflict',409);
            if((float)$p['width_m']<=0||(float)$p['depth_m']<=0)throw new DomainException('Invalid historical dimensions',409);
        }
        query($db,'UPDATE gym_floor_rooms SET archived_at=UTC_TIMESTAMP(6),revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE gym_id=? AND archived_at IS NULL',$gymId);
        query($db,'UPDATE gym_floor_levels SET archived_at=UTC_TIMESTAMP(6),revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE gym_id=? AND archived_at IS NULL',$gymId);
        foreach($map['floors'] as $f)query($db,'UPDATE gym_floor_levels SET name=?,sort_order=?,archived_at=NULL,revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?',gymFloorMapName($f['name'],100),$f['sort_order'],$f['id'],$gymId);
        foreach($map['rooms'] as $r)query($db,'UPDATE gym_floor_rooms SET name=?,sort_order=?,origin_x_m=?,origin_y_m=?,rotation_deg=?,archived_at=NULL,revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?',gymFloorMapName($r['name'],120),$r['sort_order'],$r['origin_x_m'],$r['origin_y_m'],$r['rotation_deg'],$r['id'],$gymId);
        // Keep plan identities and history. Clear geometry of restored rooms absent from snapshot.
        foreach($map['rooms'] as $r)query($db,'UPDATE gym_floor_plans SET layout_json=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE room_id=? AND gym_id=?',json_encode(['version'=>1,'walls'=>[],'objects'=>[]],JSON_THROW_ON_ERROR),$user['login'],$r['id'],$gymId);
        foreach($map['plans'] as $p){
            $plan=query($db,'SELECT id FROM gym_floor_plans WHERE room_id=? AND gym_id=? FOR UPDATE',$p['room_id'],$gymId)->fetchColumn();
            if(!$plan)throw new DomainException('Historical plan unavailable',409);
            query($db,'UPDATE gym_floor_plans SET layout_json=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?',json_encode(gymFloorMapGeometry($p['layout']),JSON_THROW_ON_ERROR),$user['login'],$plan,$gymId);
        }
        query($db,'DELETE FROM gym_equipment_placements WHERE gym_id=?',$gymId);
        foreach($map['placements'] as $p)query($db,'INSERT INTO gym_equipment_placements(instance_id,gym_id,floor_id,room_id,x_m,y_m,width_m,depth_m,rotation_deg,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$p['instance_id'],$gymId,$p['floor_id'],$p['room_id'],$p['x_m'],$p['y_m'],$p['width_m'],$p['depth_m'],$p['rotation_deg'],$user['login']);
        return ['sourceRevision'=>$sourceRevision];
    });
}

/** Replace one room's complete geometry and placement set in one draft revision. */
function gymFloorMapSaveRoom(PDO $db,array $user,string $gymId,int $expected,string $roomId,array $layout,array $placements):array {
 $json=json_encode(gymFloorMapGeometry($layout),JSON_THROW_ON_ERROR);
 if(!array_is_list($placements)||count($placements)>2000)throw new DomainException('Invalid placements',422);
 $normalized=[];
 foreach($placements as $p){
  if(!is_array($p)||array_diff(array_keys($p),['instanceId','x','y','width','depth','rotation']))throw new DomainException('Invalid placement',422);
  $id=$p['instanceId']??null;
  if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id)||isset($normalized[$id]))throw new DomainException('Invalid or duplicate instance',422);
  $v=[];foreach(['x','y','width','depth','rotation'] as $k){$n=$p[$k]??null;if((!is_int($n)&&!is_float($n))||!is_finite((float)$n)||abs($n)>100000)throw new DomainException('Invalid placement coordinate',422);$v[$k]=round((float)$n,3);}
  if($v['width']<=0||$v['depth']<=0)throw new DomainException('Invalid placement dimensions',422);
  $v['rotation']=fmod(fmod($v['rotation'],360.0)+360.0,360.0);$normalized[$id]=$v;
 }
 ksort($normalized);
 return gymFloorMapDraftEdit($db,$user,$gymId,$expected,function()use($db,$user,$gymId,$roomId,$json,$normalized){
  $room=query($db,'SELECT r.floor_id,r.name FROM gym_floor_rooms r JOIN gym_floor_levels f ON f.id=r.floor_id AND f.gym_id=r.gym_id WHERE r.id=? AND r.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL FOR UPDATE',$roomId,$gymId)->fetch();
  if(!$room)throw new DomainException('Room unavailable',404);
  foreach($normalized as $id=>$v){
   if(!query($db,'SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE i.id=? AND e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1 FOR UPDATE',$id,$gymId)->fetchColumn())throw new DomainException('Equipment unavailable',404);
   $existing=query($db,'SELECT gym_id,room_id FROM gym_equipment_placements WHERE instance_id=? FOR UPDATE',$id)->fetch();
   if($existing&&($existing['gym_id']!==$gymId||$existing['room_id']!==$roomId))throw new DomainException('Equipment already placed in another room',409);
  }
  $plan=query($db,'SELECT id FROM gym_floor_plans WHERE room_id=? AND gym_id=? FOR UPDATE',$roomId,$gymId)->fetchColumn();
  if($plan)query($db,'UPDATE gym_floor_plans SET layout_json=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND gym_id=?',$json,$user['login'],$plan,$gymId);
  else{$plan=bin2hex(random_bytes(16));query($db,'INSERT INTO gym_floor_plans(id,gym_id,floor_id,room_id,name,layout_json,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$plan,$gymId,$room['floor_id'],$roomId,$room['name'],$json,$user['login']);}
  $existing=query($db,'SELECT instance_id FROM gym_equipment_placements WHERE gym_id=? AND room_id=? FOR UPDATE',$gymId,$roomId)->fetchAll(PDO::FETCH_COLUMN);
  foreach($existing as $id)if(!isset($normalized[$id]))query($db,'DELETE FROM gym_equipment_placements WHERE instance_id=? AND gym_id=? AND room_id=?',$id,$gymId,$roomId);
  foreach($normalized as $id=>$v){
   if(in_array($id,$existing,true))query($db,'UPDATE gym_equipment_placements SET x_m=?,y_m=?,width_m=?,depth_m=?,rotation_deg=?,updated_by=?,revision=revision+1,updated_at=UTC_TIMESTAMP(6) WHERE instance_id=? AND gym_id=? AND room_id=?',$v['x'],$v['y'],$v['width'],$v['depth'],$v['rotation'],$user['login'],$id,$gymId,$roomId);
   else query($db,'INSERT INTO gym_equipment_placements(instance_id,gym_id,floor_id,room_id,x_m,y_m,width_m,depth_m,rotation_deg,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$id,$gymId,$room['floor_id'],$roomId,$v['x'],$v['y'],$v['width'],$v['depth'],$v['rotation'],$user['login']);
  }
  return ['id'=>$plan,'placementCount'=>count($normalized)];
 });
}
