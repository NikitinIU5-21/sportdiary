<?php
declare(strict_types=1);
require_once __DIR__.'/gym.php';

const EQUIPMENT_COMPATIBILITY_TABLES="'movement_patterns','equipment_profiles','equipment_profile_revisions','equipment_profile_modes','equipment_mode_patterns','exercise_movement_patterns','gym_equipment_profile_links','gym_equipment_mode_config','exercise_equipment_compatibility','equipment_catalog_proposals','equipment_catalog_audit'";

function equipmentCompatibilityState(PDO $db): string {
 if(!gymSchemaReady($db))throw new RuntimeException('Gym catalogue required');
 $parents=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('accounts','exercises','gym_locations','gym_equipment')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(count($parents)!==4||array_filter($parents,fn($engine)=>$engine!=='InnoDB'))throw new RuntimeException('Equipment compatibility parent tables required');
 $tables=query($db,'SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.EQUIPMENT_COMPATIBILITY_TABLES.')')->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==11||array_filter($tables,fn($engine)=>$engine!=='InnoDB'))throw new RuntimeException('Partial or incompatible equipment compatibility schema');
 $expected=[
  'movement_patterns'=>['id'=>'varchar(64)','name'=>'varchar(120)','category'=>'varchar(64)','definition'=>'text','status'=>"enum('draft','active','retired')",'revision'=>'int unsigned','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'equipment_profiles'=>['id'=>'varchar(64)','manufacturer'=>'varchar(120)','model'=>'varchar(120)','profile_kind'=>"enum('manufacturer_model','capability_class')",'status'=>"enum('draft','active','retired')",'current_revision'=>'int unsigned','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'equipment_profile_revisions'=>['profile_id'=>'varchar(64)','revision'=>'int unsigned','display_name'=>'varchar(160)','equipment_class'=>'varchar(64)','resistance_type'=>'varchar(64)','profile_data'=>'json','status'=>"enum('draft','review','approved','retired')",'created_by'=>'varchar(48)','created_at'=>'datetime(6)'],
  'equipment_profile_modes'=>['profile_id'=>'varchar(64)','profile_revision'=>'int unsigned','mode_id'=>'varchar(64)','name'=>'varchar(120)','mode_data'=>'json','status'=>"enum('draft','approved','retired')"],
  'equipment_mode_patterns'=>['profile_id'=>'varchar(64)','profile_revision'=>'int unsigned','mode_id'=>'varchar(64)','pattern_id'=>'varchar(64)','role'=>"enum('primary','secondary')"],
  'exercise_movement_patterns'=>['owner'=>'varchar(48)','exercise_id'=>'varchar(100)','pattern_id'=>'varchar(64)','role'=>"enum('primary','secondary')",'source'=>"enum('curated','legacy_review')",'revision'=>'int unsigned'],
  'gym_equipment_profile_links'=>['equipment_id'=>'varchar(64)','profile_id'=>'varchar(64)','profile_revision'=>'int unsigned','status'=>"enum('suggested','confirmed','rejected','needs_review')",'match_source'=>"enum('manual','curated','rule_suggested')",'revision'=>'int unsigned','reviewed_by'=>'varchar(48)','reviewed_at'=>'datetime(6)'],
  'gym_equipment_mode_config'=>['equipment_id'=>'varchar(64)','profile_id'=>'varchar(64)','profile_revision'=>'int unsigned','mode_id'=>'varchar(64)','enabled'=>'tinyint(1)','reason'=>'varchar(500)','revision'=>'int unsigned'],
  'exercise_equipment_compatibility'=>['owner'=>'varchar(48)','exercise_id'=>'varchar(100)','profile_id'=>'varchar(64)','profile_revision'=>'int unsigned','mode_id'=>'varchar(64)','status'=>"enum('suggested','confirmed','rejected','needs_review')",'match_class'=>"enum('exact','strong','partial','incompatible','unknown')",'reason_codes'=>'json','evidence'=>'json','provenance'=>"enum('rule_generated','curator_reviewed','legacy_manual')",'reviewed_by'=>'varchar(48)','reviewed_at'=>'datetime(6)','revision'=>'int unsigned','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'equipment_catalog_proposals'=>['id'=>'char(32)','gym_id'=>'varchar(64)','equipment_id'=>'varchar(64)','proposer_login'=>'varchar(48)','proposal_type'=>"enum('new_profile','profile_change','equipment_mapping','compatibility')",'payload'=>'json','status'=>"enum('pending','approved','rejected','withdrawn')",'reviewed_by'=>'varchar(48)','reviewed_at'=>'datetime(6)','review_reason'=>'varchar(1000)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'equipment_catalog_audit'=>['id'=>'bigint unsigned','actor_login'=>'varchar(48)','action'=>'varchar(64)','entity_type'=>'varchar(64)','entity_id'=>'varchar(128)','previous_revision'=>'int unsigned','new_revision'=>'int unsigned','reason'=>'varchar(1000)','metadata'=>'json','created_at'=>'datetime(6)']
 ];
 $nullable=[
  'equipment_profiles'=>[], 'equipment_profile_revisions'=>['created_by'], 'equipment_profile_modes'=>[], 'equipment_mode_patterns'=>[],
  'exercise_movement_patterns'=>[], 'gym_equipment_profile_links'=>['reviewed_by','reviewed_at'],
  'gym_equipment_mode_config'=>[], 'exercise_equipment_compatibility'=>['reviewed_by','reviewed_at'],
  'equipment_catalog_proposals'=>['equipment_id','proposer_login','reviewed_by','reviewed_at'],
  'equipment_catalog_audit'=>['actor_login','previous_revision','new_revision']
 ];
 $nullable['movement_patterns']=[];
 $actual=[];
 foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.EQUIPMENT_COMPATIBILITY_TABLES.')')->fetchAll() as $r){
  $t=$r['TABLE_NAME'];$c=$r['COLUMN_NAME'];
  if(!isset($expected[$t][$c]))throw new RuntimeException('Unexpected equipment compatibility column');
  $actual[$t][$c]=strtolower($r['COLUMN_TYPE']);
  $wantNullable=in_array($c,$nullable[$t]??[],true)?'YES':'NO';
  if($r['IS_NULLABLE']!==$wantNullable)throw new RuntimeException('Equipment compatibility nullability mismatch');
  if((($c==='id'&&$t!=='equipment_catalog_audit')||in_array($c,['owner','exercise_id','profile_id','mode_id','pattern_id','equipment_id','gym_id','proposer_login','reviewed_by','actor_login','created_by'],true))&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Equipment compatibility ID collation mismatch');
  if(in_array($c,['profile_data','mode_data','reason_codes','evidence','payload','metadata','previous_revision','new_revision','profile_revision','revision','current_revision','enabled','created_at','updated_at','reviewed_at'],true)&&$r['COLLATION_NAME']!==null)throw new RuntimeException('Equipment compatibility numeric/binary column mismatch');
  if($t==='equipment_catalog_audit'&&$c==='id'&&(!str_contains($r['EXTRA'],'auto_increment')))throw new RuntimeException('Equipment catalogue audit ID mismatch');
 }
 foreach($expected as $t=>$columns){$got=$actual[$t]??[];ksort($got);ksort($columns);if($got!==$columns)throw new RuntimeException('Equipment compatibility column contract mismatch');}
 $primary=[];
 foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.EQUIPMENT_COMPATIBILITY_TABLES.') AND INDEX_NAME=\'PRIMARY\' ORDER BY TABLE_NAME,SEQ_IN_INDEX')->fetchAll() as $r)$primary[$r['TABLE_NAME']][]=$r['COLUMN_NAME'];
 $wantedPrimary=[
  'movement_patterns'=>['id'],'equipment_profiles'=>['id'],'equipment_profile_revisions'=>['profile_id','revision'],
  'equipment_profile_modes'=>['profile_id','profile_revision','mode_id'],'equipment_mode_patterns'=>['profile_id','profile_revision','mode_id','pattern_id'],
  'exercise_movement_patterns'=>['owner','exercise_id','pattern_id'],'gym_equipment_profile_links'=>['equipment_id'],
  'gym_equipment_mode_config'=>['equipment_id','mode_id'],
  'exercise_equipment_compatibility'=>['owner','exercise_id','profile_id','profile_revision','mode_id'],
  'equipment_catalog_proposals'=>['id'],'equipment_catalog_audit'=>['id']
 ];
 foreach($wantedPrimary as $t=>$columns)if(($primary[$t]??null)!==$columns)throw new RuntimeException('Equipment compatibility primary key mismatch');
 $fkCounts=['equipment_profile_revisions'=>2,'equipment_profile_modes'=>1,'equipment_mode_patterns'=>2,'exercise_movement_patterns'=>2,'gym_equipment_profile_links'=>3,'gym_equipment_mode_config'=>2,'exercise_equipment_compatibility'=>3,'equipment_catalog_proposals'=>4,'equipment_catalog_audit'=>1];
 $fks=query($db,'SELECT TABLE_NAME,COUNT(DISTINCT CONSTRAINT_NAME) AS n FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.EQUIPMENT_COMPATIBILITY_TABLES.') AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY TABLE_NAME')->fetchAll(PDO::FETCH_KEY_PAIR);
 foreach($fkCounts as $t=>$n)if((int)($fks[$t]??0)!==$n)throw new RuntimeException('Equipment compatibility foreign key mismatch');
 $checks=query($db,"SELECT TABLE_NAME,CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME IN (".EQUIPMENT_COMPATIBILITY_TABLES.") AND CONSTRAINT_TYPE='CHECK'")->fetchAll(PDO::FETCH_KEY_PAIR);
 foreach(['exercise_movement_patterns'=>'exercise_movement_patterns_global_owner_chk','exercise_equipment_compatibility'=>'exercise_equipment_compatibility_global_owner_chk'] as $t=>$name){
  $found=false;foreach($checks as $table=>$constraint)if($table===$t&&$constraint===$name)$found=true;
  if(!$found)throw new RuntimeException('Global exercise owner check constraint missing');
 }
 return 'ready';
}

function equipmentCompatibilityInstall(PDO $db): void {
 $state=equipmentCompatibilityState($db);
 if($state==='pending'){
  $sql=file_get_contents(__DIR__.'/equipment-compatibility.sql');
  if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Equipment compatibility schema file missing');
  foreach(explode(';',$sql) as $statement)if(trim($statement)!=='')$db->exec($statement);
 }
 if(equipmentCompatibilityState($db)!=='ready')throw new RuntimeException('Equipment compatibility schema not ready');
}
