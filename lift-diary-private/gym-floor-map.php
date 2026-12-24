<?php
declare(strict_types=1);
require_once __DIR__.'/gym.php';

const GYM_FLOOR_MAP_TABLES="'gym_floor_levels','gym_floor_rooms','gym_floor_plans','gym_floor_plan_revisions','gym_equipment_placements','gym_floor_map_revisions','gym_floor_map_state'";

function gymFloorMapState(PDO $db): string {
 if(!gymSchemaReady($db))throw new RuntimeException('Gym catalog required');
 $base=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('accounts','gym_equipment_instances')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(count($base)!==2||($base['accounts']??null)!=='InnoDB'||($base['gym_equipment_instances']??null)!=='InnoDB')throw new RuntimeException('Floor map parent tables required');
 $tables=query($db,'SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_FLOOR_MAP_TABLES.')')->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==7||array_filter($tables,fn($engine)=>$engine!=='InnoDB'))throw new RuntimeException('Partial or incompatible floor map schema');
 $expected=[
  'gym_floor_map_revisions'=>['gym_id'=>'varchar(64)','revision'=>'int unsigned','snapshot_json'=>'json','created_at'=>'datetime(6)'],
  'gym_floor_map_state'=>['gym_id'=>'varchar(64)','draft_revision'=>'int unsigned','published_revision'=>'int unsigned'],
  'gym_floor_levels'=>['id'=>'char(32)','gym_id'=>'varchar(64)','name'=>'varchar(100)','sort_order'=>'int','revision'=>'int unsigned','archived_at'=>'datetime(6)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'gym_floor_rooms'=>['id'=>'char(32)','gym_id'=>'varchar(64)','floor_id'=>'char(32)','name'=>'varchar(120)','origin_x_m'=>'decimal(10,3)','origin_y_m'=>'decimal(10,3)','rotation_deg'=>'decimal(7,3)','sort_order'=>'int','revision'=>'int unsigned','archived_at'=>'datetime(6)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'gym_floor_plans'=>['id'=>'char(32)','gym_id'=>'varchar(64)','floor_id'=>'char(32)','room_id'=>'char(32)','name'=>'varchar(120)','layout_json'=>'json','revision'=>'int unsigned','updated_by'=>'varchar(48)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'gym_floor_plan_revisions'=>['id'=>'char(32)','plan_id'=>'char(32)','revision'=>'int unsigned','layout_json'=>'json','created_by'=>'varchar(48)','created_at'=>'datetime(6)','published_at'=>'datetime(6)','published_by'=>'varchar(48)'],
  'gym_equipment_placements'=>['instance_id'=>'char(32)','gym_id'=>'varchar(64)','floor_id'=>'char(32)','room_id'=>'char(32)','x_m'=>'decimal(10,3)','y_m'=>'decimal(10,3)','width_m'=>'decimal(10,3)','depth_m'=>'decimal(10,3)','rotation_deg'=>'decimal(7,3)','revision'=>'int unsigned','updated_by'=>'varchar(48)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)']
 ];
 $nullable=[
  'gym_floor_map_revisions'=>[],
  'gym_floor_map_state'=>['published_revision'],
  'gym_floor_levels'=>['archived_at'],
  'gym_floor_rooms'=>['archived_at'],
  'gym_floor_plans'=>['updated_by'],
  'gym_floor_plan_revisions'=>['created_by','published_at','published_by'],
  'gym_equipment_placements'=>['updated_by']
 ];
 $ascii=[
  'gym_floor_map_revisions'=>['gym_id'],
  'gym_floor_map_state'=>['gym_id'],
  'gym_floor_levels'=>['id','gym_id'],
  'gym_floor_rooms'=>['id','gym_id','floor_id'],
  'gym_floor_plans'=>['id','gym_id','floor_id','room_id','updated_by'],
  'gym_floor_plan_revisions'=>['id','plan_id','created_by','published_by'],
  'gym_equipment_placements'=>['instance_id','gym_id','floor_id','room_id','updated_by']
 ];
 $actual=[];
 foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_FLOOR_MAP_TABLES.')')->fetchAll() as $r){
  $t=$r['TABLE_NAME'];$c=$r['COLUMN_NAME'];
  if(!isset($expected[$t][$c]))throw new RuntimeException('Unexpected floor map column');
  $actual[$t][$c]=strtolower($r['COLUMN_TYPE']);
  $wantNullable=in_array($c,$nullable[$t],true)?'YES':'NO';
  if($r['IS_NULLABLE']!==$wantNullable)throw new RuntimeException('Floor map nullability mismatch');
  if(in_array($c,$ascii[$t],true)&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Floor map collation mismatch');
  if(!in_array($c,$ascii[$t],true)&&in_array($c,['layout_json','x_m','y_m','width_m','depth_m','rotation_deg','revision','sort_order','published_revision'],true)&&$r['COLLATION_NAME']!==null)throw new RuntimeException('Floor map binary/numeric column mismatch');
 }
 foreach($expected as $t=>$cols){$got=$actual[$t]??[];ksort($got);ksort($cols);if($got!==$cols)throw new RuntimeException('Floor map column contract mismatch');}
 $indexes=[];
 foreach(query($db,'SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_FLOOR_MAP_TABLES.') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX')->fetchAll() as $r)$indexes[$r['TABLE_NAME']][$r['INDEX_NAME']][]=$r['COLUMN_NAME'];
 $wantIndexes=[
  'gym_floor_map_revisions'=>['PRIMARY'=>['gym_id','revision']],
  'gym_floor_map_state'=>['PRIMARY'=>['gym_id']],
  'gym_floor_levels'=>['PRIMARY'=>['id'],'gym_floor_level_id_gym'=>['id','gym_id'],'gym_floor_levels_order'=>['gym_id','archived_at','sort_order']],
  'gym_floor_rooms'=>['PRIMARY'=>['id'],'gym_floor_room_id_gym_floor'=>['id','gym_id','floor_id'],'gym_floor_rooms_order'=>['gym_id','floor_id','archived_at','sort_order']],
  'gym_floor_plans'=>['PRIMARY'=>['id'],'gym_floor_plans_room'=>['room_id'],'gym_floor_plans_tenant_room'=>['gym_id','floor_id','room_id']],
  'gym_floor_plan_revisions'=>['PRIMARY'=>['id'],'gym_floor_plan_revision_number'=>['plan_id','revision'],'gym_floor_plan_revisions_created'=>['plan_id','created_at']],
  'gym_equipment_placements'=>['PRIMARY'=>['instance_id'],'gym_equipment_placements_room'=>['gym_id','floor_id','room_id']]
 ];
 foreach($wantIndexes as $t=>$set)foreach($set as $name=>$cols)if(($indexes[$t][$name]??null)!==$cols)throw new RuntimeException('Floor map index mismatch');
 $fk=[];
 foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_FLOOR_MAP_TABLES.') AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION')->fetchAll(PDO::FETCH_NUM) as $r)$fk[]=implode(':',$r);
 sort($fk);
 $wantFk=[
  'gym_floor_map_revisions:gym_id:gym_locations:id',
  'gym_floor_map_state:gym_id:gym_locations:id',
  'gym_floor_map_state:gym_id:gym_floor_map_revisions:gym_id',
  'gym_floor_map_state:published_revision:gym_floor_map_revisions:revision',
  'gym_floor_levels:gym_id:gym_locations:id',
  'gym_floor_rooms:gym_id:gym_locations:id',
  'gym_floor_rooms:floor_id:gym_floor_levels:id',
  'gym_floor_rooms:gym_id:gym_floor_levels:gym_id',
  'gym_floor_plans:room_id:gym_floor_rooms:id',
  'gym_floor_plans:gym_id:gym_floor_rooms:gym_id',
  'gym_floor_plans:floor_id:gym_floor_rooms:floor_id',
  'gym_floor_plans:gym_id:gym_locations:id',
  'gym_floor_plans:updated_by:accounts:login',
  'gym_floor_plan_revisions:plan_id:gym_floor_plans:id',
  'gym_floor_plan_revisions:created_by:accounts:login',
  'gym_floor_plan_revisions:published_by:accounts:login',
  'gym_equipment_placements:instance_id:gym_equipment_instances:id',
  'gym_equipment_placements:room_id:gym_floor_rooms:id',
  'gym_equipment_placements:gym_id:gym_floor_rooms:gym_id',
  'gym_equipment_placements:floor_id:gym_floor_rooms:floor_id',
  'gym_equipment_placements:gym_id:gym_locations:id',
  'gym_equipment_placements:updated_by:accounts:login'
 ];
 sort($wantFk);
 if($fk!==$wantFk)throw new RuntimeException('Floor map foreign key mismatch');
 return 'ready';
}

function gymFloorMapInstall(PDO $db): void {
 $state=gymFloorMapState($db);
 if($state==='ready')return;
 if($state!=='pending')throw new RuntimeException('Floor map schema is partial; manual inspection required');
 $sqlFile=__DIR__.'/gym-floor-map.sql';
 if(!is_file($sqlFile)||is_link($sqlFile))throw new RuntimeException('Floor map migration SQL unavailable');
 $statements=array_filter(array_map('trim',explode(';',file_get_contents($sqlFile))));
 foreach($statements as $statement)$db->exec($statement);
 if(gymFloorMapState($db)!=='ready')throw new RuntimeException('Floor map schema verification failed');
}
