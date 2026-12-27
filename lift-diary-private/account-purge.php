<?php
declare(strict_types=1);
// Private CLI library. Never include from HTTP endpoints.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/account-deletion.php';

// Compare complete ordered constraints, not individual FK columns or names.
function accountPurgeCheckForeignKeys(PDO $db): void {
    $allowed=json_decode(file_get_contents(__DIR__.'/account-purge-fk-contract.json'),true,512,JSON_THROW_ON_ERROR);
    $rows=query($db,"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION")->fetchAll(PDO::FETCH_NUM);
    $groups=[];
    foreach($rows as [$table,$name,$column,$parent,$parentColumn,$update,$delete]){
        $normalize=static fn(string $rule):string=>$rule==='NO ACTION'?'RESTRICT':$rule;
        $groups[$table.'|'.$name][]=implode('|',[$table,$column,$parent,$parentColumn,$normalize($update),$normalize($delete)]);
    }
    foreach($groups as $parts){
        $signature=implode(';',$parts);
        $index=array_search($signature,$allowed,true);
        if($index===false)throw new DomainException('Unreviewed foreign key signature; purge blocked');
        unset($allowed[$index]);
    }
}

function accountPurgeInventory(PDO $db): array {
    $required=[
        'sessions'=>'login','records'=>'owner','achievement_plan_history'=>'owner',
        'body_drafts'=>'owner','body_photos'=>'owner','body_measurements'=>'owner',
        'body_photo_access'=>'owner','body_profiles'=>'owner','push_subscriptions'=>'owner',
        'push_events'=>'owner','push_settings'=>'owner','rest_settings'=>'owner',
        'anatomy_extra_access'=>'owner','external_identities'=>'owner',
        'external_registration_consents'=>'owner','account_deletion_requests'=>'owner',
        'exercise_media_links'=>'owner','exercises'=>'owner','coach_roles'=>'coach',
    ];
    $optional=['recovery_journal'=>'owner','generator_preferences'=>'owner','gym_memberships'=>'account_login','gym_qr_activation_pending'=>'owner'];
    $special=['accounts','coach_links','coach_audit','body_photo_audit','exercise_media_blobs','login_attempts'];
    $optionalSpecial=['gym_club_staff','gym_access_codes','gym_access_challenges','club_admin_audit'];
    $global=['catalog_guard','achievement_settings','help_catalog','shared_templates','body_photo_settings',
        'gym_locations','gym_equipment','gym_equipment_instances','gym_qr_gym_policy','gym_qr_model_policy',
        'gym_floor_plan_variants','gym_floor_levels','gym_floor_rooms','gym_floor_plans','gym_floor_plan_revisions','gym_equipment_placements','gym_floor_map_revisions','gym_floor_map_state','gym_qr_passports','gym_qr_daily','gym_equipment_presence_audit','lift_schema_migrations','gym_promotions','gym_promo_daily','movement_patterns','equipment_profiles','equipment_profile_revisions','equipment_profile_modes','equipment_mode_patterns','exercise_movement_patterns','gym_equipment_profile_links','gym_equipment_mode_config','exercise_equipment_compatibility','equipment_catalog_proposals','equipment_catalog_audit','exercise_equipment_requirement_sets','exercise_equipment_requirements'];
    $tables=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")->fetchAll(PDO::FETCH_KEY_PAIR);
    $known=array_merge(array_keys($required),array_keys($optional),$special,$optionalSpecial,$global);
    if(array_diff(array_keys($tables),$known)||array_diff(array_merge(array_keys($required),$special),array_keys($tables)))
        throw new DomainException('Unreviewed or missing table; purge blocked');
    foreach($tables as $engine)if($engine!=='InnoDB')throw new DomainException('Nontransactional table; purge blocked');
    // Equipment presence history is club-owned. Do not remove it during account purge.
    if(isset($tables['gym_equipment_presence_audit'])){
        require_once __DIR__.'/gym-instances.php';
        try{if(gymPresenceAuditState($db)!=='ready')throw new RuntimeException('Presence audit not ready');}
        catch(RuntimeException $e){throw new DomainException('Unreviewed presence audit schema; purge blocked');}
    }
    // The append-only administrative audit has no account foreign keys and is not purged automatically.
    if(isset($tables['club_admin_audit'])){
        require_once __DIR__.'/club-admin-audit.php';
        try{if(clubAdminAuditState($db)!=='ready')throw new RuntimeException('Audit not ready');}
        catch(RuntimeException $e){throw new DomainException('Unreviewed club admin audit schema; purge blocked');}
    }
    if(array_intersect(array_keys($tables),['gym_floor_levels','gym_floor_rooms','gym_floor_plans','gym_floor_plan_revisions','gym_equipment_placements','gym_floor_map_revisions','gym_floor_map_state'])){
        require_once __DIR__.'/gym-floor-map.php';
        if(gymFloorMapState($db)!=='ready')throw new DomainException('Unreviewed floor map schema; purge blocked');
    }
    if(isset($tables['gym_floor_plan_variants'])){
        require_once __DIR__.'/gym-floor-map-variants.php';
        if(gymFloorMapVariantsState($db)!=='ready')throw new DomainException('Unreviewed floor map variants schema; purge blocked');
    }
    if(isset($tables['exercise_equipment_requirement_sets'])||isset($tables['exercise_equipment_requirements'])){
        require_once __DIR__.'/equipment-requirements.php';
        if(equipmentRequirementsState($db)!=='ready')throw new DomainException('Unreviewed requirements schema; purge blocked');
    }
    // Triggers can perform writes outside the explicit purge inventory.
    if(query($db,"SELECT 1 FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() LIMIT 1")->fetchColumn())throw new DomainException('Unreviewed database trigger; purge blocked');
    // Reject visible inbound references from other schemas as well as outbound references.
    if(query($db,"SELECT 1 FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND TABLE_SCHEMA<>DATABASE() LIMIT 1")->fetchColumn())throw new DomainException('External inbound foreign key; purge blocked');
    // No implicit destructive cascades into tables outside the reviewed inventory.
    foreach(query($db,"SELECT TABLE_NAME,REFERENCED_TABLE_NAME,REFERENCED_TABLE_SCHEMA FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL")->fetchAll() as $fk)
        if($fk['REFERENCED_TABLE_SCHEMA']!==query($db,'SELECT DATABASE()')->fetchColumn()||!isset($tables[$fk['REFERENCED_TABLE_NAME']])||$fk['TABLE_NAME']==='club_admin_audit'||$fk['REFERENCED_TABLE_NAME']==='club_admin_audit')throw new DomainException('Unreviewed foreign key');
    accountPurgeCheckForeignKeys($db);
    return $required+array_intersect_key($optional,$tables);
}

