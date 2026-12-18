<?php
declare(strict_types=1);

/**
 * One-time cleanup of legacy club-admin identities.
 * Default mode is read-only. --apply is an explicit, transactional operation.
 * Usage: php club_admin_cleanup.php [--preview|--apply] /absolute/path/config.php
 */
function cleanupRequire(bool $ok,string $message):void { if(!$ok)throw new RuntimeException($message); }
function cleanupHasTable(PDO $db,string $name):bool {
 $s=$db->prepare("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE'");
 $s->execute([$name]);$engine=$s->fetchColumn();
 if($engine===false)return false;
 cleanupRequire($engine==='InnoDB','Non-InnoDB table blocks safe cleanup: '.$name);
 return true;
}
function cleanupHasColumn(PDO $db,string $table,string $column):bool {
 $s=$db->prepare("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?");
 $s->execute([$table,$column]);return (bool)$s->fetchColumn();
}
function cleanupHasForeignReferences(PDO $db,string $login):bool {
 $rows=$db->query("SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
  WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='accounts' AND REFERENCED_COLUMN_NAME='login'")->fetchAll(PDO::FETCH_NUM);
 $removable=['gym_club_staff'=>['account_login','granted_by','revoked_by'],'sessions'=>['login'],
  'gym_access_codes'=>['issued_by','redeemed_by','revoked_by'],'gym_access_challenges'=>['consumed_by']];
 foreach($rows as [$table,$column]){
  if(in_array($column,$removable[$table]??[],true))continue;
  if(cleanupHasRows($db,$table,$column,$login))return true;
 }
 return false;
}
function cleanupHasRows(PDO $db,string $table,string $column,string $login):bool {
 if(!cleanupHasTable($db,$table)||!cleanupHasColumn($db,$table,$column))return false;
 $s=$db->prepare("SELECT 1 FROM `$table` WHERE `$column`=? LIMIT 1");$s->execute([$login]);return (bool)$s->fetchColumn();
}
function cleanupPreview(PDO $db):array {
 cleanupRequire(cleanupHasTable($db,'accounts'),'Accounts table is unavailable');
 $inconsistent=(int)$db->query("SELECT COUNT(*) FROM accounts WHERE account_type='club_admin' AND admin<>0")->fetchColumn();
 cleanupRequire($inconsistent===0,'Inconsistent club_admin/admin flag found; manual review required');
 $rows=$db->query("SELECT login,account_type,admin FROM accounts WHERE account_type='club_admin' ORDER BY login")->fetchAll(PDO::FETCH_ASSOC);
 $preserveRefs=[
  ['records','owner'],['exercises','owner'],['achievement_plan_history','owner'],['anatomy_extra_access','owner'],
  ['body_drafts','owner'],['body_photo_access','owner'],['body_photos','owner'],
  ['body_profiles','owner'],['body_measurements','owner'],['exercise_media_links','owner'],
  ['rest_settings','owner'],['push_settings','owner'],['push_subscriptions','owner'],
  ['push_events','owner'],['gym_qr_activation_pending','owner'],['account_deletion_requests','owner'],['coach_roles','coach'],['coach_links','coach'],
  ['coach_links','athlete'],['coach_audit','actor'],['coach_audit','athlete'],
  ['body_photo_audit','actor'],['body_photo_audit','owner'],
  ['gym_memberships','account_login']
 ];
 $keep=[];$remove=[];
 foreach($rows as $row){
  $hasData=false;
  foreach($preserveRefs as [$table,$column])if(cleanupHasRows($db,$table,$column,$row['login'])){$hasData=true;break;}
  if($hasData||cleanupHasForeignReferences($db,$row['login']))$keep[]=$row['login'];else $remove[]=$row['login'];
 }
 return ['club_admin_accounts'=>count($rows),'convert_to_athlete'=>count($keep),'delete_dedicated_admins'=>count($remove),
  'club_staff_assignments'=>cleanupHasTable($db,'gym_club_staff')?(int)$db->query('SELECT COUNT(*) FROM gym_club_staff')->fetchColumn():0,
  'keep_logins'=>$keep,'delete_logins'=>$remove];
}
function cleanupApply(PDO $db):array {
 cleanupRequire(!$db->inTransaction()&&(int)$db->query('SELECT @@autocommit')->fetchColumn()===1,'Autocommit connection required');
 $db->beginTransaction();
 try {
  $db->query("SELECT login FROM accounts WHERE account_type='club_admin' FOR UPDATE")->fetchAll(PDO::FETCH_COLUMN);
  $preview=cleanupPreview($db);
  // Remove current and historical club-admin assignments. Athlete memberships are separate and retained.
  if(cleanupHasTable($db,'gym_club_staff'))$db->exec('DELETE FROM gym_club_staff');
  // Erase administrative attribution from issued/redeemed/revoked access-code records.
  if(cleanupHasTable($db,'gym_access_codes'))foreach(['issued_by','redeemed_by','revoked_by'] as $column)
   if(cleanupHasColumn($db,'gym_access_codes',$column))
    $db->exec("UPDATE gym_access_codes c JOIN accounts a ON a.login=c.`$column` SET c.`$column`=NULL WHERE a.account_type='club_admin'");
  if(cleanupHasTable($db,'gym_access_challenges')&&cleanupHasColumn($db,'gym_access_challenges','consumed_by'))
   $db->exec("UPDATE gym_access_challenges c JOIN accounts a ON a.login=c.consumed_by SET c.consumed_by=NULL WHERE a.account_type='club_admin'");
  // Revoke stale sessions before role conversion/deletion.
  foreach(array_merge($preview['keep_logins'],$preview['delete_logins']) as $login){
   if(cleanupHasTable($db,'sessions')){$s=$db->prepare('DELETE FROM sessions WHERE login=?');$s->execute([$login]);}
  }
  foreach($preview['keep_logins'] as $login){
   $s=$db->prepare("UPDATE accounts SET account_type='athlete',admin=0,generation=generation+1 WHERE login=? AND account_type='club_admin'");
   $s->execute([$login]);cleanupRequire($s->rowCount()===1,'Could not safely convert legacy club admin');
  }
  foreach($preview['delete_logins'] as $login){
   // The preview has already classified any retained FK reference as athlete data.
   cleanupRequire(!cleanupHasForeignReferences($db,$login),'Unexpected retained account reference; transaction rolled back');
   $s=$db->prepare("DELETE FROM accounts WHERE login=? AND account_type='club_admin'");$s->execute([$login]);
   cleanupRequire($s->rowCount()===1,'Could not delete dedicated club-admin account; transaction rolled back');
  }
  $db->commit();
  return $preview;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}

if(PHP_SAPI==='cli' && realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
$mode=$argv[1]??'--preview';$configPath=$argv[2]??null;
if(!in_array($mode,['--preview','--apply'],true)||!is_string($configPath)||!is_file($configPath)||is_link($configPath)){
 fwrite(STDERR,"Usage: php club_admin_cleanup.php [--preview|--apply] /absolute/path/config.php\n");exit(2);
}
$config=require $configPath;
cleanupRequire(is_array($config),'Invalid database config');
$db=new PDO('mysql:host='.$config['db_host'].';port='.($config['db_port']??3306).';dbname='.$config['db_name'].';charset=utf8mb4',
 $config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
if($mode==='--apply')$result=cleanupApply($db);
else{
 $db->exec('SET TRANSACTION READ ONLY');$db->beginTransaction();
 try{$result=cleanupPreview($db);$db->rollBack();}
 catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
unset($result['keep_logins'],$result['delete_logins']);
echo json_encode(['mode'=>$mode,'result'=>$result],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT),PHP_EOL;
echo $mode==='--apply'?"CLUB_ADMIN_CLEANUP_APPLIED\n":"CLUB_ADMIN_CLEANUP_PREVIEW_ONLY\n";

}
