<?php
declare(strict_types=1);
// Only the synthetic CI fixture, never a production database.
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/rest-settings.php';
function checkOverviewDb(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
$response=null;$status=0;
function respond(array $body,int $code=200):void{global $response,$status;$response=$body;$status=$code;}
function fail(string $error,int $code=400):void{respond(['error'=>$error],$code);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$a='overview-fixture-a';$b='overview-fixture-b';
foreach([$a,$b] as $u)query($db,'INSERT INTO accounts(login,hash,temporary) VALUES(?,?,0)',$u,'test-only');
try{
 $timer=defaultRestSettings();$timer['seconds']=120;
 query($db,'INSERT INTO rest_settings(owner,settings) VALUES(?,?)',$a,encodeJson($timer+['overviewV1'=>['body','week'],'character'=>['marker'=>'synthetic']]));
 $base=overviewConfig($db,$a);$other=overviewConfig($db,$b);
 checkOverviewDb(array_column($base,'type')===['body','week'],'V1 compatibility');
 checkOverviewDb(array_column($other,'type')===defaultOverviewLayout(),'default for new user');
 $items=[['id'=>'exercise-1','type'=>'exercise','size'=>'wide','settings'=>['period'=>'30','exerciseId'=>'bench','metric'=>'weight']],['id'=>'exercise-2','type'=>'exercise','size'=>'expanded','settings'=>['period'=>'90','exerciseId'=>'squat','metric'=>'volume']],['id'=>'body','type'=>'body','size'=>'wide','settings'=>(object)[]]];
 $request=fn($owner,$base,$items)=>json_decode(encodeJson(['owner'=>$owner,'base'=>$base,'items'=>$items]));
 saveOverviewConfig($db,['login'=>$a],$request($b,$base,$items));
 checkOverviewDb($status===400&&encodeJson(overviewConfig($db,$a))===encodeJson($base),'spoofed owner rejected');
 saveOverviewConfig($db,['login'=>$a],$request($a,$base,$items));
 checkOverviewDb($status===200,'save');
 $saved=overviewConfig($db,$a);
 checkOverviewDb(encodeJson($saved)===encodeJson($items),'stored independent graph settings');
 checkOverviewDb(encodeJson(overviewConfig($db,$b))===encodeJson($other),'account isolation');
 checkOverviewDb(restSettings($db,$a)['seconds']===120,'timer preserved');
 $raw=json_decode(query($db,'SELECT settings FROM rest_settings WHERE owner=?',$a)->fetchColumn());
 checkOverviewDb($raw->character->marker==='synthetic'&&$raw->overviewV1===['body'],'other settings preserved and legacy projection');
 saveOverviewConfig($db,['login'=>$a],$request($a,$base,$items));
 checkOverviewDb($status===200,'idempotent retry');
 saveOverviewConfig($db,['login'=>$a],$request($a,$base,[]));
 checkOverviewDb($status===409&&encodeJson($response['overviewConfig'])===encodeJson($saved),'stale update rejected');
 saveOverviewConfig($db,['login'=>$a],$request($a,$saved,[]));
 checkOverviewDb($status===200&&overviewConfig($db,$a)===[],'explicit empty layout persisted');
 checkOverviewDb(encodeJson(overviewConfig($db,$b))===encodeJson($other),'second account unchanged');
 echo "OVERVIEW_MYSQL_V1_V2_CAS_ISOLATION_OK\n";
}finally{foreach([$a,$b] as $u){query($db,'DELETE FROM rest_settings WHERE owner=?',$u);query($db,'DELETE FROM accounts WHERE login=?',$u);}}