// Bind the reviewed plan to column and FK metadata, including cascade rules.
function accountPurgeSchemaDigest(PDO $db): string {
    $columns=query($db,"SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION")->fetchAll();
    $keys=query($db,"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.COLUMN_NAME,k.ORDINAL_POSITION,k.REFERENCED_TABLE_SCHEMA,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION")->fetchAll();
    return hash('sha256',encodeJson([$columns,$keys]));
}

function accountPurgeHasTable(PDO $db,string $table): bool {
    return (bool)query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE'",$table)->fetchColumn();
}

// Hash each column in MySQL with explicit NULL framing and fixed-width hashes.
function accountPurgeRowHashSql(PDO $db,string $table,string $alias): string {
    $columns=query($db,'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',$table)->fetchAll(PDO::FETCH_COLUMN);
    if(!$columns)throw new DomainException('Missing content digest columns');
    $parts=[];
    foreach($columns as $column){
        $field=$alias.'.`'.str_replace('`','``',$column).'`';
        $parts[]="IF($field IS NULL,'N',CONCAT('V',SHA2(CAST($field AS BINARY),256)))";
    }
    return 'SHA2(CONCAT('.implode(',',$parts).'),256)';
}

function accountPurgeHashRows(PDO $db,$ctx,string $tag,string $sql,string ...$args): void {
    // Limit buffered result size to fixed-width hashes; fail closed above cap.
    $stmt=query($db,$sql.' ORDER BY 1 LIMIT 100001',...$args);
    hash_update($ctx,serialize($tag));
    $count=0;
    try{
        while(($hash=$stmt->fetchColumn())!==false){
            if(++$count>100000||!is_string($hash)||!preg_match('/^[a-f0-9]{64}$/D',$hash))
                throw new DomainException('Content digest limit or invalid row hash');
            hash_update($ctx,$hash);
        }
    }finally{$stmt->closeCursor();}
    hash_update($ctx,serialize($count));
}

