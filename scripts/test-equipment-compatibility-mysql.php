<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/equipment-compatibility.php';

function equipmentCompatibilityCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function equipmentCompatibilityMustFail(callable $work,string $message):void{
 try{$work();}catch(PDOException $e){return;}
 throw new RuntimeException($message);
}
function equipmentCompatibilityCli(string $mode):string{
 $config=tempnam(sys_get_temp_dir(),'equipment-compat-config-');
 if($config===false)throw new RuntimeException('Unable to create fixture config');
 $settings=['db_host'=>'127.0.0.1','db_port'=>3306,'db_name'=>'lift_fixture','db_user'=>'lift_fixture','db_password'=>'fixture-only-password'];
 file_put_contents($config,'<?php return '.var_export($settings,true).';');chmod($config,0600);
 try{
  $pipes=[];$proc=proc_open([PHP_BINARY,__DIR__.'/../lift-diary-private/migrate-equipment-compatibility.php',$mode,$config],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
  if(!is_resource($proc))throw new RuntimeException('Unable to start equipment compatibility migration CLI');
  fclose($pipes[0]);$stdout=stream_get_contents($pipes[1]);fclose($pipes[1]);$stderr=stream_get_contents($pipes[2]);fclose($pipes[2]);$status=proc_close($proc);
  if($status!==0)throw new RuntimeException('Equipment compatibility migration CLI failed: '.trim($stderr));
  return $stdout;
 }finally{if(is_file($config))unlink($config);}
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
$initial=equipmentCompatibilityState($db);
equipmentCompatibilityCheck(in_array($initial,['pending','ready'],true),'Unexpected equipment compatibility schema state');
$preview=equipmentCompatibilityCli('--preview');
equipmentCompatibilityCheck(str_contains($preview,'EQUIPMENT_COMPATIBILITY_SCHEMA_STATE='.strtoupper($initial))&&str_contains($preview,'EQUIPMENT_COMPATIBILITY_PREVIEW_OK'),'Read-only preview failed');
if($initial==='pending'){
 $before=(int)query($db,'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.EQUIPMENT_COMPATIBILITY_TABLES.')')->fetchColumn();
 equipmentCompatibilityCheck($before===0,'Preview created compatibility tables');
 equipmentCompatibilityCheck(str_contains(equipmentCompatibilityCli('--apply'),'EQUIPMENT_COMPATIBILITY_SCHEMA_READY'),'Apply did not report schema ready');
}
equipmentCompatibilityCheck(equipmentCompatibilityState($db)==='ready','Schema is not ready after migration');
equipmentCompatibilityCheck(str_contains(equipmentCompatibilityCli('--preview'),'EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=READY'),'Ready preview failed');
equipmentCompatibilityInstall($db);
equipmentCompatibilityCheck(equipmentCompatibilityState($db)==='ready','Repeated install changed schema state');
$emptyTables=['movement_patterns','equipment_profiles','equipment_profile_revisions','equipment_profile_modes','equipment_mode_patterns','exercise_movement_patterns','gym_equipment_profile_links','gym_equipment_mode_config','exercise_equipment_compatibility','equipment_catalog_proposals','equipment_catalog_audit'];
foreach($emptyTables as $table)equipmentCompatibilityCheck((int)query($db,"SELECT COUNT(*) FROM $table")->fetchColumn()===0,"Migration seeded unexpected data into $table");

$db->beginTransaction();
try {
$platform='equipment-compat-platform-fixture';$clubAdmin='equipment-compat-club-admin-fixture';$athlete='equipment-compat-athlete-fixture';
foreach([[$platform,1,'super_admin'],[$clubAdmin,0,'club_admin'],[$athlete,0,'athlete']] as [$login,$admin,$type]){
 query($db,'INSERT INTO accounts(login,hash,admin,account_type,active,temporary,generation) VALUES(?,?,?,?,1,0,0) ON DUPLICATE KEY UPDATE login=login',$login,makePasswordHash('fixture-password'),$admin,$type);
}
$gym='equipment-compat-gym-fixture';
query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)',$gym,'Compatibility fixture','');
$equipment='equipment-compat-machine-fixture';
query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos,archived,revision) VALUES(?,?,JSON_OBJECT("quantity",1),JSON_ARRAY(),0,1) ON DUPLICATE KEY UPDATE id=id',$equipment,$gym);
query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description,archived,revision) VALUES(?,?,?,?,?,?,0,1) ON DUPLICATE KEY UPDATE id=VALUES(id)','', 'equipment-compat-exercise-fixture','Fixture exercise','fixture-canonical','Спина','Fixture');
query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description,archived,revision) VALUES(?,?,?,?,?,?,0,1) ON DUPLICATE KEY UPDATE id=VALUES(id)',$athlete,'equipment-compat-personal-fixture','Personal fixture','personal-canonical','Спина','Fixture');

