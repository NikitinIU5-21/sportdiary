<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
function characterCheck(bool $ok,string $m): void {if(!$ok)throw new RuntimeException($m);}
function characterCapture(callable $fn,int $expected=200):array {
 http_response_code(200);ob_start();try{$fn();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 characterCheck(http_response_code()===$expected,'Unexpected HTTP status');
 return json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
$one=['login'=>'character-fixture-one'];$two=['login'=>'character-fixture-two'];
foreach([$one,$two] as $user)query($db,'INSERT INTO accounts(login,hash) VALUES (?,?)',$user['login'],'synthetic');
$pref=(object)['name'=>'Жимыч','enabled'=>true,'hero'=>5,'outfit'=>6,'size'=>110,'frequency'=>'events','behavior'=>'calm','speech'=>false,'hideOnInput'=>true];
characterCheck(characterSettings($db,$one['login'])===null,'New account has settings unexpectedly');
$timer=(object)array_replace(defaultRestSettings(),['seconds'=>45]);
characterCapture(fn()=>saveRestSettings($db,$one,$timer));
$saved=characterCapture(fn()=>saveCharacterSettings($db,$one,$pref))['characterSettings'];
characterCheck($saved['name']==='Жимыч'&&$saved['hero']===2&&$saved['outfit']===6,'Character save failed');
characterCheck(restSettings($db,$one['login'])['seconds']===45,'Character changed timer');
$timer->seconds=120;characterCapture(fn()=>saveRestSettings($db,$one,$timer));
characterCheck(characterSettings($db,$one['login'])===$saved,'Timer save erased character');
characterCheck(characterSettings($db,$two['login'])===null,'Cross-account leak');
// Simulate a pre-release account row with a retired hero, without changing its other fields.
$legacy=array_replace($saved,['hero'=>4]);
query($db,'UPDATE rest_settings SET settings=JSON_MERGE_PATCH(settings,?) WHERE owner=?',encodeJson(['character'=>$legacy]),$one['login']);
characterCheck(characterSettings($db,$one['login'])===$saved,'Retired stored hero did not normalize');
foreach([0,1,2] as $hero){$active=clone $pref;$active->hero=$hero;$result=characterCapture(fn()=>saveCharacterSettings($db,$one,$active))['characterSettings'];characterCheck($result['hero']===$hero,'Active hero changed');}
$bad=clone $pref;$bad->hero=6;characterCapture(fn()=>saveCharacterSettings($db,$one,$bad),400);
characterCheck(characterSettings($db,$one['login'])===$saved,'Invalid settings changed account');
$bad=clone $pref;$bad->name=str_repeat('я',31);characterCapture(fn()=>saveCharacterSettings($db,$one,$bad),400);
characterCheck(characterSettings($db,$one['login'])===$saved,'Oversized name changed account');
echo "CHARACTER_ACCOUNT_PREFERENCES_AND_TIMER_ISOLATION_OK\n";