// Fixture-only content binding. Binary-safe SQL column hashes, order-independent row hashes.
// Never expose individual row hashes or contents in the plan.
function accountPurgeContentDigest(PDO $db,string $owner,array $inventory): string {
    $filters=[];
    foreach($inventory as $table=>$column)$filters[$table]=[$column];
    $filters+=['accounts'=>['login'],'coach_links'=>['coach','athlete'],
        'coach_audit'=>['actor','athlete'],'body_photo_audit'=>['actor','owner'],
        'gym_club_staff'=>['account_login','granted_by','revoked_by'],
        'gym_access_codes'=>['issued_by','redeemed_by','revoked_by'],
        'gym_access_challenges'=>['consumed_by'],'club_admin_audit'=>['actor_login','target_login'],
        'gym_floor_plan_variants'=>['created_by','updated_by'],'gym_floor_plans'=>['updated_by'],'gym_floor_plan_revisions'=>['created_by','published_by'],'gym_equipment_placements'=>['updated_by'],'gym_equipment_presence_audit'=>['actor_login'],
        'equipment_profile_revisions'=>['created_by'],'gym_equipment_profile_links'=>['reviewed_by'],
        'exercise_equipment_compatibility'=>['reviewed_by'],'equipment_catalog_proposals'=>['proposer_login','reviewed_by'],
        'equipment_catalog_audit'=>['actor_login'],'exercise_equipment_requirement_sets'=>['reviewed_by']];
    ksort($filters);
    $ctx=hash_init('sha256');
    foreach($filters as $table=>$columns){
        if(!accountPurgeHasTable($db,$table))continue;
        $where=implode(' OR ',array_map(static fn($c)=>"$c=?",$columns));
        $expr=accountPurgeRowHashSql($db,$table,'t');
        accountPurgeHashRows($db,$ctx,$table,"SELECT $expr FROM $table t WHERE $where",...array_fill(0,count($columns),$owner));
    }
    // Include referenced blobs and other owners' links to those blobs, because
    // orphan cleanup depends on the full reference set.
    $blob=accountPurgeRowHashSql($db,'exercise_media_blobs','b');
    $link=accountPurgeRowHashSql($db,'exercise_media_links','l');
    accountPurgeHashRows($db,$ctx,'referenced-blobs',"SELECT $blob FROM exercise_media_blobs b WHERE EXISTS (SELECT 1 FROM exercise_media_links l WHERE l.hash=b.hash AND l.owner=?)",$owner);
    accountPurgeHashRows($db,$ctx,'all-blob-links',"SELECT $link FROM exercise_media_links l WHERE EXISTS (SELECT 1 FROM exercise_media_links own WHERE own.hash=l.hash AND own.owner=?)",$owner);
    return hash_final($ctx);
}

function accountPurgeFloorMapActors(): array {
    return ['gym_floor_plan_variants'=>['created_by','updated_by'],'gym_floor_plans'=>['updated_by'],'gym_floor_plan_revisions'=>['created_by','published_by'],'gym_equipment_placements'=>['updated_by']];
}

