<?php
declare(strict_types=1);
require_once __DIR__.'/gym-floor-map.php';
require_once __DIR__.'/gym-club-access.php';
require_once __DIR__.'/gym-floor-map-geometry.php';

// Domain service only; HTTP routing and draft writers are not enabled yet.
function gymFloorMapPublished(PDO $db,array $user,string $gymId): ?array {
    if(!in_array($gymId,gymMemberGymIds($db,$user),true))throw new DomainException('Club access denied',403);
    if(gymFloorMapState($db)!=='ready')throw new DomainException('Floor map unavailable',503);
    $row=query($db,'SELECT r.revision,r.snapshot_json FROM gym_floor_map_state s JOIN gym_floor_map_revisions r ON r.gym_id=s.gym_id AND r.revision=s.published_revision JOIN gym_locations g ON g.id=s.gym_id WHERE s.gym_id=? AND g.archived=0',$gymId)->fetch();
    if(!$row)return null;
    $snapshot=json_decode($row['snapshot_json'],true,512,JSON_THROW_ON_ERROR);
    $visible=query($db,'SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1',$gymId)->fetchAll(PDO::FETCH_COLUMN);
    $allowed=array_fill_keys($visible,true);
    $snapshot['placements']=array_values(array_filter($snapshot['placements']??[],static fn($p)=>isset($allowed[$p['instance_id']])));
    return ['revision'=>(int)$row['revision'],'map'=>$snapshot];
}

// Must be called under the club state lock. Explicit projection excludes actor identifiers.
function gymFloorMapSnapshot(PDO $db,string $gymId,bool $draft=false): array {
    $issues=[];
    $floors=query($db,'SELECT id,name,sort_order FROM gym_floor_levels WHERE gym_id=? AND archived_at IS NULL ORDER BY sort_order,id',$gymId)->fetchAll();
    $rooms=query($db,'SELECT r.id,r.floor_id,r.name,r.sort_order,r.origin_x_m,r.origin_y_m,r.rotation_deg FROM gym_floor_rooms r JOIN gym_floor_levels f ON f.id=r.floor_id AND f.gym_id=r.gym_id WHERE r.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL ORDER BY r.sort_order,r.id',$gymId)->fetchAll();
    $plans=query($db,'SELECT p.room_id,p.layout_json FROM gym_floor_plans p JOIN gym_floor_rooms r ON r.id=p.room_id JOIN gym_floor_levels f ON f.id=r.floor_id WHERE p.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL ORDER BY p.room_id',$gymId)->fetchAll();
    foreach($plans as &$p){
        try{$p['layout']=gymFloorMapGeometry(json_decode($p['layout_json'],true,512,JSON_THROW_ON_ERROR));}
        catch(DomainException|JsonException $e){if(!$draft)throw $e;$issues[]=['code'=>'invalid_geometry','roomId'=>$p['room_id']];$p['layout']=null;}
        unset($p['layout_json']);
    }unset($p);
    $placements=query($db,'SELECT p.instance_id,p.room_id,p.floor_id,p.x_m,p.y_m,p.width_m,p.depth_m,p.rotation_deg,e.gym_id AS equipment_gym,e.archived AS model_archived,i.archived AS instance_archived,i.presence_confirmed FROM gym_equipment_placements p JOIN gym_equipment_instances i ON i.id=p.instance_id JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_floor_rooms r ON r.id=p.room_id JOIN gym_floor_levels f ON f.id=r.floor_id WHERE p.gym_id=? AND r.archived_at IS NULL AND f.archived_at IS NULL ORDER BY p.instance_id',$gymId)->fetchAll();
    foreach($placements as &$p){
        $invalid=$p['equipment_gym']!==$gymId||(float)$p['width_m']<=0||(float)$p['depth_m']<=0;
        $unavailable=$p['model_archived']||$p['instance_archived']||!$p['presence_confirmed'];
        if($invalid||$unavailable){
            if(!$draft)throw new DomainException($invalid?'Invalid equipment placement':'Unavailable equipment placement',409);
            $issues[]=['code'=>$invalid?'invalid_placement':'unavailable_placement','instanceId'=>$p['instance_id'],'roomId'=>$p['room_id']];
        }
        unset($p['equipment_gym'],$p['model_archived'],$p['instance_archived'],$p['presence_confirmed']);
    }unset($p);
    $map=compact('floors','rooms','plans','placements');
    if($draft)$map['issues']=$issues;
    return $map;
}

// All future draft writers must acquire this same lock before changing draft rows.
function gymFloorMapLockDraft(PDO $db,array $user,string $gymId,int $expected): array {
    if(!$db->inTransaction())throw new LogicException('Transaction required');
    if(!gymCanManage($db,$user,$gymId,true))throw new DomainException('Club access denied',403);
    if(!query($db,'SELECT id FROM gym_locations WHERE id=? AND archived=0 FOR UPDATE',$gymId)->fetchColumn())throw new DomainException('Club unavailable',404);
    query($db,'INSERT INTO gym_floor_map_state(gym_id,draft_revision) VALUES(?,1) ON DUPLICATE KEY UPDATE gym_id=gym_id',$gymId);
    $state=query($db,'SELECT draft_revision,published_revision FROM gym_floor_map_state WHERE gym_id=? FOR UPDATE',$gymId)->fetch();
    if((int)$state['draft_revision']!==$expected)throw new DomainException('Draft revision conflict',409);
    return $state;
}

