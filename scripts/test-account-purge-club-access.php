<?php
declare(strict_types=1);
require __DIR__.'/account-purge-preview.php';
require __DIR__.'/../lift-diary-private/gym-club-access.php';
require_once __DIR__.'/../lift-diary-private/club-admin-audit.php';
require_once __DIR__.'/../lift-diary-private/equipment-compatibility.php';
require_once __DIR__.'/../lift-diary-private/equipment-requirements.php';
function clubPurgeCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymInstall($db);
equipmentCompatibilityInstall($db);
equipmentRequirementsInstall($db);
if(gymClubAccessState($db)==='pending')gymClubAccessInstall($db);
clubAdminAuditInstall($db);
if(!accountPurgeHasTable($db,'gym_promotions'))$db->exec(file_get_contents(__DIR__.'/../lift-diary-private/gym-promo.sql'));
if(!accountDeletionTable($db))$db->exec(file_get_contents(__DIR__.'/account-deletion-requests.sql'));
$owner='club-purge-fixture';$other='club-purge-other';$gym='club-access-purge-fixture';
foreach([[$owner,0],[$other,0]] as [$login,$active]){
 query($db,'INSERT INTO accounts(login,display_login,login_key,hash,admin,active,temporary,generation) VALUES(?,?,?,?,0,?,0,1) ON DUPLICATE KEY UPDATE login=login',
  $login,$login,$login,password_hash('fixture-password',PASSWORD_DEFAULT),$active);
}
query($db,'INSERT INTO gym_locations(id,name,location) VALUES(?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)',$gym,'Club purge fixture','');
query($db,'DELETE c FROM gym_access_challenges c JOIN gym_access_codes a ON a.id=c.access_code_id WHERE a.gym_id=?',$gym);
query($db,'DELETE FROM gym_memberships WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_club_staff WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
query($db,'DELETE FROM account_deletion_requests WHERE owner=?',$owner);
$now=(new DateTimeImmutable('now',new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
$profile='purge-fixture-profile';$equipment='purge-fixture-equipment';$pattern='purge-fixture-pattern';$exercise='purge-fixture-exercise';
query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos,archived,revision) VALUES(?,?,JSON_OBJECT(),JSON_ARRAY(),0,1) ON DUPLICATE KEY UPDATE id=id',$equipment,$gym);
query($db,'INSERT INTO movement_patterns(id,name,category,definition,status,revision,created_at,updated_at) VALUES(?,?,?, ?,\'active\',1,?,?) ON DUPLICATE KEY UPDATE id=id',$pattern,'Purge fixture pattern','pull','Fixture',$now,$now);
query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description,archived,revision) VALUES(\'\',?,?,?, ?,?,0,1) ON DUPLICATE KEY UPDATE id=id',$exercise,'Purge fixture exercise','purge-fixture-canonical','Спина','Fixture');
query($db,'INSERT INTO equipment_profiles(id,manufacturer,model,profile_kind,status,current_revision,created_at,updated_at) VALUES(?,?,?,\'capability_class\',\'draft\',1,?,?) ON DUPLICATE KEY UPDATE id=id',$profile,'Fixture','Fixture',$now,$now);
query($db,'INSERT INTO equipment_profile_revisions(profile_id,revision,display_name,equipment_class,resistance_type,profile_data,status,created_by,created_at) VALUES(?,1,?,?,?,JSON_OBJECT(),\'approved\',?,?)',$profile,'Fixture profile','machine','weight_stack',$owner,$now);
query($db,'INSERT INTO equipment_profile_modes(profile_id,profile_revision,mode_id,name,mode_data,status) VALUES(?,1,?,?,JSON_OBJECT(),\'approved\')',$profile,'fixture-mode','Fixture mode');
query($db,'INSERT INTO gym_equipment_profile_links(equipment_id,profile_id,profile_revision,status,match_source,revision,reviewed_by,reviewed_at) VALUES(?,?,1,\'confirmed\',\'manual\',1,?,?)',$equipment,$profile,$owner,$now);
query($db,'INSERT INTO gym_equipment_mode_config(equipment_id,profile_id,profile_revision,mode_id,enabled,reason,revision) VALUES(?,?,1,?,1,\'fixture\',1)',$equipment,$profile,'fixture-mode');
query($db,'INSERT INTO exercise_movement_patterns(owner,exercise_id,pattern_id,role,source,revision) VALUES(\'\',?,?,\'primary\',\'curated\',1)',$exercise,$pattern);
query($db,'INSERT INTO exercise_equipment_compatibility(owner,exercise_id,profile_id,profile_revision,mode_id,status,match_class,reason_codes,evidence,provenance,reviewed_by,reviewed_at,revision,created_at,updated_at) VALUES(\'\',?,?,1,?,\'confirmed\',\'strong\',JSON_ARRAY(),JSON_OBJECT(),\'curator_reviewed\',?,?,1,?,?)',$exercise,$profile,'fixture-mode',$owner,$now,$now,$now);
$proposalId=bin2hex(random_bytes(16));
query($db,'INSERT INTO equipment_catalog_proposals(id,gym_id,equipment_id,proposer_login,proposal_type,payload,status,reviewed_by,reviewed_at,review_reason,created_at,updated_at) VALUES(?,?,?, ?,\'new_profile\',JSON_OBJECT(),\'approved\',?,?,\'fixture\',?,?)',$proposalId,$gym,$equipment,$owner,$owner,$now,$now,$now);
query($db,'INSERT INTO equipment_catalog_audit(actor_login,action,entity_type,entity_id,reason,metadata,created_at) VALUES(?,?,?,?,?,JSON_OBJECT(),?)',$owner,'profile.approve','equipment_profile',$profile,'Fixture',$now);
query($db,"INSERT INTO exercise_equipment_requirement_sets(owner,exercise_id,set_id,label,status,intrinsic_bodyweight,revision,reviewed_by,reviewed_at,created_at,updated_at) VALUES('',?,'purge-requirement','Fixture requirement','approved',0,1,?,?,?,?)", $exercise,$owner,$now,$now,$now);
query($db,"INSERT INTO exercise_equipment_requirements(owner,exercise_id,set_id,group_no,alternative_no,equipment_role,equipment_class,quantity,configuration_json) VALUES('',?,'purge-requirement',1,1,'machine','machine',1,JSON_OBJECT())",$exercise);

query($db,"INSERT INTO gym_promotions(gym_id,title,body,cta,updated_at) VALUES(?,?,?, ?,?) ON DUPLICATE KEY UPDATE title=VALUES(title)",$gym,'Fixture promotion','Fixture body','Fixture CTA',$now);
query($db,"INSERT INTO gym_promo_daily(gym_id,day,placement,impressions,clicks) VALUES(?,'2026-01-01','qr',2,1) ON DUPLICATE KEY UPDATE impressions=2,clicks=1",$gym);
$codeId=bin2hex(random_bytes(16));$hash=hash('sha256',random_bytes(32),true);
query($db,'INSERT INTO gym_access_codes(id,gym_id,code_hash,code_hint,issued_by,issued_at,expires_at,redeemed_by,redeemed_at,revoked_by,revoked_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?)',$codeId,$gym,$hash,'8K2P',$owner,$now,'2030-01-01 00:00:00.000000',$owner,$now,$owner,$now);
query($db,"INSERT INTO gym_memberships(id,gym_id,account_login,status,activated_at,source_code_id,created_at,updated_at)
 VALUES(?,?,?,'active',?,?,?,?)",bin2hex(random_bytes(16)),$gym,$owner,$now,$codeId,$now,$now);
query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at) VALUES(?,?,?,?,?,?)',
 bin2hex(random_bytes(16)),$gym,$owner,'club_admin',$owner,$now);
