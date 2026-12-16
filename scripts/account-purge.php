<?php
declare(strict_types=1);
// Offline fixture library only. Never include from HTTP endpoints.
require_once __DIR__.'/../lift-diary-private/account-deletion.php';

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
    $optional=['generator_preferences'=>'owner','body_photo_consent_events'=>'owner'];
    $special=['accounts','coach_links','coach_audit','body_photo_audit','exercise_media_blobs','login_attempts'];
    $global=['catalog_guard','achievement_settings','help_catalog','shared_templates','body_photo_settings',
        'gym_locations','gym_equipment','lift_schema_migrations'];
    $tables=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")->fetchAll(PDO::FETCH_KEY_PAIR);
    $known=array_merge(array_keys($required),array_keys($optional),$special,$global);
    if(array_diff(array_keys($tables),$known)||array_diff(array_merge(array_keys($required),$special),array_keys($tables)))
        throw new DomainException('Unreviewed or missing table; purge blocked');
    foreach($tables as $engine)if($engine!=='InnoDB')throw new DomainException('Nontransactional table; purge blocked');
    // No implicit destructive cascades into tables outside the reviewed inventory.
    foreach(query($db,"SELECT TABLE_NAME,REFERENCED_TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL")->fetchAll() as $fk)
        if(!isset($tables[$fk['REFERENCED_TABLE_NAME']]))throw new DomainException('Unreviewed foreign key');
    return $required+array_intersect_key($optional,$tables);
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
    $blockers=[];
    if(query($db,'SELECT 1 FROM coach_audit WHERE actor=? AND athlete<>? LIMIT 1',$owner,$owner)->fetchColumn()
       ||query($db,'SELECT 1 FROM body_photo_audit WHERE actor=? AND owner<>? LIMIT 1',$owner,$owner)->fetchColumn())
        $blockers[]='Cross-account audit requires a separate retention decision';
    if($counts['sessions']!==0)$blockers[]='Active session rows remain';
    // Counts only: never emit training data, login, provider IDs or photos.
    $plan=['requestedAt'=>$request,'generation'=>(int)$a['generation'],'counts'=>$counts,'blockers'=>$blockers];
    $plan['digest']=hash('sha256',encodeJson([$owner,$plan]));
    return $plan;
}

function accountPurgeFixture(PDO $db,string $owner,string $digest): array {
    if(PHP_SAPI!=='cli'||query($db,'SELECT DATABASE()')->fetchColumn()!=='lift_fixture')
        throw new DomainException('Fixture-only purge; production execution unavailable');
    return catalogTransaction($db,function()use($db,$owner,$digest){
        query($db,'SELECT login FROM accounts WHERE login=? FOR UPDATE',$owner);
        $plan=accountPurgePlan($db,$owner);
        if($plan['blockers']||!hash_equals($plan['digest'],$digest))throw new DomainException('Plan changed or blocked');
        $inventory=accountPurgeInventory($db);
        $media=query($db,'SELECT DISTINCT hash FROM exercise_media_links WHERE owner=?',$owner)->fetchAll(PDO::FETCH_COLUMN);
        query($db,'DELETE FROM coach_links WHERE coach=? OR athlete=?',$owner,$owner);
        // Fixture policy only. The operator must approve real audit retention separately.
        query($db,'DELETE FROM coach_audit WHERE athlete=?',$owner);
        query($db,'DELETE FROM body_photo_audit WHERE owner=?',$owner);
        foreach($inventory as $table=>$column)query($db,"DELETE FROM $table WHERE $column=?",$owner);
        foreach($media as $hash)query($db,'DELETE FROM exercise_media_blobs WHERE hash=? AND NOT EXISTS (SELECT 1 FROM exercise_media_links WHERE hash=?)',$hash,$hash);
        if(query($db,'DELETE FROM accounts WHERE login=? AND active=0 AND admin=0',$owner)->rowCount()!==1)
            throw new DomainException('Account purge failed');
        foreach($inventory as $table=>$column)if(query($db,"SELECT 1 FROM $table WHERE $column=? LIMIT 1",$owner)->fetchColumn())
            throw new DomainException('Residual owner data; rollback');
        return ['purged'=>true,'counts'=>$plan['counts']];
    });
}