function accountPurgePlan(PDO $db,string $owner): array {
    if(!preg_match('/^[a-zA-Z0-9~._-]{1,48}$/D',$owner)||$owner==='admin')
        throw new DomainException('Invalid owner');
    $inventory=accountPurgeInventory($db);
    $a=query($db,'SELECT active,admin,generation FROM accounts WHERE login=?',$owner)->fetch();
    $request=query($db,'SELECT requested_at FROM account_deletion_requests WHERE owner=?',$owner)->fetchColumn();
    if(!$a||$a['active']||$a['admin']||!$request)throw new DomainException('No eligible pending request');
    $counts=[];
    foreach($inventory as $table=>$column)$counts[$table]=(int)query($db,"SELECT COUNT(*) FROM $table WHERE $column=?",$owner)->fetchColumn();
    $counts['coach_links']=(int)query($db,'SELECT COUNT(*) FROM coach_links WHERE coach=? OR athlete=?',$owner,$owner)->fetchColumn();
    $counts['coach_audit']=(int)query($db,'SELECT COUNT(*) FROM coach_audit WHERE athlete=?',$owner)->fetchColumn();
    $counts['body_photo_audit']=(int)query($db,'SELECT COUNT(*) FROM body_photo_audit WHERE owner=?',$owner)->fetchColumn();
    if(accountPurgeHasTable($db,'gym_club_staff'))
        $counts['gym_club_staff']=(int)query($db,'SELECT COUNT(*) FROM gym_club_staff WHERE account_login=? OR granted_by=? OR revoked_by=?',$owner,$owner,$owner)->fetchColumn();
    if(accountPurgeHasTable($db,'gym_access_codes'))
        $counts['gym_access_codes']=(int)query($db,'SELECT COUNT(*) FROM gym_access_codes WHERE issued_by=? OR redeemed_by=? OR revoked_by=?',$owner,$owner,$owner)->fetchColumn();
    if(accountPurgeHasTable($db,'gym_access_challenges'))
        $counts['gym_access_challenges']=(int)query($db,'SELECT COUNT(*) FROM gym_access_challenges WHERE consumed_by=?',$owner)->fetchColumn();
    if(accountPurgeHasTable($db,'club_admin_audit'))
        $counts['club_admin_audit']=(int)query($db,'SELECT COUNT(*) FROM club_admin_audit WHERE actor_login=? OR target_login=?',$owner,$owner)->fetchColumn();
    foreach(accountPurgeFloorMapActors() as $table=>$columns)if(accountPurgeHasTable($db,$table)){
        $where=implode(' OR ',array_map(static fn($c)=>"$c=?",$columns));
        $counts[$table]=(int)query($db,"SELECT COUNT(*) FROM $table WHERE $where",...array_fill(0,count($columns),$owner))->fetchColumn();
    }
    $blockers=[];
    if(($counts['club_admin_audit']??0)>0)$blockers[]='Club administrator audit requires a separate retention decision';
    if(accountPurgeHasTable($db,'gym_equipment_presence_audit')&&query($db,'SELECT 1 FROM gym_equipment_presence_audit WHERE actor_login=? LIMIT 1',$owner)->fetchColumn())$blockers[]='Equipment presence audit requires a separate retention decision';
    if(query($db,'SELECT 1 FROM coach_audit WHERE actor=? AND athlete<>? LIMIT 1',$owner,$owner)->fetchColumn()
       ||query($db,'SELECT 1 FROM body_photo_audit WHERE actor=? AND owner<>? LIMIT 1',$owner,$owner)->fetchColumn())
        $blockers[]='Cross-account audit requires a separate retention decision';
    if($counts['sessions']!==0)$blockers[]='Active session rows remain';
    if(accountPurgeHasTable($db,'gym_equipment_presence_audit'))
        $counts['gym_equipment_presence_audit']=(int)query($db,'SELECT COUNT(*) FROM gym_equipment_presence_audit WHERE actor_login=?',$owner)->fetchColumn();
    $counts['coach_audit_actor_other']=(int)query($db,'SELECT COUNT(*) FROM coach_audit WHERE actor=? AND athlete<>?',$owner,$owner)->fetchColumn();
    $counts['body_photo_audit_actor_other']=(int)query($db,'SELECT COUNT(*) FROM body_photo_audit WHERE actor=? AND owner<>?',$owner,$owner)->fetchColumn();
    // Counts only: never emit training data, login, provider IDs or photos.
    $plan=['requestedAt'=>$request,'generation'=>(int)$a['generation'],'counts'=>$counts,'blockers'=>$blockers,'schemaDigest'=>accountPurgeSchemaDigest($db)];
    $plan['digest']=hash('sha256',encodeJson([$owner,$plan,accountPurgeContentDigest($db,$owner,$inventory)]));
    return $plan;
}

function accountPurgeFixture(PDO $db,string $owner,string $digest,?callable $fixtureBeforeAccountDelete=null): array {
    if(PHP_SAPI!=='cli'||query($db,'SELECT DATABASE()')->fetchColumn()!=='lift_fixture')
        throw new DomainException('Fixture-only purge; production execution unavailable');
    return accountPurgeTransaction($db,$owner,$digest,$fixtureBeforeAccountDelete);
}