query($db,'INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at,revoked_by,revoked_at) VALUES(?,?,?,?,?,?,?,?)',
 bin2hex(random_bytes(16)),$gym,$other,'club_admin',$owner,$now,$owner,$now);
query($db,'INSERT INTO gym_access_challenges(challenge_hash,access_code_id,expires_at,created_at,consumed_by,consumed_at) VALUES(?,?,?,?,?,?)',
 hash('sha256',random_bytes(32),true),$codeId,'2030-01-01 00:00:00.000000',$now,$owner,$now);
query($db,'INSERT INTO account_deletion_requests(owner) VALUES(?)',$owner);
// An unrelated administrative history row must survive athlete purge.
// A direct historical actor/target reference requires an explicit retention decision instead.
query($db,'DELETE FROM club_admin_audit WHERE target_login IN (?,?)',$owner,$other);
query($db,"INSERT INTO club_admin_audit(actor_login,actor_display_login,target_login,target_display_login,clubs,action,created_at) VALUES('admin','admin',?,?,?,'disable',?)",$other,$other,'[]',$now);
query($db,"INSERT INTO club_admin_audit(actor_login,actor_display_login,target_login,target_display_login,clubs,action,created_at) VALUES('admin','admin',?,?,?,'disable',?)",$owner,$owner,'[]',$now);
$blocked=accountPurgePlan($db,$owner);
clubPurgeCheck(($blocked['counts']['club_admin_audit']??0)===1&&in_array('Club administrator audit requires a separate retention decision',$blocked['blockers'],true),'Historical club audit did not block automatic purge');
try{accountPurgeFixture($db,$owner,$blocked['digest']);throw new RuntimeException('Blocked purge unexpectedly succeeded');}catch(DomainException $e){}
clubPurgeCheck((bool)query($db,'SELECT 1 FROM accounts WHERE login=?',$owner)->fetchColumn(),'Blocked purge removed account');
query($db,'DELETE FROM club_admin_audit WHERE target_login=?',$owner);
$plan=accountPurgeReadOnlyPreview($db,$owner);
clubPurgeCheck($plan===accountPurgePlan($db,$owner),'Read-only preview differs from purge plan');
clubPurgeCheck(!$db->inTransaction(),'Preview left transaction open');
clubPurgeCheck(($plan['counts']['club_admin_audit']??-1)===0,'Unrelated audit was counted against athlete');
clubPurgeCheck(!$plan['blockers'],'Unexpected account purge blocker');
clubPurgeCheck((int)query($db,"SELECT COUNT(*) FROM exercise_equipment_requirement_sets WHERE exercise_id=? AND set_id='purge-requirement'",$exercise)->fetchColumn()===1,'Global exercise requirement was not retained in purge plan');
clubPurgeCheck(query($db,"SELECT reviewed_by FROM exercise_equipment_requirement_sets WHERE exercise_id=? AND set_id='purge-requirement'",$exercise)->fetchColumn()===$owner,'Reviewer fixture not attached');
clubPurgeCheck(($plan['counts']['gym_memberships']??0)===1,'Membership missing from purge plan');
clubPurgeCheck(($plan['counts']['gym_club_staff']??0)===2,'Club staff references missing from purge plan');
clubPurgeCheck(($plan['counts']['gym_access_codes']??0)===1,'Access code actor references missing from purge plan');
clubPurgeCheck(($plan['counts']['gym_access_challenges']??0)===1,'Challenge actor reference missing from purge plan');
try{accountPurgeFixture($db,$owner,str_repeat('0',64));throw new RuntimeException('Invalid digest unexpectedly accepted');}catch(DomainException $e){}
clubPurgeCheck((bool)query($db,'SELECT 1 FROM accounts WHERE login=?',$owner)->fetchColumn(),'Rejected digest removed account');
clubPurgeCheck((int)query($db,'SELECT COUNT(*) FROM gym_memberships WHERE account_login=?',$owner)->fetchColumn()===1,'Rejected digest removed membership');
clubPurgeCheck(accountPurgePlan($db,$owner)['digest']===$plan['digest'],'Rejected digest changed purge plan');
// A schema change invalidates an already reviewed plan, even when counts stay equal.
$db->exec('ALTER TABLE gym_memberships ADD COLUMN fixture_purge_schema_probe INT NULL');
try {
    $changed=accountPurgePlan($db,$owner);
    clubPurgeCheck($changed['counts']===$plan['counts'],'Schema probe changed counts');
    clubPurgeCheck($changed['digest']!==$plan['digest'],'Schema change did not invalidate digest');
    try{accountPurgeFixture($db,$owner,$plan['digest']);throw new RuntimeException('Stale schema digest accepted');}catch(DomainException $e){}
    clubPurgeCheck((bool)query($db,'SELECT 1 FROM accounts WHERE login=?',$owner)->fetchColumn(),'Stale schema digest removed account');
} finally {
    $db->exec('ALTER TABLE gym_memberships DROP COLUMN fixture_purge_schema_probe');
}
clubPurgeCheck(accountPurgePlan($db,$owner)['digest']===$plan['digest'],'Schema probe cleanup changed plan');
// A new FK between known tables must be rejected even with no affected rows.
$db->exec('ALTER TABLE gym_memberships ADD COLUMN fixture_fk_probe VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD CONSTRAINT fixture_purge_unknown_fk FOREIGN KEY (fixture_fk_probe) REFERENCES accounts(login) ON DELETE CASCADE');
try {
    try{accountPurgePlan($db,$owner);throw new RuntimeException('Unknown FK accepted');}
    catch(DomainException $e){clubPurgeCheck($e->getMessage()==='Unreviewed foreign key signature; purge blocked','Unexpected FK rejection');}
} finally {
    $db->exec('ALTER TABLE gym_memberships DROP FOREIGN KEY fixture_purge_unknown_fk, DROP COLUMN fixture_fk_probe');
}
// A same-count content change must invalidate the reviewed plan.
query($db,'UPDATE gym_access_codes SET code_hint=? WHERE id=?','9K2P',$codeId);
try {
    $changed=accountPurgeReadOnlyPreview($db,$owner);
    clubPurgeCheck($changed['counts']===$plan['counts'],'Content probe changed counts');
    clubPurgeCheck($changed['digest']!==$plan['digest'],'Content change did not invalidate digest');
    try{accountPurgeFixture($db,$owner,$plan['digest']);throw new RuntimeException('Stale content digest accepted');}catch(DomainException $e){}
    clubPurgeCheck((bool)query($db,'SELECT 1 FROM accounts WHERE login=?',$owner)->fetchColumn(),'Stale content digest removed account');
} finally {
    query($db,'UPDATE gym_access_codes SET code_hint=? WHERE id=?','8K2P',$codeId);
}
clubPurgeCheck(accountPurgePlan($db,$owner)['digest']===$plan['digest'],'Content probe cleanup changed plan');
// Binary content and NULL framing must remain distinguishable in SQL.
$db->exec('CREATE TEMPORARY TABLE fixture_digest_binary (v LONGBLOB NULL)');
try {
    query($db,'INSERT INTO fixture_digest_binary(v) VALUES (?)',str_repeat("\x00\xff",1048576));
    $first=query($db,'SELECT SHA2(CAST(v AS BINARY),256) FROM fixture_digest_binary')->fetchColumn();
    clubPurgeCheck($first===hash('sha256',str_repeat("\x00\xff",1048576)),'Binary SQL hash mismatch');
    $ctx=hash_init('sha256');
    accountPurgeHashRows($db,$ctx,'binary','SELECT SHA2(CAST(v AS BINARY),256) FROM fixture_digest_binary');
    $before=hash_final($ctx);
    query($db,'UPDATE fixture_digest_binary SET v=?',str_repeat("\x00\xfe",1048576));
    $ctx=hash_init('sha256');
    accountPurgeHashRows($db,$ctx,'binary','SELECT SHA2(CAST(v AS BINARY),256) FROM fixture_digest_binary');
    clubPurgeCheck(hash_final($ctx)!==$before,'Large binary mutation not detected');
} finally {$db->exec('DROP TEMPORARY TABLE fixture_digest_binary');}
// Inject a failure inside the real fixture purge after dependent rows are changed.
$injected=false;
try {
    accountPurgeFixture($db,$owner,$plan['digest'],function()use($db,$owner,$codeId,&$injected){
        clubPurgeCheck((int)query($db,'SELECT COUNT(*) FROM gym_memberships WHERE account_login=?',$owner)->fetchColumn()===0,'Failure injection too early');
        clubPurgeCheck(query($db,'SELECT redeemed_by FROM gym_access_codes WHERE id=?',$codeId)->fetchColumn()===null,'Code actor not cleared before failure');
        $injected=true;
        throw new DomainException('Synthetic late purge failure');
    });
    throw new RuntimeException('Injected failure unexpectedly succeeded');
} catch(DomainException $e) {clubPurgeCheck($injected&&$e->getMessage()==='Synthetic late purge failure','Unexpected failure');}
clubPurgeCheck(accountPurgePlan($db,$owner)['digest']===$plan['digest'],'Failed transaction changed purge plan');
clubPurgeCheck((int)query($db,'SELECT COUNT(*) FROM gym_memberships WHERE account_login=?',$owner)->fetchColumn()===1,'Rollback lost membership');
clubPurgeCheck(query($db,'SELECT redeemed_by FROM gym_access_codes WHERE id=?',$codeId)->fetchColumn()===$owner,'Rollback lost code actor');

