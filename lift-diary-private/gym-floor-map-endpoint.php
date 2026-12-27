<?php
declare(strict_types=1);
require_once __DIR__.'/gym-floor-map-publication.php';
function gymFloorMapReadEndpoint(PDO $db,array $user,string $path,bool $post):void {
 if(!empty($user['temporary'])||isset($_GET['athlete'])||empty($user['login'])){fail('Недостаточно прав.',403);return;}
 if($post){fail('Метод не поддерживается.',405);return;}
 $gym=$_GET['gym']??null;
 if(!gymId($gym)){fail('Некорректный клуб.',422);return;}
 try{
  if($path==='/api/gym/floor-map'){respond(['publication'=>gymFloorMapPublished($db,$user,$gym)]);return;}
  $instance=$_GET['instance']??null;$equipment=$_GET['equipment']??null;
  if(($instance!==null&&(!is_string($instance)||!preg_match('/^[a-f0-9]{32}$/D',$instance)))||($equipment!==null&&!gymId($equipment))){fail('Некорректное оборудование.',422);return;}
  respond(gymFloorMapEquipmentLocations($db,$user,$gym,$instance,$equipment));
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(RuntimeException $e){fail('Карта клуба недоступна.',503);}
}

function gymFloorMapAdminEndpoint(PDO $db,array $user,bool $post,stdClass $body):void {
 require_once __DIR__.'/gym-floor-map-draft.php';
 require_once __DIR__.'/gym-floor-map-variants.php';
 if(!empty($user['temporary'])||isset($_GET['athlete'])||empty($user['login'])){fail('Недостаточно прав.',403);return;}
 $gym=$post?($body->gym??null):($_GET['gym']??null);
 if(!gymId($gym)){fail('Некорректный клуб.',422);return;}
 try {
  if(!gymCanManage($db,$user,$gym))throw new DomainException('Club access denied',403);
  if(gymFloorMapState($db)!=='ready')throw new DomainException('Floor map unavailable',503);
  if(!$post){
   $action=$_GET['action']??'draft';
   if($action==='variants'){
    $room=$_GET['roomId']??null;if(!is_string($room)||!preg_match('/^[a-f0-9]{32}$/D',$room))throw new DomainException('Invalid room',422);
    respond(gymFloorMapVariantList($db,$user,$gym,$room));return;
   }
   if($action==='variant'){
    $room=$_GET['roomId']??null;$id=$_GET['variantId']??null;if(!is_string($room)||!preg_match('/^[a-f0-9]{32}$/D',$room)||!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id))throw new DomainException('Invalid variant',422);
    respond(gymFloorMapVariantGet($db,$user,$gym,$room,$id));return;
   }
   if($action==='catalog'){
    $rows=query($db,'SELECT i.id AS instanceId,i.inventory_no AS inventoryNo,e.id AS equipmentId,e.data,e.photos,p.room_id AS roomId FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id LEFT JOIN gym_equipment_placements p ON p.instance_id=i.id AND p.gym_id=e.gym_id WHERE e.gym_id=? AND e.archived=0 AND i.archived=0 AND i.presence_confirmed=1 ORDER BY i.inventory_no',$gym)->fetchAll();
    $catalog=array_map(static function($r){$d=json_decode($r['data'],true,512,JSON_THROW_ON_ERROR);$photos=json_decode($r['photos']??'[]',true,512,JSON_THROW_ON_ERROR);return ['instanceId'=>$r['instanceId'],'equipmentId'=>$r['equipmentId'],'inventoryNo'=>$r['inventoryNo'],'roomId'=>$r['roomId'],'name'=>(string)($d['name']??'Тренажёр'),'photoCount'=>is_array($photos)?count($photos):0];},$rows);
    respond(['catalog'=>$catalog]);return;
   }
   if($action==='history'){respond(['history'=>gymFloorMapHistory($db,$user,$gym)]);return;}
   if($action==='restorePreview'){
    $source=filter_var($_GET['revision']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>4294967295]]);
    if($source===false)throw new DomainException('Invalid source revision',422);
    respond(gymFloorMapRestorePreview($db,$user,$gym,$source));return;
   }
   if($action!=='draft')throw new DomainException('Invalid action',422);
   $db->beginTransaction();
   try{
    $state=query($db,'SELECT draft_revision,published_revision FROM gym_floor_map_state WHERE gym_id=?',$gym)->fetch();
    $map=gymFloorMapSnapshot($db,$gym,true);
    $db->commit();
   }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
   respond(['draftRevision'=>(int)($state['draft_revision']??1),'publishedRevision'=>isset($state['published_revision'])?(int)$state['published_revision']:null,'map'=>$map]);return;
  }
  $variantAction=$body->action??null;
  if($variantAction==='saveVariant'){
   $room=$body->roomId??null;$name=$body->name??null;$variantId=$body->variantId??null;$renameOnly=$body->renameOnly??false;$expectedRevision=$body->expectedRevision??null;
   if(!is_string($room)||!preg_match('/^[a-f0-9]{32}$/D',$room)||!is_string($name)||!is_bool($renameOnly)||($variantId!==null&&(!is_string($variantId)||!preg_match('/^[a-f0-9]{32}$/D',$variantId)))||(!$renameOnly&&(!is_int($expectedRevision)||$expectedRevision<0||!($body->layout??null) instanceof stdClass||!is_array($body->placements??null))))throw new DomainException('Invalid variant',422);
   $layout=$renameOnly?[]:json_decode(json_encode($body->layout,JSON_THROW_ON_ERROR),true,512,JSON_THROW_ON_ERROR);
   $placements=$renameOnly?[]:json_decode(json_encode($body->placements,JSON_THROW_ON_ERROR),true,512,JSON_THROW_ON_ERROR);
   respond(gymFloorMapVariantSave($db,$user,$gym,$room,$variantId,$name,$layout,$placements,$renameOnly,$expectedRevision));return;
  }
  if($variantAction==='deleteVariant'){
   $room=$body->roomId??null;$id=$body->variantId??null;
   if(!is_string($room)||!preg_match('/^[a-f0-9]{32}$/D',$room)||!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id))throw new DomainException('Invalid variant',422);
   respond(gymFloorMapVariantDelete($db,$user,$gym,$room,$id));return;
  }
  $expected=$body->expectedRevision??null;
  if(!is_int($expected)||$expected<1||$expected>4294967295)throw new DomainException('Invalid revision',422);
  $str=static function(string $k)use($body):string{if(!is_string($body->$k??null))throw new DomainException('Invalid field: '.$k,422);return $body->$k;};
  $order=$body->order??0;
  if(!is_int($order)||$order< -2147483648||$order>2147483647)throw new DomainException('Invalid order',422);
  $num=static function(string $k)use($body):float{ $v=$body->$k??null;if((!is_int($v)&&!is_float($v))||!is_finite((float)$v))throw new DomainException('Invalid field: '.$k,422);return (float)$v;};
  $layout=static function()use($body):array{if(!($body->layout??null) instanceof stdClass)throw new DomainException('Invalid layout',422);return json_decode(json_encode($body->layout,JSON_THROW_ON_ERROR),true,512,JSON_THROW_ON_ERROR);};
  $source=static function()use($body):int{$v=$body->sourceRevision??null;if(!is_int($v)||$v<1||$v>4294967295)throw new DomainException('Invalid source revision',422);return $v;};
  $placements=static function()use($body):array{if(!is_array($body->placements??null))throw new DomainException('Invalid placements',422);return json_decode(json_encode($body->placements,JSON_THROW_ON_ERROR),true,512,JSON_THROW_ON_ERROR);};
  $result=match($body->action??null){
   'createFloor'=>gymFloorMapCreateFloor($db,$user,$gym,$expected,$str('name'),$order),
   'createRoom'=>gymFloorMapCreateRoom($db,$user,$gym,$expected,$str('floorId'),$str('name'),$order),
   'editNode'=>gymFloorMapEditNode($db,$user,$gym,$expected,$str('kind'),$str('id'),$str('name'),$order),
   'archiveNode'=>gymFloorMapArchiveNode($db,$user,$gym,$expected,$str('kind'),$str('id')),
   'transformRoom'=>gymFloorMapTransformRoom($db,$user,$gym,$expected,$str('id'),$num('x'),$num('y'),$num('rotation')),
   'saveRoom'=>gymFloorMapSaveRoom($db,$user,$gym,$expected,$str('roomId'),$layout(),$placements()),
   'saveGeometry'=>gymFloorMapSaveGeometry($db,$user,$gym,$expected,$str('roomId'),$layout()),
   'placeEquipment'=>gymFloorMapPlaceEquipment($db,$user,$gym,$expected,$str('instanceId'),$str('roomId'),$num('x'),$num('y'),$num('width'),$num('depth'),$num('rotation')),
   'removeEquipment'=>gymFloorMapRemoveEquipment($db,$user,$gym,$expected,$str('instanceId')),
   'publish'=>['publishedRevision'=>gymFloorMapPublish($db,$user,$gym,$expected)],
   'restoreDraft'=>gymFloorMapRestoreDraft($db,$user,$gym,$expected,$source()),
   default=>throw new DomainException('Invalid action',422)
  };
  respond($result);
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(RuntimeException $e){fail('Карта клуба недоступна.',503);}
}
