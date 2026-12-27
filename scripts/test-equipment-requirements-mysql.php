<?php
declare(strict_types=1);
// Disposable CI fixture only. Never run against production.
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
if($db->query('SELECT DATABASE()')->fetchColumn()!=='lift_fixture')throw new RuntimeException('Fixture required');
require_once __DIR__.'/../lift-diary-private/api.php';
require_once __DIR__.'/../lift-diary-private/equipment-requirements.php';
if(equipmentRequirementsState($db)!=='pending')throw new RuntimeException('Expected empty requirements schema');
equipmentRequirementsInstall($db);
equipmentRequirementsInstall($db);
if(equipmentRequirementsState($db)!=='ready')throw new RuntimeException('Requirements install failed');
function mustReject(PDO $db,string $sql):void{
 try{$db->exec($sql);}catch(PDOException $e){if(str_starts_with((string)$e->getCode(),'23')||in_array((int)($e->errorInfo[1]??0),[3819,4025],true))return;throw $e;}
 throw new RuntimeException('Invalid requirement accepted: '.$sql);
}
$db->beginTransaction();
try{
 $db->exec("INSERT INTO exercises(owner,id,name,canonical,muscle,description,archived,revision) VALUES('','req-test','Fixture','req-test','Грудь','Fixture',0,1)");
 $db->exec("INSERT INTO exercise_equipment_requirement_sets(owner,exercise_id,set_id,label,created_at,updated_at) VALUES('','req-test','a','Dumbbell press',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))");
 $prefix="INSERT INTO exercise_equipment_requirements(owner,exercise_id,set_id,group_no,alternative_no,equipment_role,equipment_class,quantity,configuration_json) VALUES ";
 $db->exec($prefix."('','req-test','a',1,1,'free_weight','dumbbell',2,JSON_OBJECT()),('','req-test','a',2,1,'support','bench',1,JSON_OBJECT())");
 mustReject($db,$prefix."('','req-test','a',3,1,'support','bench',0,JSON_OBJECT())");
 mustReject($db,$prefix."('','req-test','a',0,1,'support','bench',1,JSON_OBJECT())");
 mustReject($db,$prefix."('','req-test','missing',3,1,'support','bench',1,JSON_OBJECT())");
 mustReject($db,$prefix."('','req-test','a',3,1,'support','bench',1,JSON_ARRAY())");
 mustReject($db,"INSERT INTO exercise_equipment_requirements(owner,exercise_id,set_id,group_no,alternative_no,equipment_role,equipment_class,profile_id,quantity,configuration_json) VALUES('','req-test','a',3,1,'support','bench','partial',1,JSON_OBJECT())");
 if((int)$db->query("SELECT COUNT(*) FROM exercise_equipment_requirements WHERE exercise_id='req-test'")->fetchColumn()!==2)throw new RuntimeException('Unexpected fixture rows');
}finally{$db->rollBack();}
echo "EQUIPMENT_REQUIREMENTS_SCHEMA_CONSTRAINTS_OK\n";
