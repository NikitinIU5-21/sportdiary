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
