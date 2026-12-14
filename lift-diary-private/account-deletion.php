<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';

function accountDeletionTable(PDO $db): bool {
    return (bool)query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='account_deletion_requests' AND TABLE_TYPE='BASE TABLE' AND ENGINE='InnoDB'")->fetchColumn();
}

function accountDeletionPending(PDO $db,string $owner): bool {
    return accountDeletionTable($db)&&(bool)query($db,'SELECT 1 FROM account_deletion_requests WHERE owner=?',$owner)->fetchColumn();
}

function accountDeletionEnabled(PDO $db,array $config,array $u): bool {
    return ($config['account_deletion_enabled']??false)===true
        && !(bool)($u['admin']??true) && !(bool)($u['temporary']??true)
        && (bool)($u['active']??false) && accountDeletionTable($db);
}

// This is an irreversible REQUEST to the operator, not a claim of completed
// deletion. Enable only when the reviewed purge/retention procedure is in place.
function accountRequestDeletion(PDO $db,array $u,string $sessionToken,string $password): void {
    if(!accountDeletionTable($db)||!textWithin($password,128)||$password===''||
        !preg_match('/^[0-9a-f]{64}$/D',$sessionToken))throw new DomainException('Не удалось подтвердить запрос.');
    transaction($db,function()use($db,$u,$sessionToken,$password){
        $owner=$u['login'];
        $fresh=query($db,'SELECT * FROM accounts WHERE login=? FOR UPDATE',$owner)->fetch();
        if(!$fresh||!(bool)$fresh['active']||(bool)$fresh['admin']||(bool)$fresh['temporary']
            ||(int)$fresh['generation']!==(int)$u['generation']||accountDeletionPending($db,$owner)
            ||!password_verify(passwordInput($password),$fresh['hash']))
            throw new DomainException('Не удалось подтвердить текущий пароль или сессию.');
        $session=query($db,'SELECT 1 FROM sessions WHERE token=? AND login=? AND generation=? AND expires>? FOR UPDATE',
            $sessionToken,$owner,$fresh['generation'],nowMs())->fetchColumn();
        if(!$session)throw new DomainException('Сессия истекла. Войди снова.');
        // Keep the external identities reserved until the actual purge. An
        // inactive account cannot log in or be resolved as an active coach.
        query($db,'INSERT INTO account_deletion_requests(owner) VALUES (?)',$owner);
        query($db,'UPDATE accounts SET active=0,generation=generation+1 WHERE login=?',$owner);
        query($db,'DELETE FROM sessions WHERE login=?',$owner);
        if(query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_activation_pending'")->fetchColumn())query($db,'DELETE FROM gym_qr_activation_pending WHERE owner=?',$owner);
        query($db,'DELETE FROM push_subscriptions WHERE owner=?',$owner);
        query($db,'UPDATE coach_links SET body_consent=0 WHERE athlete=?',$owner);
        query($db,'UPDATE body_photo_access SET share_coach=0 WHERE owner=?',$owner);
    });
}

// Use while holding the same account row lock as the deletion request.
function accountAdminMutable(PDO $db,string $owner): bool {
    $fresh=query($db,'SELECT login FROM accounts WHERE login=? AND admin=0 FOR UPDATE',$owner)->fetchColumn();
    return $fresh!==false&&!accountDeletionPending($db,$owner);
}
