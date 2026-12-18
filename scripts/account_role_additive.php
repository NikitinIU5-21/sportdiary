<?php
declare(strict_types=1);
/** One narrow additive release. No account or club-staff cleanup is provided. */
require_once __DIR__.'/club_admin_role_preview.php';
function accountRoleReleaseCheck(array $result):void {
 cleanupRequire($result['super_admin_accounts']===1,'Expected a single super administrator');
 foreach(['club_admin_accounts','convert_to_athlete','delete_dedicated_admins','club_staff_assignments','active_staff_assignments','revoked_staff_assignments','athlete_accounts_with_staff_history'] as $key)
  cleanupRequire($result[$key]===0,'Role cleanup is required; release refused');
}
function accountRoleAdditive(PDO $db,bool $apply):array {
 $before=rolePreviewReadOnly($db);
 accountRoleReleaseCheck($before);
 if(!$apply||$before['schema_state']==='READY')return $before;
 // MySQL DDL commits implicitly. Backup and outer release journal are created first.
 $db->exec("ALTER TABLE accounts ADD COLUMN account_type ENUM('athlete','club_admin','super_admin') NOT NULL DEFAULT 'athlete' AFTER admin");
 $db->beginTransaction();
 try {
  $changed=$db->exec("UPDATE accounts SET account_type='super_admin' WHERE admin=1 AND account_type='athlete'");
  cleanupRequire($changed===1,'Super administrator mapping changed during migration');
  $db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
 $after=rolePreviewReadOnly($db);
 accountRoleReleaseCheck($after);
 cleanupRequire($after['schema_state']==='READY'&&$after['athlete_accounts']>=$before['athlete_accounts'],'Role migration postcondition failed');
 return $after;
}
if(PHP_SAPI==='cli' && realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 try{
  cleanupRequire($argc===3&&in_array($argv[1],['--preview','--apply'],true)&&is_file($argv[2])&&!is_link($argv[2]),'Explicit mode and config required');
  $c=require $argv[2];
  $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',
      $c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
  echo json_encode(accountRoleAdditive($db,$argv[1]==='--apply'),JSON_THROW_ON_ERROR),PHP_EOL;
 }catch(Throwable $e){fwrite(STDERR,"ACCOUNT_ROLE_ADDITIVE_FAILED\n");exit(1);}
}
