<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';
require_once __DIR__.'/onboarding.php';
require_once __DIR__.'/account-deletion.php';

// Called only by the authenticated administrator route in api.php.

/** Create a dedicated club-admin identity; it is never an athlete account. */
function createClubAdminAccount(PDO $db, stdClass $body): void
{
    $display = displayLogin($body->login ?? null);
    $key = loginName($display);
    $password = $body->password ?? null;
    if (count(get_object_vars($body)) !== 2 || !validLogin($display) || $key === 'admin' || !validPassword($password)) {
        fail('Проверь логин и пароль администратора клуба.'); return;
    }
    if (preg_match('/^[a-z0-9._-]+$/D', $key)
        && query($db, 'SELECT 1 FROM accounts WHERE login_key IS NULL AND LOWER(login)=? LIMIT 1', $key)->fetchColumn()) {
        fail('Этот логин уже занят.', 409); return;
    }
    try {
        $id = '~' . bin2hex(random_bytes(20));
        query($db, "INSERT INTO accounts (login,hash,display_login,login_key,admin,account_type,active,temporary,generation)
            VALUES (?,?,?,?,0,'club_admin',1,1,0)", $id, makePasswordHash($password), $display, $key);
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? 0) !== 1062) throw $error;
        fail('Этот логин уже занят.', 409); return;
    }
    respond(['ok'=>true,'accountType'=>'club_admin']); 
}

function accountAdmin(PDO $db, stdClass $body): void
{
    $display = displayLogin($body->login ?? null);
    $key = loginName($display);
    $action = $body->action ?? null;
    if (!validLogin($display) || $key === 'admin') {
        fail('Логин: от 3 до 48 латинских или русских букв, цифр, точек, дефисов или подчёркиваний.');
        return;
    }
    if (in_array($action, ['create', 'reset'], true) && !validPassword($body->password ?? null)) {
        fail('Пароль должен содержать от 8 до 128 символов.');
        return;
    }
    if ($action === 'create') {
        // A legacy account may not have a login_key yet. Preserve its namespace.
        if (preg_match('/^[a-z0-9._-]+$/D',$key)
            &&query($db,'SELECT 1 FROM accounts WHERE login_key IS NULL AND LOWER(login)=? LIMIT 1',$key)->fetchColumn()) {
            fail('Этот логин уже занят.',409);return;
        }
        $hash = makePasswordHash($body->password);
        try {
            // Internal ASCII key never overlaps with allowed public login syntax.
            $id = '~' . bin2hex(random_bytes(20));
            query($db, 'INSERT INTO accounts (login,hash,display_login,login_key,onboarding_data) VALUES (?,?,?,?,?)', $id, $hash, $display, $key, encodeJson(onboardingDefaults(true)));
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? 0) !== 1062) throw $error;
            fail('Этот логин уже занят.', 409); return;
        }
        respond(['ok'=>true]); return;
    }
    $target = query($db, 'SELECT login FROM accounts WHERE login_key=? AND admin=0', $key)->fetchColumn();
    if (!$target && preg_match('/^[a-z0-9._-]+$/D',$key)) {
        // Match the existing password login fallback, without renaming the owner.
        $target=query($db,'SELECT login FROM accounts WHERE login_key IS NULL AND login=? AND admin=0',$key)->fetchColumn();
    }
    if (!$target) { fail('Пользователь не найден.',404); return; }
    if ($action === 'reset') {
        $hash = makePasswordHash($body->password);
        $changed=transaction($db, function () use ($db, $target, $hash) {
            if(!accountAdminMutable($db,$target))return false;
            query($db, 'UPDATE accounts SET hash=?,temporary=1,generation=generation+1 WHERE login=? AND admin=0', $hash, $target);
            query($db, 'DELETE FROM sessions WHERE login=?', $target);
            return true;
        });
        if(!$changed){fail('Аккаунт недоступен для изменения: возможна заявка на удаление.',409);return;}
    } elseif ($action === 'access' && is_bool($body->active ?? null)) {
        $changed=transaction($db, function () use ($db, $target, $body) {
            if(!accountAdminMutable($db,$target))return false;
            query($db, 'UPDATE accounts SET active=?,generation=generation+1 WHERE login=? AND admin=0', (int) $body->active, $target);
            query($db, 'DELETE FROM sessions WHERE login=?', $target);
            return true;
        });
        if(!$changed){fail('Аккаунт недоступен для изменения: возможна заявка на удаление.',409);return;}
    } else { fail('Неизвестное действие.'); return; }
    respond(['ok'=>true]);
}

