<?php
declare(strict_types=1);
/** Aggregate production preflight only. No apply mode, data export or DDL. */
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

function rolePreview(PDO $db):array {
 cleanupRequire(cleanupHasTable($db,'accounts'),'Accounts table is unavailable');
 foreach(['login','admin','active','temporary','generation'] as $column)
  cleanupRequire(cleanupHasColumn($db,'accounts',$column),'Required accounts column missing');
 cleanupRequire(cleanupHasTable($db,'gym_club_staff'),'Club staff table missing');
 $hasType=cleanupHasColumn($db,'accounts','account_type');
 $invalid=(int)$db->query("SELECT COUNT(*) FROM accounts WHERE admin IS NULL OR admin NOT IN (0,1)")->fetchColumn();
 cleanupRequire($invalid===0,'Unexpected legacy admin flag');
 if($hasType){
  $col=$db->query("SELECT COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts' AND COLUMN_NAME='account_type'")->fetch(PDO::FETCH_ASSOC);
  cleanupRequire($col && strtolower($col['COLUMN_TYPE'])==="enum('athlete','club_admin','super_admin')" && $col['IS_NULLABLE']==='NO' && trim($col['COLUMN_DEFAULT'],"'")==='athlete','Unexpected account_type contract');
  $invalid=(int)$db->query("SELECT COUNT(*) FROM accounts WHERE account_type NOT IN ('athlete','club_admin','super_admin') OR (admin=1 AND account_type<>'super_admin') OR (admin=0 AND account_type='super_admin')")->fetchColumn();
  cleanupRequire($invalid===0,'Account type flags inconsistent');
  $result=cleanupPreview($db);
  unset($result['keep_logins'],$result['delete_logins']);
 }else{
  // The account-type migration maps every legacy non-platform account to athlete.
  // Never propose deleting a legacy account solely because of club assignments.
  $result=['club_admin_accounts'=>0,'convert_to_athlete'=>0,'delete_dedicated_admins'=>0,
   'club_staff_assignments'=>(int)$db->query('SELECT COUNT(*) FROM gym_club_staff')->fetchColumn()];
 }
 $athlete=$hasType?"a.account_type='athlete'":"a.admin=0";
 $super=$hasType?"a.account_type='super_admin'":"a.admin=1";
 $result['schema_state']=$hasType?'READY':'PENDING';
 $result['athlete_accounts']=(int)$db->query("SELECT COUNT(*) FROM accounts a WHERE $athlete")->fetchColumn();
 $result['super_admin_accounts']=(int)$db->query("SELECT COUNT(*) FROM accounts a WHERE $super")->fetchColumn();
 $result['active_staff_assignments']=(int)$db->query('SELECT COUNT(*) FROM gym_club_staff WHERE revoked_at IS NULL')->fetchColumn();
 $result['revoked_staff_assignments']=$result['club_staff_assignments']-$result['active_staff_assignments'];
 $result['athlete_accounts_with_staff_history']=(int)$db->query("SELECT COUNT(DISTINCT a.login) FROM accounts a JOIN gym_club_staff s ON s.account_login=a.login WHERE $athlete")->fetchColumn();
 return $result;
}
function rolePreviewReadOnly(PDO $db):array {
 cleanupRequire(!$db->inTransaction(),'Existing transaction not allowed');
 $db->exec('SET TRANSACTION READ ONLY');
 $db->beginTransaction();
 try{$result=rolePreview($db);$db->rollBack();return $result;}
 catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
if(PHP_SAPI==='cli' && realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 try {
  cleanupRequire($argc===2 && is_file($argv[1]) && !is_link($argv[1]),'Absolute config file required');
  $c=require $argv[1];
  $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',
   $c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
  echo json_encode(rolePreviewReadOnly($db),JSON_THROW_ON_ERROR),PHP_EOL;
 }catch(Throwable $e){fwrite(STDERR,"ACCOUNT_ROLE_PREVIEW_FAILED\n");exit(1);}
}
