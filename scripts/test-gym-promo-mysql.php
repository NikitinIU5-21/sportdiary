<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require_once __DIR__.'/../lift-diary-private/gym-promo.php';
require_once __DIR__.'/../lift-diary-private/gym-promo-schema.php';
function promoCheck(bool $ok,string $msg):void{if(!$ok)throw new RuntimeException($msg);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymPromoInstall($db);gymPromoInstall($db);
promoCheck(gymPromoSchemaState($db)==='ready','Schema not ready');
foreach(['admin','report'] as $route){
 $path='/api/gym/promo/'.$route;
 promoCheck(!accountRouteAllowed('athlete',$path),'Athlete admin route allowed');
 promoCheck(accountRouteAllowed('club_admin',$path),'Club admin route blocked');
}
$a='promo-fixture-a';$b='promo-fixture-b';
$admin=['login'=>'promo-fixture-admin','admin'=>1,'account_type'=>'super_admin','temporary'=>0];
$athlete=['login'=>'promo-fixture-athlete','admin'=>0,'account_type'=>'athlete','temporary'=>0];
$_GET=[];
foreach([$a,$b] as $g){query($db,'DELETE FROM gym_promo_daily WHERE gym_id=?',$g);query($db,'DELETE FROM gym_promotions WHERE gym_id=?',$g);query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE archived=0',$g,$g,'Fixture');}
try{
 promoCheck(gymPromoForPlacement($db,$a,'qr')===null,'Default promotion exposed');
 $v=gymPromoDefaults();$v['enabled']=true;$v['show_program']=false;
 $saved=gymPromoSave($db,$admin,$a,$v,0);
 promoCheck($saved['revision']===1,'Revision not incremented');
 promoCheck(gymPromoForPlacement($db,$a,'qr')!==null,'Enabled QR hidden');
 promoCheck(gymPromoForPlacement($db,$a,'program')===null,'Disabled placement exposed');
 promoCheck(gymPromoForPlacement($db,$b,'qr')===null,'Cross-club leak');
 foreach([fn()=>gymPromoSave($db,$admin,$a,$v,0),fn()=>gymPromoAdminRead($db,$athlete,$a)] as $i=>$call){
  $denied=false;try{$call();}catch(DomainException $e){$denied=$e->getCode()===($i===0?409:404);}promoCheck($denied,'Expected denial missing');
 }
 query($db,"INSERT INTO gym_promo_daily(gym_id,day,placement,impressions,clicks) VALUES(?,UTC_DATE(),'qr',20,3),(?,UTC_DATE(),'qr',99,99)",$a,$b);
 $report=gymPromoReport($db,$admin,$a,7);
 promoCheck($report['rows'][0]['impressions']===20&&$report['rows'][0]['clicks']===3&&(float)$report['rows'][0]['ctr']===15.0,'Report isolation or CTR incorrect');
}finally{foreach([$a,$b] as $g){query($db,'DELETE FROM gym_promo_daily WHERE gym_id=?',$g);query($db,'DELETE FROM gym_promotions WHERE gym_id=?',$g);query($db,'DELETE FROM gym_locations WHERE id=?',$g);}}
echo "Promotion MySQL fixture passed\n";