$result=accountPurgeFixture($db,$owner,$plan['digest']);
clubPurgeCheck($result['purged']===true,'Account purge did not complete');
clubPurgeCheck(!query($db,'SELECT 1 FROM accounts WHERE login=?',$owner)->fetchColumn(),'Account row remains after purge');
clubPurgeCheck((int)query($db,"SELECT COUNT(*) FROM exercise_equipment_requirement_sets WHERE exercise_id=? AND set_id='purge-requirement'",$exercise)->fetchColumn()===1,'Global requirement was removed by account purge');
clubPurgeCheck(query($db,"SELECT reviewed_by FROM exercise_equipment_requirement_sets WHERE exercise_id=? AND set_id='purge-requirement'",$exercise)->fetchColumn()===null,'Global requirement reviewer was not anonymized by SET NULL');
clubPurgeCheck((int)query($db,'SELECT COUNT(*) FROM gym_memberships WHERE account_login=?',$owner)->fetchColumn()===0,'Club membership remains after purge');
clubPurgeCheck((int)query($db,'SELECT COUNT(*) FROM gym_club_staff WHERE account_login=? OR granted_by=? OR revoked_by=?',$owner,$owner,$owner)->fetchColumn()===0,'Club staff account reference remains');
$code=query($db,'SELECT issued_by,redeemed_by,revoked_by,redeemed_at,revoked_at FROM gym_access_codes WHERE id=?',$codeId)->fetch();
clubPurgeCheck($code&&$code['issued_by']===null&&$code['redeemed_by']===null&&$code['revoked_by']===null&&$code['redeemed_at']!==null&&$code['revoked_at']!==null,'Access code was not retained with anonymized actors');
$audit=query($db,'SELECT actor_login FROM equipment_catalog_audit WHERE entity_id=?',$profile)->fetch();
clubPurgeCheck($audit&&$audit['actor_login']===null,'Global equipment audit actor was not anonymized');
$profileAuthor=query($db,'SELECT created_by FROM equipment_profile_revisions WHERE profile_id=?',$profile)->fetchColumn();
clubPurgeCheck($profileAuthor===null,'Equipment profile author was not anonymized');
$linkReviewer=query($db,'SELECT reviewed_by FROM gym_equipment_profile_links WHERE equipment_id=?',$equipment)->fetchColumn();
clubPurgeCheck($linkReviewer===null,'Equipment profile reviewer was not anonymized');
$compatReviewer=query($db,'SELECT reviewed_by FROM exercise_equipment_compatibility WHERE exercise_id=?',$exercise)->fetchColumn();
clubPurgeCheck($compatReviewer===null,'Exercise compatibility reviewer was not anonymized');
$proposal=query($db,'SELECT proposer_login,reviewed_by FROM equipment_catalog_proposals WHERE id=?',$proposalId)->fetch();
clubPurgeCheck($proposal&&$proposal['proposer_login']===null&&$proposal['reviewed_by']===null,'Equipment proposal actors were not anonymized');
query($db,'DELETE FROM gym_equipment_mode_config WHERE equipment_id=?',$equipment);
query($db,'DELETE FROM exercise_equipment_compatibility WHERE exercise_id=?',$exercise);
query($db,'DELETE FROM exercise_movement_patterns WHERE exercise_id=?',$exercise);
query($db,'DELETE FROM gym_equipment_profile_links WHERE equipment_id=?',$equipment);
query($db,'DELETE FROM equipment_catalog_proposals WHERE id=?',$proposalId);
query($db,'DELETE FROM equipment_catalog_audit WHERE entity_id=?',$profile);
query($db,'DELETE FROM equipment_profile_modes WHERE profile_id=?',$profile);
query($db,'DELETE FROM equipment_profile_revisions WHERE profile_id=?',$profile);
query($db,'DELETE FROM equipment_profiles WHERE id=?',$profile);
query($db,'DELETE FROM movement_patterns WHERE id=?',$pattern);
query($db,'DELETE FROM exercise_equipment_requirements WHERE owner=\'\' AND exercise_id=?',$exercise);
query($db,'DELETE FROM exercise_equipment_requirement_sets WHERE owner=\'\' AND exercise_id=?',$exercise);
query($db,'DELETE FROM exercises WHERE owner=\'\' AND id=?',$exercise);
query($db,'DELETE FROM gym_equipment WHERE id=?',$equipment);
$staff=query($db,'SELECT granted_by,revoked_by,revoked_at FROM gym_club_staff WHERE gym_id=? AND account_login=?',$gym,$other)->fetch();
clubPurgeCheck($staff&&$staff['granted_by']===null&&$staff['revoked_by']===null&&$staff['revoked_at']!==null,'Club staff audit actor was not anonymized');
$challenge=query($db,'SELECT consumed_by,consumed_at FROM gym_access_challenges WHERE access_code_id=?',$codeId)->fetch();
clubPurgeCheck($challenge&&$challenge['consumed_by']===null&&$challenge['consumed_at']!==null,'Challenge actor was not anonymized');
query($db,'DELETE FROM gym_access_challenges WHERE access_code_id=?',$codeId);
query($db,'DELETE FROM gym_club_staff WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_access_codes WHERE gym_id=?',$gym);
clubPurgeCheck((int)query($db,'SELECT impressions FROM gym_promo_daily WHERE gym_id=?',$gym)->fetchColumn()===2,'Club promotion statistics changed');
clubPurgeCheck(query($db,'SELECT title FROM gym_promotions WHERE gym_id=?',$gym)->fetchColumn()==='Fixture promotion','Club promotion changed');
query($db,'DELETE FROM gym_promo_daily WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_promotions WHERE gym_id=?',$gym);
query($db,'DELETE FROM gym_locations WHERE id=?',$gym);
clubPurgeCheck((int)query($db,'SELECT COUNT(*) FROM club_admin_audit WHERE target_login=?',$other)->fetchColumn()===1,'Unrelated administrative history changed during athlete purge');
query($db,'DELETE FROM club_admin_audit WHERE target_login=?',$other);
query($db,'DELETE FROM accounts WHERE login=?',$other);
echo "ACCOUNT_PURGE_CLUB_MEMBERSHIP_ROLE_CODE_AND_CHALLENGE_REFERENCE_RETENTION_OK\n";
