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
