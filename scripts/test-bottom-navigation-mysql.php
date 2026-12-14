<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/rest-settings.php';
function ensureNav(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
$response=null;$status=0;
function respond(array $body,int $code=200):void{global $response,$status;$response=$body;$status=$code;}
function fail(string $error,int $code=400):void{respond(['error'=>$error],$code);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$a='nav-fixture-a';$b='nav-fixture-b';
foreach([$a,$b] as $u)query($db,'INSERT INTO accounts(login,hash,temporary) VALUES(?,?,0)',$u,'test-only');
try{
 $timer=defaultRestSettings();$timer['seconds']=120;
 query($db,'INSERT INTO rest_settings(owner,settings) VALUES(?,?)',$a,encodeJson($timer+['overviewV1'=>['body','week']]));
 $base=defaultBottomNavigation();$items=['gym','body','history'];$make=fn($owner,$base,$items)=>(object)['owner'=>$owner,'base'=>$base,'items'=>$items];
 ensureNav(bottomNavigationConfig($db,$a)===$base,'default');
 saveBottomNavigation($db,['login'=>$a],$make($b,$base,$items));ensureNav($status===400,'owner spoof');
 saveBottomNavigation($db,['login'=>$a],$make($a,$base,$items));ensureNav($status===200&&bottomNavigationConfig($db,$a)===$items,'persist');
 ensureNav(bottomNavigationConfig($db,$b)===$base,'isolation');ensureNav(restSettings($db,$a)['seconds']===120&&overviewLayout($db,$a)===['body','week'],'existing settings preserved');
 saveBottomNavigation($db,['login'=>$a],$make($a,$base,$items));ensureNav($status===200,'retry');
 saveBottomNavigation($db,['login'=>$a],$make($a,$base,['body']));ensureNav($status===409&&$response['bottomNavigation']===$items,'conflict');
 saveBottomNavigation($db,['login'=>$a],$make($a,$items,$base));ensureNav($status===200&&bottomNavigationConfig($db,$a)===$base,'reset');
 echo "BOTTOM_NAV_MYSQL_ISOLATION_CAS_OK\n";
}finally{foreach([$a,$b] as $u){query($db,'DELETE FROM rest_settings WHERE owner=?',$u);query($db,'DELETE FROM accounts WHERE login=?',$u);}}
