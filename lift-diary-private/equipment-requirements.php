<?php
declare(strict_types=1);
require_once __DIR__.'/equipment-compatibility.php';

function equipmentRequirementsState(PDO $db):string {
 if(equipmentCompatibilityState($db)!=='ready')throw new RuntimeException('Base compatibility schema required');
 $names="'exercise_equipment_requirement_sets','exercise_equipment_requirements'";
 $tables=$db->query("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ($names)")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==2||array_filter($tables,fn($e)=>$e!=='InnoDB'))throw new RuntimeException('Partial requirements schema');
 $expected=[
  'exercise_equipment_requirement_sets'=>[
   'owner'=>'varchar(48)','exercise_id'=>'varchar(100)','set_id'=>'varchar(64)','label'=>'varchar(160)',
   'status'=>"enum('draft','review','approved','retired')",'intrinsic_bodyweight'=>'tinyint(1)','revision'=>'int unsigned',
   'reviewed_by'=>'varchar(48)','reviewed_at'=>'datetime(6)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'
  ],
  'exercise_equipment_requirements'=>[
   'owner'=>'varchar(48)','exercise_id'=>'varchar(100)','set_id'=>'varchar(64)','group_no'=>'smallint unsigned',
   'alternative_no'=>'smallint unsigned','equipment_role'=>'varchar(64)','equipment_class'=>'varchar(64)',
   'profile_id'=>'varchar(64)','profile_revision'=>'int unsigned','mode_id'=>'varchar(64)',
   'quantity'=>'smallint unsigned','configuration_json'=>'json'
  ]
 ];
 $nullable=[
  'exercise_equipment_requirement_sets'=>['reviewed_by','reviewed_at'],
  'exercise_equipment_requirements'=>['profile_id','profile_revision','mode_id']
 ];
 $ascii=['owner','exercise_id','set_id','equipment_role','equipment_class','profile_id','mode_id'];
 $actual=[];
 foreach($expected as $table=>$columns){
  $rows=$db->query("SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='$table' ORDER BY ORDINAL_POSITION")->fetchAll(PDO::FETCH_ASSOC);
  foreach($rows as $row){
   $column=$row['COLUMN_NAME'];
   if(!isset($columns[$column]))throw new RuntimeException('Unexpected requirements column');
   if(strtolower($row['COLUMN_TYPE'])!==$columns[$column])throw new RuntimeException('Requirements column type mismatch');
   $wantNullable=in_array($column,$nullable[$table],true)?'YES':'NO';
   if($row['IS_NULLABLE']!==$wantNullable)throw new RuntimeException('Requirements column nullability mismatch');
   if(in_array($column,$ascii,true)&&$row['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Requirements identifier collation mismatch');
   if(in_array($column,['revision','group_no','alternative_no','quantity','intrinsic_bodyweight','profile_revision','reviewed_at','created_at','updated_at','configuration_json'],true)&&$row['COLLATION_NAME']!==null)throw new RuntimeException('Requirements typed column collation mismatch');
   if($row['EXTRA']!=='')throw new RuntimeException('Unexpected requirements column extra');
   $actual[$table][]=$column;
  }
  if(($actual[$table]??[])!==array_keys($columns))throw new RuntimeException('Requirements column contract mismatch');
  $pk=$db->query("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='$table' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX")->fetchAll(PDO::FETCH_COLUMN);
  $wantPk=$table==='exercise_equipment_requirements'?['owner','exercise_id','set_id','group_no','alternative_no']:['owner','exercise_id','set_id'];
  if($pk!==$wantPk)throw new RuntimeException('Requirements primary key mismatch');
 }
 $checks=$db->query("SELECT tc.TABLE_NAME,tc.CONSTRAINT_NAME,cc.CHECK_CLAUSE FROM information_schema.TABLE_CONSTRAINTS tc JOIN information_schema.CHECK_CONSTRAINTS cc ON cc.CONSTRAINT_SCHEMA=tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME=tc.CONSTRAINT_NAME WHERE tc.TABLE_SCHEMA=DATABASE() AND tc.TABLE_NAME IN ($names) AND tc.CONSTRAINT_TYPE='CHECK' AND tc.ENFORCED='YES'")->fetchAll(PDO::FETCH_ASSOC);
 $clauses=[];
 foreach($checks as $check){
  $clause=strtolower(preg_replace('/[\\s`()]+/u','',$check['CHECK_CLAUSE'])??'');
  $clause=str_replace(['_ascii','_utf8mb4'], '', $clause);
  $clause=str_replace(chr(92),'',$clause);
  $clauses[$check['CONSTRAINT_NAME']]=$clause;
 }
 $wantedChecks=[
  'eq_req_set_global_chk'=>["owner=''",'exercise_equipment_requirement_sets'],
  'eq_req_set_revision_chk'=>['revision>0','exercise_equipment_requirement_sets'],
  'eq_req_set_bodyweight_chk'=>['intrinsic_bodyweightin0,1','exercise_equipment_requirement_sets'],
  'eq_req_positive_chk'=>['group_no>0andalternative_no>0andquantity>0','exercise_equipment_requirements'],
  'eq_req_class_chk'=>["equipment_role<>''andequipment_class<>''",'exercise_equipment_requirements'],
  'eq_req_triple_chk'=>['profile_idisnullandprofile_revisionisnullandmode_idisnullorprofile_idisnotnullandprofile_revisionisnotnullandmode_idisnotnull','exercise_equipment_requirements'],
  'eq_req_config_chk'=>["json_typeconfiguration_json='object'",'exercise_equipment_requirements']
 ];
 if(count($clauses)!==count($wantedChecks))throw new RuntimeException('Requirements CHECK constraint count mismatch');
 foreach($wantedChecks as $name=>[$fragment,$table]){
  if(!isset($clauses[$name])||$clauses[$name]!==$fragment)throw new RuntimeException('Requirements CHECK expression mismatch: '.$name.' actual='.($clauses[$name]??'<missing>').' expected='.$fragment);
  $found=$db->query("SELECT TABLE_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_NAME=".$db->quote($name))->fetchColumn();
  if($found!==$table)throw new RuntimeException('Requirements CHECK table mismatch');
 }
 $fks=$db->query("SELECT k.CONSTRAINT_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME IN ($names) AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION")->fetchAll(PDO::FETCH_NUM);
 $want=[
  ['eq_req_mode_fk','profile_id','equipment_profile_modes','profile_id','NO ACTION','NO ACTION'],
  ['eq_req_mode_fk','profile_revision','equipment_profile_modes','profile_revision','NO ACTION','NO ACTION'],
  ['eq_req_mode_fk','mode_id','equipment_profile_modes','mode_id','NO ACTION','NO ACTION'],
  ['eq_req_parent_fk','owner','exercise_equipment_requirement_sets','owner','NO ACTION','NO ACTION'],
  ['eq_req_parent_fk','exercise_id','exercise_equipment_requirement_sets','exercise_id','NO ACTION','NO ACTION'],
  ['eq_req_parent_fk','set_id','exercise_equipment_requirement_sets','set_id','NO ACTION','NO ACTION'],
  ['eq_req_set_exercise_fk','owner','exercises','owner','NO ACTION','NO ACTION'],
  ['eq_req_set_exercise_fk','exercise_id','exercises','id','NO ACTION','NO ACTION'],
  ['eq_req_set_reviewer_fk','reviewed_by','accounts','login','NO ACTION','SET NULL']
 ];
 if($fks!==$want)throw new RuntimeException('Requirements foreign key contract mismatch actual='.json_encode($fks,JSON_UNESCAPED_SLASHES).' expected='.json_encode($want,JSON_UNESCAPED_SLASHES));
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