// Internal publication primitive. Do not expose until geometry validation and draft writers are ready.
function gymFloorMapPublish(PDO $db,array $user,string $gymId,int $expected): int {
    if($db->inTransaction())throw new LogicException('Nested publication transaction');
    if(gymFloorMapState($db)!=='ready')throw new DomainException('Floor map unavailable',503);
    $db->beginTransaction();
    try {
        $state=gymFloorMapLockDraft($db,$user,$gymId,$expected);
        if($state['published_revision']!==null&&(int)$state['published_revision']===$expected){
            $db->commit();return $expected;
        }
        $snapshot=gymFloorMapSnapshot($db,$gymId);
        $json=json_encode($snapshot,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        query($db,'INSERT INTO gym_floor_map_revisions(gym_id,revision,snapshot_json,created_at) VALUES(?,?,?,UTC_TIMESTAMP(6))',$gymId,$expected,$json);
        query($db,'UPDATE gym_floor_map_state SET published_revision=? WHERE gym_id=?',$expected,$gymId);
        $db->commit();return $expected;
    } catch(Throwable $e) {
        if($db->inTransaction())$db->rollBack();
        throw $e;
    }
}

function gymFloorMapEquipmentLocations(PDO $db,array $user,string $gymId,?string $instanceId,?string $equipmentId): array {
    if(($instanceId===null)===($equipmentId===null))throw new DomainException('Specify one equipment selector',422);
    $published=gymFloorMapPublished($db,$user,$gymId);
    if($published===null)return ['revision'=>null,'locations'=>[]];
    $selector=$instanceId!==null?'i.id':'e.id';
    $ids=query($db,"SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1 AND $selector=?",$gymId,$instanceId??$equipmentId)->fetchAll(PDO::FETCH_COLUMN);
    $allowed=array_fill_keys($ids,true);
    $locations=array_values(array_filter($published['map']['placements'],static fn($p)=>isset($allowed[$p['instance_id']])));
    return ['revision'=>$published['revision'],'locations'=>$locations];
}
function gymFloorMapHistory(PDO $db,array $user,string $gymId,int $limit=50,int $before=4294967295): array {
    if(!gymCanManage($db,$user,$gymId))throw new DomainException('Club access denied',403);
    if(gymFloorMapState($db)!=='ready')throw new DomainException('Floor map unavailable',503);
    if($limit<1||$limit>100||$before<1)throw new DomainException('Invalid history pagination',422);
    $rows=query($db,"SELECT r.revision,r.created_at,(r.revision=s.published_revision) AS is_published FROM gym_floor_map_revisions r JOIN gym_floor_map_state s ON s.gym_id=r.gym_id WHERE r.gym_id=? AND r.revision<? ORDER BY r.revision DESC LIMIT $limit",$gymId,$before)->fetchAll();
    foreach($rows as &$row){$row['revision']=(int)$row['revision'];$row['is_published']=(bool)$row['is_published'];}unset($row);
    return $rows;
}

// Read-only restore preview. Actual restore must revalidate inside the draft transaction.
function gymFloorMapRestorePreview(PDO $db,array $user,string $gymId,int $revision): array {
    if(!gymCanManage($db,$user,$gymId))throw new DomainException('Club access denied',403);
    if(gymFloorMapState($db)!=='ready')throw new DomainException('Floor map unavailable',503);
    if($revision<1)throw new DomainException('Invalid revision',422);
    $row=query($db,'SELECT r.snapshot_json,s.draft_revision FROM gym_floor_map_revisions r JOIN gym_floor_map_state s ON s.gym_id=r.gym_id JOIN gym_locations g ON g.id=r.gym_id WHERE r.gym_id=? AND r.revision=? AND g.archived=0',$gymId,$revision)->fetch();
    if(!$row)throw new DomainException('Revision unavailable',404);
    $snapshot=json_decode($row['snapshot_json'],true,512,JSON_THROW_ON_ERROR);
    $ids=query($db,'SELECT i.id FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id WHERE e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1',$gymId)->fetchAll(PDO::FETCH_COLUMN);
    $allowed=array_fill_keys($ids,true);
    $unavailable=[];
    foreach($snapshot['placements']??[] as $p)if(!isset($allowed[$p['instance_id']]))$unavailable[]=$p['instance_id'];
    return ['sourceRevision'=>$revision,'expectedDraftRevision'=>(int)$row['draft_revision'],'map'=>$snapshot,'unavailableInstances'=>$unavailable,'inventoryCompatible'=>count($unavailable)===0];
}
