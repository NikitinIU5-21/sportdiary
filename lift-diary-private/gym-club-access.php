<?php
declare(strict_types=1);
require_once __DIR__.'/gym.php';

const GYM_CLUB_ACCESS_TABLES="'gym_club_staff','gym_access_codes','gym_memberships','gym_access_challenges'";

function gymClubAccessState(PDO $db): string {
 if(!gymSchemaReady($db))throw new RuntimeException('Gym catalog required');
 $base=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('accounts','gym_locations')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(count($base)!==2||($base['accounts']??null)!=='InnoDB'||($base['gym_locations']??null)!=='InnoDB')throw new RuntimeException('Account and gym tables required');
 $tables=query($db,'SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.')')->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==4||array_filter($tables,fn($engine)=>$engine!=='InnoDB'))throw new RuntimeException('Partial or incompatible club access schema');
 $expected=[
  'gym_club_staff'=>['id'=>'char(32)','gym_id'=>'varchar(64)','account_login'=>'varchar(48)','role'=>"enum('club_admin')",'granted_by'=>'varchar(48)','granted_at'=>'datetime(6)','revoked_by'=>'varchar(48)','revoked_at'=>'datetime(6)','active_slot'=>'tinyint'],
  'gym_access_codes'=>['id'=>'char(32)','gym_id'=>'varchar(64)','code_hash'=>'binary(32)','code_hint'=>'char(4)','issued_by'=>'varchar(48)','issued_at'=>'datetime(6)','expires_at'=>'datetime(6)','redeemed_by'=>'varchar(48)','redeemed_at'=>'datetime(6)','revoked_by'=>'varchar(48)','revoked_at'=>'datetime(6)'],
  'gym_memberships'=>['id'=>'char(32)','gym_id'=>'varchar(64)','account_login'=>'varchar(48)','status'=>"enum('active','suspended')",'activated_at'=>'datetime(6)','source_code_id'=>'char(32)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'gym_access_challenges'=>['challenge_hash'=>'binary(32)','access_code_id'=>'char(32)','expires_at'=>'datetime(6)','created_at'=>'datetime(6)','consumed_by'=>'varchar(48)','consumed_at'=>'datetime(6)']
 ];
 $nullable=[
  'gym_club_staff'=>['revoked_by','revoked_at','active_slot'],
  'gym_access_codes'=>['redeemed_by','redeemed_at','revoked_by','revoked_at'],
  'gym_memberships'=>[],
  'gym_access_challenges'=>['consumed_by','consumed_at']
 ];
 $ascii=[
  'gym_club_staff'=>['id','gym_id','account_login','role','granted_by','revoked_by'],
  'gym_access_codes'=>['id','gym_id','code_hint','issued_by','redeemed_by','revoked_by'],
  'gym_memberships'=>['id','gym_id','account_login','status','source_code_id'],
  'gym_access_challenges'=>['access_code_id','consumed_by']
 ];
 $actual=[];$generated=[];
 foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.')')->fetchAll() as $r){
  $table=$r['TABLE_NAME'];$column=$r['COLUMN_NAME'];
  if(!isset($expected[$table][$column]))throw new RuntimeException('Unexpected club access column');
  $actual[$table][$column]=strtolower($r['COLUMN_TYPE']);
  $wantNullable=in_array($column,$nullable[$table],true)?'YES':'NO';
  if($r['IS_NULLABLE']!==$wantNullable)throw new RuntimeException('Club access nullability mismatch');
  if(in_array($column,$ascii[$table],true)&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Club access collation mismatch');
  if(in_array($column,['code_hash','challenge_hash'],true)&&$r['COLLATION_NAME']!==null)throw new RuntimeException('Club access binary hash mismatch');
  if(str_contains($r['EXTRA'],'GENERATED')){
   if($table!=='gym_club_staff'||$column!=='active_slot'||!str_contains($r['EXTRA'],'STORED GENERATED'))throw new RuntimeException('Unexpected generated club access column');
   $expression=strtolower(preg_replace('/[`()\s]/','',$r['GENERATION_EXPRESSION']));
   if($expression!=='ifrevoked_atisnull,1,null')throw new RuntimeException('Club staff active slot mismatch');
   $generated[$table][$column]=true;
  }
 }
 foreach($expected as $table=>$columns){
  $got=$actual[$table]??[];ksort($got);ksort($columns);
  if($got!==$columns)throw new RuntimeException('Club access column contract mismatch');
 }
 if(empty($generated['gym_club_staff']['active_slot']))throw new RuntimeException('Club staff active slot missing');
 $indexes=[];
 foreach(query($db,'SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX')->fetchAll() as $r){
  if((int)$r['NON_UNIQUE']===0)$indexes[$r['TABLE_NAME']][$r['INDEX_NAME']][]=$r['COLUMN_NAME'];
 }
 $requiredIndexes=[
  'gym_club_staff'=>['PRIMARY'=>['id'],'gym_club_staff_active'=>['gym_id','account_login','active_slot']],
  'gym_access_codes'=>['PRIMARY'=>['id'],'gym_access_code_hash'=>['code_hash'],'gym_access_code_id_gym'=>['id','gym_id']],
  'gym_memberships'=>['PRIMARY'=>['id'],'gym_membership_gym_account'=>['gym_id','account_login']],
  'gym_access_challenges'=>['PRIMARY'=>['challenge_hash']]
 ];
 foreach($requiredIndexes as $table=>$wanted)foreach($wanted as $name=>$columns)if(($indexes[$table][$name]??null)!==$columns)throw new RuntimeException('Club access unique index mismatch');
 $fkRows=query($db,'SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.') AND REFERENCED_TABLE_NAME IS NOT NULL')->fetchAll(PDO::FETCH_NUM);
 $links=array_map(fn($row)=>implode(':',$row),$fkRows);sort($links);
 $wantedLinks=[
  'gym_club_staff:gym_id:gym_locations:id',
  'gym_club_staff:account_login:accounts:login',
  'gym_club_staff:granted_by:accounts:login',
  'gym_club_staff:revoked_by:accounts:login',
  'gym_access_codes:gym_id:gym_locations:id',
  'gym_access_codes:issued_by:accounts:login',
  'gym_access_codes:redeemed_by:accounts:login',
  'gym_access_codes:revoked_by:accounts:login',
  'gym_memberships:gym_id:gym_locations:id',
  'gym_memberships:account_login:accounts:login',
  'gym_memberships:source_code_id:gym_access_codes:id',
  'gym_memberships:gym_id:gym_access_codes:gym_id',
  'gym_access_challenges:access_code_id:gym_access_codes:id',
  'gym_access_challenges:consumed_by:accounts:login'
 ];
 sort($wantedLinks);
 if($links!==$wantedLinks)throw new RuntimeException('Club access foreign key mismatch');
 return 'ready';
}

function gymClubAccessInstall(PDO $db): void {
 if(gymClubAccessState($db)==='pending'){
  $sql=file_get_contents(__DIR__.'/gym-club-access.sql');
  if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Club access migration missing');
  foreach(explode(';',$sql) as $statement)if(trim($statement)!=='')$db->exec($statement);
 }
 if(gymClubAccessState($db)!=='ready')throw new RuntimeException('Club access schema not ready');
}
