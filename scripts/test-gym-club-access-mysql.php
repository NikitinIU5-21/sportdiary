<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';
require __DIR__.'/../lift-diary-private/gym-club-access.php';
function clubAccessCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function clubAccessMustRejectSchema(callable $work,string $message):void{
 try{$work();}catch(RuntimeException $e){if($e->getMessage()==='Club access column contract mismatch')return;throw $e;}
 throw new RuntimeException($message);
}
function clubAccessMustFail(callable $work,string $message):void{
 try{$work();}catch(PDOException $e){return;}
 throw new RuntimeException($message);
}
function clubAccessCli(string $mode):string{
 $config=tempnam(sys_get_temp_dir(),'club-access-config-');
 if($config===false)throw new RuntimeException('Unable to create fixture config');
 $settings=['db_host'=>'127.0.0.1','db_port'=>3306,'db_name'=>'lift_fixture','db_user'=>'lift_fixture','db_password'=>'fixture-only-password'];
 file_put_contents($config,'<?php return '.var_export($settings,true).';');
 chmod($config,0600);
 try{
  $pipes=[];$proc=proc_open([PHP_BINARY,__DIR__.'/../lift-diary-private/migrate-gym-club-access.php',$mode,$config],
   [0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
  if(!is_resource($proc))throw new RuntimeException('Unable to start club access migration CLI');
  fclose($pipes[0]);$stdout=stream_get_contents($pipes[1]);fclose($pipes[1]);
  stream_get_contents($pipes[2]);fclose($pipes[2]);$status=proc_close($proc);
  if($status!==0)throw new RuntimeException('Club access migration CLI failed in fixture');
  return $stdout;
 }finally{if(is_file($config))unlink($config);}
}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
$initialState=gymClubAccessState($db);
clubAccessCheck(in_array($initialState,['pending','ready','upgrade_pending'],true),'Unexpected initial club access schema state');
$preview=clubAccessCli('--preview');
clubAccessCheck(str_contains($preview,'GYM_CLUB_ACCESS_SCHEMA_STATE='.strtoupper($initialState))&&str_contains($preview,'GYM_CLUB_ACCESS_PREVIEW_OK'),'Read-only club access preview did not report the expected state');
if($initialState==='pending'){
 $before=(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('gym_club_staff','gym_access_codes','gym_memberships','gym_access_challenges')")->fetchColumn();
 clubAccessCheck($before===0,'Pending schema unexpectedly has club access tables');
 clubAccessCheck(str_contains(clubAccessCli('--apply'),'GYM_CLUB_ACCESS_SCHEMA_READY'),'Club access CLI apply did not report success');
}
if($initialState==='upgrade_pending')clubAccessCheck(str_contains(clubAccessCli('--apply'),'GYM_CLUB_ACCESS_SCHEMA_READY'),'Legacy apply failed');
clubAccessCheck(gymClubAccessState($db)==='ready','Club access schema not ready');
$readyPreview=clubAccessCli('--preview');
clubAccessCheck(str_contains($readyPreview,'GYM_CLUB_ACCESS_SCHEMA_STATE=READY')&&str_contains($readyPreview,'GYM_CLUB_ACCESS_PREVIEW_OK'),'Read-only preview did not verify ready schema');
gymClubAccessInstall($db);
$gym='club-access-fixture';$otherGym='club-access-other-fixture';
query($db,"INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)",$gym,'Club access fixture','');
query($db,"INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)",$otherGym,'Other club fixture','');
$platform='club-platform-fixture';$manager='club-admin-fixture';$member='club-member-fixture';$otherMember='club-member-other-fixture';
foreach([[$platform,1],[$manager,0],[$member,0],[$otherMember,0]] as [$login,$isAdmin]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,active,temporary,generation) VALUES(?,?,?,?,?,1,0,0) ON DUPLICATE KEY UPDATE login=login',
  $login,$login,$login,password_hash('fixture-password',PASSWORD_DEFAULT),$isAdmin);
}
foreach(['gym_access_challenges','gym_memberships','gym_access_codes','gym_club_staff'] as $table){
 if($table==='gym_access_challenges')query($db,'DELETE c FROM gym_access_challenges c JOIN gym_access_codes a ON a.id=c.access_code_id WHERE a.gym_id=?',$gym);
 elseif($table==='gym_memberships'||$table==='gym_club_staff')query($db,"DELETE FROM $table WHERE gym_id=?",$gym);
 elseif($table==='gym_access_codes')query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
}
$now=(new DateTimeImmutable('now',new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
$staffId=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at) VALUES(?,?,?,?,?,?)',$staffId,$gym,$manager,'club_admin',$platform,$now);
clubAccessMustFail(fn()=>query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at) VALUES(?,?,?,?,?,?)',bin2hex(random_bytes(16)),$gym,$manager,'club_admin',$platform,$now),'Two active club roles were accepted');
query($db,'UPDATE gym_club_staff SET revoked_by=?,revoked_at=? WHERE id=?',$platform,$now,$staffId);
query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at) VALUES(?,?,?,?,?,?)',bin2hex(random_bytes(16)),$gym,$manager,'club_admin',$platform,$now);
clubAccessCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff WHERE gym_id=? AND account_login=? AND revoked_at IS NULL',$gym,$manager)->fetchColumn()===1,'Regrant did not create one active role');
$codeId=bin2hex(random_bytes(16));$codeHash=hash('sha256',random_bytes(32),true);$hint='7K2P';
$expires=(new DateTimeImmutable('now',new DateTimeZone('UTC')))->modify('+30 days')->format('Y-m-d H:i:s.u');
query($db,'INSERT INTO gym_access_codes(id,gym_id,code_hash,code_hint,issued_by,issued_at,expires_at) VALUES(?,?,?,?,?,?,?)',$codeId,$gym,$codeHash,$hint,$platform,$now,$expires);
clubAccessMustFail(fn()=>query($db,'INSERT INTO gym_access_codes(id,gym_id,code_hash,code_hint,issued_by,issued_at,expires_at) VALUES(?,?,?,?,?,?,?)',bin2hex(random_bytes(16)),$gym,$codeHash,$hint,$platform,$now,$expires),'Duplicate access code hash was accepted');
$membershipId=bin2hex(random_bytes(16));
query($db,'INSERT INTO gym_memberships(id,gym_id,account_login,status,activated_at,source_code_id,created_at,updated_at) VALUES(?,?,?,"active",?,?,?,?)',$membershipId,$gym,$member,$now,$codeId,$now,$now);
clubAccessMustFail(fn()=>query($db,'INSERT INTO gym_memberships(id,gym_id,account_login,status,activated_at,source_code_id,created_at,updated_at) VALUES(?,?,?,"active",?,?,?,?)',bin2hex(random_bytes(16)),$gym,$member,$now,$codeId,$now,$now),'Duplicate club membership was accepted');
clubAccessMustFail(fn()=>query($db,'INSERT INTO gym_memberships(id,gym_id,account_login,status,activated_at,source_code_id,created_at,updated_at) VALUES(?,?,?,"active",?,?,?,?)',bin2hex(random_bytes(16)),$otherGym,$otherMember,$now,$codeId,$now,$now),'Membership accepted a code from another club');
$challengeHash=hash('sha256',random_bytes(32),true);
query($db,'INSERT INTO gym_access_challenges(challenge_hash,access_code_id,expires_at,created_at) VALUES(?,?,?,?)',$challengeHash,$codeId,$expires,$now);
clubAccessCheck((int)query($db,'SELECT COUNT(*) FROM gym_access_challenges WHERE challenge_hash=?',$challengeHash)->fetchColumn()===1,'Challenge hash was not stored');
$before=(int)query($db,'SELECT COUNT(*) FROM gym_memberships WHERE gym_id=?',$gym)->fetchColumn();
// Synthetic fixture only: emulate the exact legacy schema with existing rows.
$db->exec('ALTER TABLE gym_access_codes DROP COLUMN code_ciphertext');
clubAccessCheck(gymClubAccessState($db)==='upgrade_pending','Legacy schema not detected');
clubAccessCheck(str_contains(clubAccessCli('--preview'),'GYM_CLUB_ACCESS_SCHEMA_STATE=UPGRADE_PENDING'),'Legacy preview failed');
clubAccessCheck(gymClubAccessState($db)==='upgrade_pending','Preview mutated legacy schema');
clubAccessCheck(str_contains(clubAccessCli('--apply'),'GYM_CLUB_ACCESS_SCHEMA_READY'),'Legacy upgrade failed');
$legacy=query($db,'SELECT code_hash,code_ciphertext FROM gym_access_codes WHERE id=?',$codeId)->fetch();
clubAccessCheck($legacy['code_hash']===$codeHash&&$legacy['code_ciphertext']===null,'Legacy code changed during upgrade');
gymClubAccessInstall($db);
clubAccessCheck((int)query($db,'SELECT COUNT(*) FROM gym_memberships WHERE gym_id=?',$gym)->fetchColumn()===$before,'Idempotent install changed existing membership data');
clubAccessCheck(gymClubAccessState($db)==='ready','Final schema verification failed');
$db->exec('ALTER TABLE gym_access_codes MODIFY COLUMN code_ciphertext VARBINARY(64) NULL');
try{
 clubAccessMustRejectSchema(fn()=>gymClubAccessState($db),'Invalid AEAD column accepted');
}finally{
 // Restore the shared synthetic fixture for the API regression that runs next.
 $db->exec('ALTER TABLE gym_access_codes MODIFY COLUMN code_ciphertext VARBINARY(128) NULL');
}
clubAccessCheck(gymClubAccessState($db)==='ready','Synthetic schema was not restored after malformed-column regression');
echo "GYM_CLUB_ACCESS_SCHEMA_IDEMPOTENCE_FKS_ACTIVE_ROLE_MEMBERSHIP_HASH_CHALLENGE_OK\n";
