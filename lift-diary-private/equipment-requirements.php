<?php
declare(strict_types=1);
require_once __DIR__.'/equipment-compatibility.php';
function equipmentRequirementsState(PDO $db):string {
 if(equipmentCompatibilityState($db)!=='ready')throw new RuntimeException('Base compatibility schema required');
 $names="'exercise_equipment_requirement_sets','exercise_equipment_requirements'";
 $tables=$db->query("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ($names)")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==2||array_filter($tables,fn($e)=>$e!=='InnoDB'))throw new RuntimeException('Partial requirements schema');
 $expected=['exercise_equipment_requirement_sets'=>['owner','exercise_id','set_id','label','status','intrinsic_bodyweight','revision','reviewed_by','reviewed_at','created_at','updated_at'],'exercise_equipment_requirements'=>['owner','exercise_id','set_id','group_no','alternative_no','equipment_role','equipment_class','profile_id','profile_revision','mode_id','quantity','configuration_json']];
 foreach($expected as $table=>$columns){
  $actual=$db->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='$table' ORDER BY ORDINAL_POSITION")->fetchAll(PDO::FETCH_COLUMN);
  if($actual!==$columns)throw new RuntimeException('Requirements column mismatch');
  $pk=$db->query("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='$table' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX")->fetchAll(PDO::FETCH_COLUMN);
  if($pk!==array_slice($columns,0,$table==='exercise_equipment_requirements'?5:3))throw new RuntimeException('Requirements primary key mismatch');
 }
 $checks=$db->query("SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ($names) AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'")->fetchAll(PDO::FETCH_COLUMN);
 foreach(['eq_req_set_global_chk','eq_req_set_revision_chk','eq_req_set_bodyweight_chk','eq_req_positive_chk','eq_req_class_chk','eq_req_triple_chk','eq_req_config_chk'] as $name)if(!in_array($name,$checks,true))throw new RuntimeException('Missing requirements check '.$name);
 $fks=$db->query("SELECT CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ($names) AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY CONSTRAINT_NAME,ORDINAL_POSITION")->fetchAll(PDO::FETCH_NUM);
 $want=[['eq_req_mode_fk','profile_id','equipment_profile_modes','profile_id'],['eq_req_mode_fk','profile_revision','equipment_profile_modes','profile_revision'],['eq_req_mode_fk','mode_id','equipment_profile_modes','mode_id'],['eq_req_parent_fk','owner','exercise_equipment_requirement_sets','owner'],['eq_req_parent_fk','exercise_id','exercise_equipment_requirement_sets','exercise_id'],['eq_req_parent_fk','set_id','exercise_equipment_requirement_sets','set_id'],['eq_req_set_exercise_fk','owner','exercises','owner'],['eq_req_set_exercise_fk','exercise_id','exercises','id'],['eq_req_set_reviewer_fk','reviewed_by','accounts','login']];
 if($fks!==$want)throw new RuntimeException('Requirements foreign key mismatch');
 return 'ready';
}
function equipmentRequirementsInstall(PDO $db):void {
 if(equipmentRequirementsState($db)==='pending'){
  $sql=file_get_contents(__DIR__.'/equipment-requirements.sql');
  if(!$sql)throw new RuntimeException('Missing requirements SQL');
  foreach(explode(';',$sql) as $statement)if(trim($statement)!=='')$db->exec($statement);
 }
 if(equipmentRequirementsState($db)!=='ready')throw new RuntimeException('Requirements schema not ready');
}