query($db,'INSERT INTO movement_patterns(id,name,category,definition,status,revision,created_at,updated_at) VALUES(?,?,?,?,\'active\',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))','horizontal-pull','Горизонтальная тяга','pull','Horizontal pulling movement');
query($db,'INSERT INTO equipment_profiles(id,manufacturer,model,profile_kind,status,current_revision,created_at,updated_at) VALUES(?,?,?,\'capability_class\',\'draft\',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))','fixture-row-profile','','');
query($db,'INSERT INTO equipment_profile_revisions(profile_id,revision,display_name,equipment_class,resistance_type,profile_data,status,created_by,created_at) VALUES(?,1,?,?,?,JSON_OBJECT(),\'approved\',?,UTC_TIMESTAMP(6))','fixture-row-profile','Fixture row','strength-machine','weight-stack',$platform);
query($db,'INSERT INTO equipment_profile_modes(profile_id,profile_revision,mode_id,name,mode_data,status) VALUES(?,1,?,?,JSON_OBJECT(),\'approved\')','fixture-row-profile','horizontal-row','Horizontal row');
query($db,'INSERT INTO equipment_mode_patterns(profile_id,profile_revision,mode_id,pattern_id,role) VALUES(?,1,?, ?,\'primary\')','fixture-row-profile','horizontal-row','horizontal-pull');
query($db,'INSERT INTO exercise_movement_patterns(owner,exercise_id,pattern_id,role,source,revision) VALUES(\'\',?,?,\'primary\',\'curated\',1)','equipment-compat-exercise-fixture','horizontal-pull');
equipmentCompatibilityMustFail(fn()=>query($db,'INSERT INTO exercise_movement_patterns(owner,exercise_id,pattern_id,role,source,revision) VALUES(?,?,?,\'primary\',\'curated\',1)',$athlete,'equipment-compat-personal-fixture','horizontal-pull'),'Personal exercise entered global movement mapping');

query($db,'INSERT INTO gym_equipment_profile_links(equipment_id,profile_id,profile_revision,status,match_source,revision,reviewed_by,reviewed_at) VALUES(?,?,1,\'confirmed\',\'manual\',1,?,UTC_TIMESTAMP(6))',$equipment,'fixture-row-profile',$platform);
query($db,'INSERT INTO gym_equipment_mode_config(equipment_id,profile_id,profile_revision,mode_id,enabled,reason,revision) VALUES(?,?,1,?,1,\'Confirmed fixture configuration\',1)',$equipment,'fixture-row-profile','horizontal-row');
equipmentCompatibilityMustFail(fn()=>query($db,'INSERT INTO gym_equipment_mode_config(equipment_id,profile_id,profile_revision,mode_id,enabled,reason,revision) VALUES(?,?,1,?,1,\'bad profile\',1)',$equipment,'missing-profile','horizontal-row'),'Mode config accepted a different profile link');
query($db,'INSERT INTO exercise_equipment_compatibility(owner,exercise_id,profile_id,profile_revision,mode_id,status,match_class,reason_codes,evidence,provenance,reviewed_by,reviewed_at,revision,created_at,updated_at) VALUES(\'\',?,?,1,?,\'confirmed\',\'exact\',JSON_ARRAY(\'pattern-match\'),JSON_OBJECT(),\'curator_reviewed\',?,UTC_TIMESTAMP(6),1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))','equipment-compat-exercise-fixture','fixture-row-profile','horizontal-row',$platform);
equipmentCompatibilityMustFail(fn()=>query($db,'INSERT INTO exercise_equipment_compatibility(owner,exercise_id,profile_id,profile_revision,mode_id,status,match_class,reason_codes,evidence,provenance,revision,created_at,updated_at) VALUES(?,?,?,1,?,\'suggested\',\'unknown\',JSON_ARRAY(),JSON_OBJECT(),\'rule_generated\',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',$athlete,'equipment-compat-personal-fixture','fixture-row-profile','horizontal-row'),'Personal exercise entered global compatibility table');
query($db,'INSERT INTO equipment_catalog_proposals(id,gym_id,equipment_id,proposer_login,proposal_type,payload,status,created_at,updated_at) VALUES(?,?,?,?,?,JSON_OBJECT(),\'pending\',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))',bin2hex(random_bytes(16)),$gym,$equipment,$clubAdmin,'new_profile');
query($db,'INSERT INTO equipment_catalog_audit(actor_login,action,entity_type,entity_id,reason,metadata,created_at) VALUES(?,?,?,?,?,JSON_OBJECT(),UTC_TIMESTAMP(6))',$platform,'profile.approve','equipment_profile','fixture-row-profile','Fixture approval');

} finally {
 if($db->inTransaction())$db->rollBack();
}
foreach($emptyTables as $table)equipmentCompatibilityCheck((int)query($db,"SELECT COUNT(*) FROM $table")->fetchColumn()===0,"Fixture leaked rows into $table");
$db->exec('ALTER TABLE movement_patterns MODIFY COLUMN name VARCHAR(121) NOT NULL');
try{
 try{equipmentCompatibilityState($db);throw new RuntimeException('Malformed compatibility schema was accepted');}
 catch(RuntimeException $e){if($e->getMessage()==='Malformed compatibility schema was accepted')throw $e;}
}finally{$db->exec('ALTER TABLE movement_patterns MODIFY COLUMN name VARCHAR(120) NOT NULL');}
equipmentCompatibilityCheck(equipmentCompatibilityState($db)==='ready','Schema contract did not recover after malformed-schema test');
echo "EQUIPMENT_COMPATIBILITY_SCHEMA_PREVIEW_APPLY_FKS_CHECKS_IDEMPOTENCE_OK\n";