// Shared transaction; non-fixture callers must pass the separate server CLI gate.
function accountPurgeTransaction(PDO $db,string $owner,string $digest,?callable $fixtureBeforeAccountDelete=null): array {
    if(PHP_SAPI!=='cli')throw new DomainException('CLI only');
    if(query($db,'SELECT DATABASE()')->fetchColumn()!=='lift_fixture'){
        $path=__DIR__.'/config.php';
        if(!is_file($path)||is_link($path))throw new DomainException('Production purge disabled');
        $config=require $path;
        if(!is_array($config)||($config['account_purge_apply_enabled']??false)!==true)
            throw new DomainException('Production purge disabled');
    }
    if($fixtureBeforeAccountDelete!==null&&query($db,'SELECT DATABASE()')->fetchColumn()!=='lift_fixture')
        throw new DomainException('Fixture injection forbidden');
    return catalogTransaction($db,function()use($db,$owner,$digest,$fixtureBeforeAccountDelete){
        query($db,'SELECT login FROM accounts WHERE login=? FOR UPDATE',$owner);
        $plan=accountPurgePlan($db,$owner);
        if($plan['blockers']||!hash_equals($plan['digest'],$digest))throw new DomainException('Plan changed or blocked');
        $inventory=accountPurgeInventory($db);
        $media=query($db,'SELECT DISTINCT hash FROM exercise_media_links WHERE owner=?',$owner)->fetchAll(PDO::FETCH_COLUMN);
        query($db,'DELETE FROM coach_links WHERE coach=? OR athlete=?',$owner,$owner);
        // Fixture policy only. The operator must approve real audit retention separately.
        query($db,'DELETE FROM coach_audit WHERE athlete=?',$owner);
        query($db,'DELETE FROM body_photo_audit WHERE owner=?',$owner);
        // Preserve club codes while anonymizing actor references before removing the account.
        if(accountPurgeHasTable($db,'gym_club_staff')){
            query($db,'DELETE FROM gym_club_staff WHERE account_login=?',$owner);
            query($db,'UPDATE gym_club_staff SET granted_by=NULL WHERE granted_by=?',$owner);
            query($db,'UPDATE gym_club_staff SET revoked_by=NULL WHERE revoked_by=?',$owner);
        }
        if(accountPurgeHasTable($db,'gym_access_codes')){
            query($db,'UPDATE gym_access_codes SET issued_by=NULL WHERE issued_by=?',$owner);
            query($db,'UPDATE gym_access_codes SET redeemed_by=NULL WHERE redeemed_by=?',$owner);
            query($db,'UPDATE gym_access_codes SET revoked_by=NULL WHERE revoked_by=?',$owner);
        }
        if(accountPurgeHasTable($db,'gym_access_challenges'))
            query($db,'UPDATE gym_access_challenges SET consumed_by=NULL WHERE consumed_by=?',$owner);
        foreach(accountPurgeFloorMapActors() as $table=>$columns)if(accountPurgeHasTable($db,$table))
            foreach($columns as $column)query($db,"UPDATE $table SET $column=NULL WHERE $column=?",$owner);
        foreach($inventory as $table=>$column)query($db,"DELETE FROM $table WHERE $column=?",$owner);
        foreach($media as $hash)query($db,'DELETE FROM exercise_media_blobs WHERE hash=? AND NOT EXISTS (SELECT 1 FROM exercise_media_links WHERE hash=?)',$hash,$hash);
        // Fault injection is available only behind the CLI/lift_fixture guard above.
        if($fixtureBeforeAccountDelete!==null)$fixtureBeforeAccountDelete();
        if(query($db,'DELETE FROM accounts WHERE login=? AND active=0 AND admin=0',$owner)->rowCount()!==1)
            throw new DomainException('Account purge failed');
        foreach($inventory as $table=>$column)if(query($db,"SELECT 1 FROM $table WHERE $column=? LIMIT 1",$owner)->fetchColumn())
            throw new DomainException('Residual owner data; rollback');
        if(accountPurgeHasTable($db,'gym_club_staff')&&query($db,'SELECT 1 FROM gym_club_staff WHERE account_login=? OR granted_by=? OR revoked_by=? LIMIT 1',$owner,$owner,$owner)->fetchColumn())
            throw new DomainException('Residual club staff reference; rollback');
        if(accountPurgeHasTable($db,'gym_access_codes')&&query($db,'SELECT 1 FROM gym_access_codes WHERE issued_by=? OR redeemed_by=? OR revoked_by=? LIMIT 1',$owner,$owner,$owner)->fetchColumn())
            throw new DomainException('Residual access code reference; rollback');
        if(accountPurgeHasTable($db,'gym_access_challenges')&&query($db,'SELECT 1 FROM gym_access_challenges WHERE consumed_by=? LIMIT 1',$owner)->fetchColumn())
            throw new DomainException('Residual access challenge reference; rollback');
        if(accountPurgeHasTable($db,'club_admin_audit')&&query($db,'SELECT 1 FROM club_admin_audit WHERE actor_login=? OR target_login=? LIMIT 1',$owner,$owner)->fetchColumn())
            throw new DomainException('Residual club administrator audit reference; rollback');
        foreach(accountPurgeFloorMapActors() as $table=>$columns)if(accountPurgeHasTable($db,$table))
            foreach($columns as $column)if(query($db,"SELECT 1 FROM $table WHERE $column=? LIMIT 1",$owner)->fetchColumn())
                throw new DomainException('Residual floor map actor reference; rollback');
        return ['purged'=>true,'counts'=>$plan['counts']];
    });
}
