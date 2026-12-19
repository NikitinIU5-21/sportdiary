<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym.php';
function gymCheck(bool $ok,string $m): void {if(!$ok)throw new RuntimeException($m);}
function gymCapture(callable $fn,int $expected=200): array {
 http_response_code(200);ob_start();try{$fn();$raw=ob_get_clean();}catch(Throwable $e){ob_end_clean();throw $e;}
 gymCheck(http_response_code()===$expected,'Unexpected HTTP status: '.http_response_code());
 return json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);gymInstall($db);
gymCheck(gymSchemaReady($db),'Gym schema missing');
query($db,'INSERT IGNORE INTO catalog_guard(id) VALUES(1)');
query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description) VALUES('','gym-fixture-exercise','Fixture press','gym-fixture-exercise','Грудь','Fixture')");
$seed=gymCapture(fn()=>gymList($db,false));
gymCheck(count($seed['machines'])===4&&count($seed['gyms'])===1,'Seed not idempotent');
foreach($seed['machines'] as $m){gymCheck(!$m['verified']&&$m['exerciseIds']===[],'Unverified seed exposed links');gymCheck($m['photoCount']===2,'Seed photo count mismatch');}
$media=query($db,"SELECT photos FROM gym_equipment WHERE id='boomerang-001'")->fetchColumn();
foreach(json_decode($media,true,flags:JSON_THROW_ON_ERROR) as $src)gymCheck(gymPhotoValid($src),'Invalid stored WebP');
query($db,"UPDATE gym_equipment SET revision=7 WHERE id='boomerang-001'");gymInstall($db);
gymCheck((int)query($db,"SELECT revision FROM gym_equipment WHERE id='boomerang-001'")->fetchColumn()===7,'Seed rerun overwrote revision');
gymCheck(gymMigrationState($db)==='ready','Schema preflight failed');
$adminUser=['login'=>'fixture-admin','admin'=>1,'temporary'=>0];
$body=(object)['action'=>'machine','id'=>'fixture-machine','gymId'=>'boomerang','revision'=>0,'archived'=>false,'name'=>'Fixture machine','brand'=>'Fixture','model'=>'Test','zone'=>'Test','notes'=>'','setup'=>'','groups'=>['Грудь'],'resistance'=>'Свободные диски','quantity'=>1,'verified'=>true,'exerciseIds'=>['gym-fixture-exercise'],'photos'=>[]];
gymCapture(fn()=>gymEndpoint($db,['admin'=>0],'/api/gym/admin',true,$body),403);
$bad=clone $body;$bad->verified=false;
gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$bad),400);
$bad=clone $body;$bad->groups=[['bad']];
gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$bad),400);
$bad=clone $body;$bad->exerciseIds=['unknown'];
gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$bad),400);
$bad=clone $body;$bad->photos=['data:image/svg+xml;base64,PHN2Zy8+'];
gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$bad),400);
gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$body));
gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$body),409);
$denied=gymCapture(fn()=>gymEndpoint($db,['admin'=>0],'/api/gym',false,new stdClass));
gymCheck($denied===['gyms'=>[],'machines'=>[]],'Anonymous catalogue exposed');
$state=gymCapture(fn()=>gymList($db,false));
$rows=array_column($state['machines'],null,'id');
gymCheck($rows['fixture-machine']['exerciseIds']===['gym-fixture-exercise'],'Link not saved');
query($db,"UPDATE exercises SET archived=1 WHERE owner='' AND id='gym-fixture-exercise'");
$state=gymCapture(fn()=>gymList($db,false));gymCheck(array_column($state['machines'],null,'id')['fixture-machine']['exerciseIds']===[],'Archived exercise exposed');
query($db,"UPDATE exercises SET archived=0 WHERE owner='' AND id='gym-fixture-exercise'");
$body->revision=1;$body->archived=true;gymCapture(fn()=>gymEndpoint($db,$adminUser,'/api/gym/admin',true,$body));
$state=gymCapture(fn()=>gymList($db,false));gymCheck(!isset(array_column($state['machines'],null,'id')['fixture-machine']),'Archived equipment exposed');
$state=gymCapture(fn()=>gymList($db,true));gymCheck(array_column($state['machines'],null,'id')['fixture-machine']['archived'],'Admin archive missing');
echo "GYM_SCHEMA_PERMISSIONS_REVISION_VALIDATION_AND_LINKS_OK\n";
