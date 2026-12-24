<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';
require_once __DIR__ . '/achievements.php';
require_once __DIR__ . '/rest-settings.php';
require_once __DIR__ . '/body.php';
require_once __DIR__ . '/wardrobe.php';
require_once __DIR__ . '/body-drafts.php';
require_once __DIR__ . '/body-photos.php';
require_once __DIR__ . '/coach.php';
require_once __DIR__ . '/push.php';
require_once __DIR__ . '/help.php';
require_once __DIR__ . '/exercise-media.php';
require_once __DIR__ . '/onboarding.php';

require_once __DIR__ . '/personal-backup.php';
require_once __DIR__ . '/registration.php';
require_once __DIR__ . '/account-deletion.php';
require_once __DIR__ . '/account-admin.php';

const SESSION_SECONDS = 604800;

function respond(array $body, int $status = 200): void
{
    http_response_code($status);
    echo encodeJson($body);
}

function fail(string $error, int $status = 400): void
{
    respond(['error' => $error], $status);
}

function setSessionCookie(string $token, int $age): void
{
    setcookie('lift_session', $token, [
        'expires' => time() + $age, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict',
    ]);
}

function accountView(array $user, ?PDO $db=null): array
{
    return ['login' => $user['display_login'] ?? $user['login'], 'admin' => (bool) $user['admin'],
        'accountType' => $user['account_type'] ?? (!empty($user['admin']) ? 'super_admin' : 'athlete'),
        'active' => (bool) $user['active'], 'temporary' => (bool) $user['temporary'],
        'firstName' => $db===null?'':accountFirstName($db,$user['login'])];
}

function accountIdentityValid(array $user): bool
{
    $type=$user['account_type']??(!empty($user['admin'])?'super_admin':'athlete');
    return in_array($type,['athlete','club_admin','super_admin'],true)
        && (($type==='super_admin')===!empty($user['admin']));
}

function accountRouteAllowed(string $accountType,string $path): bool
{
    $adminOnlyRoutes=['/api/gym/floor-map/admin','/api/gym/promo/admin','/api/gym/promo/report','/api/accounts','/api/accounts/club-admin','/api/gym/staff/admin','/api/gym/access/admin',
        '/api/gym/qr/admin','/api/gym/qr/analytics/admin','/api/gym/instances/admin','/api/gym/admin',
        '/api/help/admin','/api/onboarding/report','/api/coach/admin','/api/body/photo-admin',
        '/api/achievements/settings','/api/templates/shared'];
    $clubAdminRoutes=['/api/gym/floor-map/admin','/api/gym/floor-map','/api/gym/equipment-location','/api/gym/promo/admin','/api/gym/promo/report','/api/state','/api/logout','/api/password','/api/gym/permissions','/api/gym/access/admin',
        '/api/gym/qr/admin','/api/gym/qr/analytics/admin','/api/gym/instances/admin','/api/gym/photo','/api/gym/admin'];
    $superAdminRoutes=['/api/gym/floor-map/admin','/api/gym/floor-map','/api/gym/equipment-location','/api/gym/promo/admin','/api/gym/promo/report','/api/state','/api/logout','/api/password','/api/accounts','/api/accounts/club-admin',
        '/api/gym/staff/admin','/api/gym/permissions','/api/gym/access/admin','/api/gym/qr/admin',
        '/api/gym/qr/analytics/admin','/api/gym/instances/admin','/api/gym','/api/gym/photo','/api/gym/admin',
        '/api/help','/api/help/admin','/api/onboarding/report','/api/coach/admin','/api/body/photo-admin',
        '/api/achievements/settings','/api/templates/shared','/api/exercise','/api/exercises/remove'];
    if($accountType==='athlete')return !in_array($path,$adminOnlyRoutes,true);
    if($accountType==='club_admin')return in_array($path,$clubAdminRoutes,true);
    if($accountType==='super_admin')return in_array($path,$superAdminRoutes,true)||$path==='/api/anatomy-extra/admin';
    return false;
}

function issueSession(PDO $db, array $user): void
{
    $token = bin2hex(random_bytes(32));
    query($db, 'INSERT INTO sessions VALUES (?,?,?,?)', hash('sha256', $token), $user['login'],
        nowMs() + SESSION_SECONDS * 1000, $user['generation']);
    setSessionCookie($token, SESSION_SECONDS);
    respond(['account' => accountView($user,$db)]);
}

function rateLimited(PDO $db, string $login, string $ip): bool
{
    $now = nowMs();
    return transaction($db, function () use ($db, $login, $ip, $now) {
        $sql = 'INSERT INTO login_attempts VALUES (?,?,1) ON DUPLICATE KEY UPDATE
            attempts=IF(expires<=?,1,attempts+1), expires=IF(expires<=?,?,expires)';
        $ipKey = 'ip:' . hash('sha256', $ip);
        $userKey = 'user:' . hash('sha256', $login);
        query($db, $sql, $ipKey, $now + 900000, $now, $now, $now + 900000);
        if ((int) query($db, 'SELECT attempts FROM login_attempts WHERE bucket=?', $ipKey)->fetchColumn() > 45) {
            return true;
        }
        query($db, $sql, $userKey, $now + 900000, $now, $now, $now + 900000);
        return (int) query($db, 'SELECT attempts FROM login_attempts WHERE bucket=?', $userKey)->fetchColumn() > 9;
    });
}

function logIn(PDO $db, stdClass $body): void
{
    $login = loginName($body->login ?? null);
    $password = $body->password ?? null;
    if (!validLogin($login) || !textWithin($password, 128)) {
        fail('Неверный логин или пароль.', 401);
        return;
    }
    if (rateLimited($db, $login, $_SERVER['REMOTE_ADDR'] ?? 'unknown')) {
        fail('Слишком много попыток. Попробуй через 15 минут.', 429);
        return;
    }
    $user = query($db, 'SELECT * FROM accounts WHERE login_key=? AND active=1', $login)->fetch();
    if (!$user && preg_match('/^[a-z0-9._-]+$/D', $login)) {
        $user = query($db, 'SELECT * FROM accounts WHERE login_key IS NULL AND login=? AND active=1', $login)->fetch();
    }
    $hash = $user['hash'] ?? '$2y$12$4Pqg2cMxaCNDYJuW3RaOwOMyTgBNDXjXoqK6EA3zF/CdhMRvFHkQO';
    if (!password_verify(passwordInput($password), $hash) || !$user) {
        fail('Неверный логин или пароль.', 401);
        return;
    }
    query($db, 'DELETE FROM login_attempts WHERE bucket=?', 'user:' . hash('sha256', $login));
    query($db, 'DELETE FROM login_attempts WHERE expires<=?', nowMs());
    query($db, 'DELETE FROM sessions WHERE expires<=?', nowMs());
    issueSession($db, $user);
}

function changePassword(PDO $db, array $user, stdClass $body): void
{
    $password = $body->password ?? null;
    $current = $body->current ?? null;
    if (!validPassword($password)) {
        fail('Пароль должен содержать от 8 до 128 символов.');
        return;
    }
    if (!$user['temporary'] && (!textWithin($current, 128) || !password_verify(passwordInput($current), $user['hash']))) {
        fail('Текущий пароль неверен.');
        return;
    }
    if (password_verify(passwordInput($password), $user['hash'])) {
        fail('Выбери пароль, отличный от текущего.');
        return;
    }
    $hash = makePasswordHash($password);
    $changed = transaction($db, function () use ($db, $user, $hash) {
        $updated = query($db, 'UPDATE accounts SET hash=?, temporary=0, generation=generation+1
            WHERE login=? AND generation=? AND active=1', $hash, $user['login'], $user['generation'])->rowCount();
        query($db, 'DELETE FROM sessions WHERE login=? AND generation=?', $user['login'], $user['generation']);
        return $updated;
    });
    if (!$changed) {
        fail('Пароль уже изменился. Войди снова.', 409);
        return;
    }
    if ($user['login'] === 'admin' && $user['temporary'] && is_file(__DIR__ . '/admin-first-login.txt')) {
        unlink(__DIR__ . '/admin-first-login.txt');
    }
    $user['temporary'] = 0;
    $user['generation']++;
    issueSession($db, $user);
}

function exerciseView(array $row): array
{
    return ['id' => $row['id'], 'name' => $row['name'], 'group' => $row['muscle'],
        'tracking' => $row['tracking'] ?? null, 'description' => $row['description'], 'muscleDetail' => isset($row['muscle_detail']) ? json_decode($row['muscle_detail'], true, flags: JSON_THROW_ON_ERROR) : null, 'personal' => $row['owner'] !== '',
        'archived' => (bool) $row['archived'], 'removed' => (int) $row['archived'] === 2, 'revision' => (int) $row['revision']];
}

function selectExercises(PDO $db, string $login): array
{
    return query($db, "SELECT * FROM exercises WHERE owner='' OR owner=? ORDER BY name", $login)->fetchAll();
}

function clubAdminState(PDO $db,array $user): void
{
    respond(['account'=>accountView($user,$db),'roleHome'=>true,
        'exercises'=>array_map('exerciseView',selectExercises($db,''))]);
}

function adminState(PDO $db,array $user): void
{
    [$catalog,$sharedRows,$settings]=transaction($db,fn()=>[
        selectExercises($db,''),
        query($db,'SELECT data,revision FROM shared_templates ORDER BY id')->fetchAll(),
        achievementSettings($db),
    ]);
    $sharedTemplates=[];
    foreach($sharedRows as $row){
        $data=json_decode($row['data'],true,flags:JSON_THROW_ON_ERROR);
        $data['revision']=(int)$row['revision'];
        $sharedTemplates[]=$data;
    }
    respond(['account'=>accountView($user,$db),'roleHome'=>true,
        'exercises'=>array_map('exerciseView',$catalog),
        'sharedTemplates'=>$sharedTemplates,'achievementSettings'=>$settings]);
}

function diaryState(PDO $db, array $user, ?array $actor=null): void
{
    $diary = ['workouts' => [], 'plans' => [], 'templates' => []];
    $usedIds = [];
    [$records, $catalog, $sharedRows, $planHistory, $settings] = transaction($db, fn () => [
        query($db, 'SELECT kind,data,revision FROM records WHERE owner=? AND deleted=0', $user['login'])->fetchAll(),
        selectExercises($db, $user['login']),
        query($db, 'SELECT data,revision FROM shared_templates ORDER BY id')->fetchAll(),
        achievementPlanHistory($db, $user['login']),
        achievementSettings($db),
    ]);
    $sharedTemplates = [];
    foreach ($records as $row) {
        $data = json_decode($row['data'], true, flags: JSON_THROW_ON_ERROR);
        $data['revision'] = (int) $row['revision'];
        $diary[COLLECTIONS[$row['kind']]][] = $data;
        foreach ($data['items'] as $item) {
            $usedIds[$item['id']] = true;
        }
    }
    foreach ($sharedRows as $row) {
        $data = json_decode($row['data'], true, flags: JSON_THROW_ON_ERROR);
        $data['revision'] = (int) $row['revision'];
        $sharedTemplates[] = $data;
        foreach ($data['items'] as $item) {
            $usedIds[$item['id']] = true;
        }
    }
    $exercises = [];
    foreach ($catalog as $row) {
        if ((int) $row['archived'] !== 2 || isset($usedIds[$row['id']])) {
            $exercises[] = exerciseView($row);
        }
    }
    respond(['account' => accountView($user,$db), 'diary' => $diary, 'exercises' => $exercises, 'sharedTemplates' => $sharedTemplates, 'achievementPlanHistory' => $planHistory, 'achievementSettings' => $settings, 'restSettings' => restSettings($db, ($actor??$user)['login']), 'overviewLayout' => $actor===null?overviewLayout($db,$user['login']):null, 'overviewConfig' => $actor===null?overviewConfig($db,$user['login']):null, 'bottomNavigation' => $actor===null?bottomNavigationConfig($db,$user['login']):null, 'characterSettings' => $actor===null?characterSettings($db,$user['login']):null, 'coachInfo'=>coachInfo($db,$actor??$user), 'actor'=>accountView($actor??$user,$db),'offlineOwner'=>$actor===null?$user['login']:null]);
}

function writeSharedTemplate(PDO $db, array $user, stdClass $body): void
{
    if (!$user['admin']) {
        fail('Недостаточно прав.', 403);
        return;
    }
    $revision = $body->revision ?? null;
    if ($revision !== null && (!is_int($revision) || $revision < 1)) {
        fail('Некорректная запись.');
        return;
    }
    $status = catalogTransaction($db, function () use ($db, $body, $revision) {
        $common = query($db, "SELECT id FROM exercises WHERE owner=''")->fetchAll(PDO::FETCH_COLUMN);
        $data = cleanRecord('template', $body->record ?? null, array_fill_keys($common, true));
        if ($data === null) {
            return 'invalid';
        }
        $changed = $revision === null
            ? query($db, 'INSERT INTO shared_templates (id,data) VALUES (?,?) ON DUPLICATE KEY UPDATE id=id',
                $data['id'], encodeJson($data))->rowCount()
            : query($db, 'UPDATE shared_templates SET data=?,revision=revision+1 WHERE id=? AND revision=?',
                encodeJson($data), $data['id'], $revision)->rowCount();
        return $changed ? 'ok' : 'conflict';
    });
    match ($status) {
        'ok' => respond(['ok' => true]),
        'invalid' => fail('Проверь поля шаблона и выбери упражнения из общего каталога.'),
        default => fail('Шаблон уже существует или изменился на другом устройстве.', 409),
    };
}

function writeRecord(PDO $db, array $user, stdClass $body, ?string $actor=null): void
{
    $kind = $body->kind ?? null;
    $record = $body->record ?? null;
    $revision = $body->revision ?? null;
    $login = $user['login'];
    if (isset($body->offlineOwner) && ($actor !== null || !is_string($body->offlineOwner) || $body->offlineOwner !== $login || $kind !== 'workout' || $revision !== null || ($body->remove ?? false))) {fail('Офлайн-запись принадлежит другому аккаунту.',403);return;}
    if (!is_string($kind) || !isset(COLLECTIONS[$kind])) {
        fail('Некорректный тип записи.');
        return;
    }
    if ($body->remove ?? false) {
        if (!uuid($record->id ?? null) || !is_int($revision) || $revision < 1) {
            fail('Некорректная запись.');
            return;
        }
        $removed = catalogTransaction($db, function () use ($db, $login, $kind, $record, $revision, $actor) {
            if($actor!==null&&!coachTarget($db,['login'=>$actor],$login,false,true))return -1;
            if ($kind === 'plan') achievementArchivePlan($db, $login, $record->id, $revision);
            $changed=query($db,
            'UPDATE records SET deleted=1, revision=revision+1 WHERE owner=? AND kind=? AND id=? AND revision=? AND deleted=0',
            $login, $kind, $record->id, $revision)->rowCount();
            if($changed)coachAudit($db,$actor,$login,$kind,$record->id,"delete");
            return $changed;
        });
        if($removed===-1){fail('Доступ отозван.',403);return;}
        if ($removed) {
            respond(['ok' => true]);
        } else {
            fail('Запись изменилась на другом устройстве.', 409);
        }
        return;
    }
    if ($revision !== null && (!is_int($revision) || $revision < 1)) {
        fail('Некорректная запись.');
        return;
    }
    $status = catalogTransaction($db, function () use ($db, $kind, $record, $login, $revision, $actor) {
        if($actor!==null&&!coachTarget($db,['login'=>$actor],$login,false,true))return 'forbidden';
        $data = cleanRecord($kind, $record, array_fill_keys(array_column(selectExercises($db, $login), 'id'), true));
        if ($data === null) {
            return 'invalid';
        }
        if (isset($data['planId']) && query($db, 'SELECT id FROM records WHERE owner=? AND occurrence_plan=? AND occurrence_date=? AND id<>?',
            $login, $data['planId'], $data['planDate'], $data['id'])->fetchColumn()) {
            return 'duplicate';
        }
        if($actor!==null){$data['coachAssigned']=true;}
        else {
            unset($data['coachNote']);
            $previousJson=query($db,'SELECT data FROM records WHERE owner=? AND kind=? AND id=? AND deleted=0',$login,$kind,$data['id'])->fetchColumn();
            if(!$previousJson&&isset($data['planId']))$previousJson=query($db,"SELECT data FROM records WHERE owner=? AND kind='plan' AND id=?",$login,$data['planId'])->fetchColumn();
            if($previousJson){$previous=json_decode($previousJson,true);foreach(['coachNote','coachAssigned'] as $key)if(isset($previous[$key]))$data[$key]=$previous[$key];}
        }
        $json = encodeJson($data);
        if ($revision !== null) {
            if ($kind === 'plan') achievementArchivePlan($db, $login, $data['id'], $revision);
            $changed=query($db, 'UPDATE records SET data=?,revision=revision+1 WHERE owner=? AND kind=? AND id=? AND revision=? AND deleted=0',
                $json, $login, $kind, $data['id'], $revision)->rowCount();
            if($changed)coachAudit($db,$actor,$login,$kind,$data['id'],'edit');
            return $changed?'ok':'conflict';
        }
        $existing = query($db, 'SELECT data,deleted FROM records WHERE owner=? AND kind=? AND id=?',
            $login, $kind, $data['id'])->fetch();
        if ($existing) {
            $previous = json_decode($existing['data'], true, flags: JSON_THROW_ON_ERROR);
            return !$existing['deleted'] && $previous == $data ? 'ok' : 'conflict';
        }
        query($db, 'INSERT INTO records (owner,kind,id,data) VALUES (?,?,?,?)', $login, $kind, $data['id'], $json);
        coachAudit($db,$actor,$login,$kind,$data['id'],'create');
        return 'created';
    });
    if($status==='created'&&$kind==='workout'&&$actor===null){
        require_once __DIR__.'/gym-qr-analytics.php';gymQrFirstWorkout($db,$user);
        onboardingObserve($db,$user,true);
    }
    match ($status) {
        'ok','created' => respond(['ok' => true]),
        'forbidden' => fail('Доступ отозван.',403),
        'invalid' => fail('Проверь поля записи.'),
        'duplicate' => fail('Эта тренировка уже отмечена выполненной.', 409),
        default => fail('Запись уже существует или изменилась на другом устройстве.', 409),
    };
}

function importRecords(PDO $db, array $user, stdClass $body): void
{
    $records = $body->records ?? null;
    if (!is_array($records) || $records === [] || count($records) > 40) {
        fail('Некорректная подборка записей.');
        return;
    }
    $count = catalogTransaction($db, function () use ($db, $records, $user) {
        $visible = array_fill_keys(array_column(selectExercises($db, $user['login']), 'id'), true);
        $batch = [];
        foreach ($records as $item) {
            $row = cleanRecord($item->kind ?? null, $item->record ?? null, $visible);
            if ($row === null) {
                return null;
            }
            $batch[] = [$item->kind, $row['id'], encodeJson($row)];
        }
        $imported = 0;
        foreach ($batch as $row) {
            $imported += query($db, 'INSERT INTO records (owner, kind, id, data) VALUES (?,?,?,?)
                ON DUPLICATE KEY UPDATE id=id', $user['login'], ...$row)->rowCount();
        }
        return $imported;
    });
    if ($count === null) {
        fail('В браузере найдена некорректная запись. Данные в браузере сохранены.');
        return;
    }
    respond(['imported' => $count]);
}

function writeExercise(PDO $db, array $user, stdClass $body): void
{
    $common = ($body->scope ?? '') === 'common';
    if ($common && !$user['admin']) {
        fail('Недостаточно прав.', 403);
        return;
    }
    $id = $body->id ?? null;
    $group = $body->group ?? null;
    $description = $body->description ?? null;
    $revision = $body->revision ?? null;
    if (!textWithin($body->name ?? null, 100) || !exerciseId($id) || !textWithin($group, 60) || trim($group) === ''
        || !textWithin($description, 600) || ($revision !== null && (!is_int($revision) || $revision < 1))) {
        fail('Укажи название и группу мышц.');
        return;
    }
    require_once __DIR__ . "/muscle-classification.php";
    try { $muscleDetail = property_exists($body, "muscleDetail") ? validateMuscleDetail($body->muscleDetail, trim($group)) : null; }
    catch (InvalidArgumentException $e) { fail($e->getMessage()); return; }
    $tracking = $body->tracking ?? null;
    if ($tracking !== null && !in_array($tracking, ["strength","reps","time","weightedTime","cardio","carry","timedReps"], true)) { fail("Неверный тип учёта."); return; }
    $name = exerciseDisplayName($body->name);
    $key = canonicalExercise($name);
    if ($key === '' || !textWithin($name, 100) || strlen($key) > 1200) {
        fail('Укажи название и группу мышц.');
        return;
    }
    $owner = $common ? '' : $user['login'];
    [$result, $suggested] = catalogTransaction($db, function () use ($db, $user, $common, $body, $owner, $id, $name, $key, $group, $description, $revision, $muscleDetail, $tracking) {
        $visible = [];
        foreach (selectExercises($db, $user['login']) as $row) {
            if (($common && $row['owner'] !== '') || ($row['owner'] === $owner && $row['id'] === $id)
                || (int) $row['archived'] === 2) {
                continue;
            }
            if ($row['canonical'] === $key) {
                return ['duplicate', $row];
            }
            $visible[] = $row;
        }
        if (!($body->allowSimilar ?? false) && ($match = similarExercise($name, $key, $visible)) !== null) {
            return ['similar', $match];
        }
        $changed = $revision !== null
            ? query($db, 'UPDATE exercises SET name=?,canonical=?,muscle_detail=IF(? IS NULL,IF(muscle=?,muscle_detail,NULL),?),muscle=?,description=?,tracking=COALESCE(?,tracking),archived=?,revision=revision+1
                WHERE owner=? AND id=? AND revision=? AND archived<2', $name, $key, $muscleDetail, trim($group), $muscleDetail, trim($group), trim($description), $tracking,
                (int) (bool) ($body->archived ?? false), $owner, $id, $revision)->rowCount()
            : query($db, 'INSERT INTO exercises (owner,id,name,canonical,muscle,description,muscle_detail,tracking) VALUES (?,?,?,?,?,?,?,?)
                ON DUPLICATE KEY UPDATE id=id', $owner, $id, $name, $key, trim($group), trim($description), $muscleDetail, $tracking)->rowCount();
        return [$changed ? 'ok' : 'conflict', null];
    });
    if ($result === 'ok') {
        respond(['id' => $id]);
    } elseif ($suggested !== null) {
        $duplicate = $result === 'duplicate';
        respond(['error' => $duplicate ? 'Это упражнение уже есть в каталоге.' : 'Есть похожее упражнение.',
            'duplicate' => $duplicate, 'exercise' => exerciseView($suggested)], 409);
    } else {
        fail('Упражнение уже изменилось. Обнови каталог и попробуй снова.', 409);
    }
}

function removeExercises(PDO $db, array $user, stdClass $body): void
{
    $scope = $body->scope ?? null;
    $ids = $body->ids ?? null;
    if (!in_array($scope, ['common', 'personal'], true) || !is_array($ids) || $ids === [] || count($ids) > 1000
        || count(array_filter($ids, 'exerciseId')) !== count($ids)) {
        fail('Выбери упражнения для удаления.');
        return;
    }
    if ($scope === 'common' && !$user['admin']) {
        fail('Недостаточно прав.', 403);
        return;
    }
    $owner = $scope === 'common' ? '' : $user['login'];
    $result = catalogTransaction($db, function () use ($db, $owner, $ids) {
        $ids = array_values(array_unique($ids));
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $selected = query($db, "SELECT id,canonical FROM exercises WHERE owner=? AND archived<2 AND id IN ($placeholders)",
            $owner, ...$ids)->fetchAll();
        $result = ['archived' => 0, 'removed' => 0];
        foreach ($selected as $row) {
            $referenced = query($db, "SELECT 1 FROM records WHERE deleted=0 AND (?='' OR owner=?)
                AND JSON_CONTAINS(data, JSON_OBJECT('id', CAST(? AS CHAR)), '$.items') LIMIT 1",
                $owner, $owner, $row['id'])->fetchColumn();
            if (!$referenced && $owner === '') {
                $referenced = query($db, "SELECT 1 FROM shared_templates
                    WHERE JSON_CONTAINS(data, JSON_OBJECT('id', CAST(? AS CHAR)), '$.items') LIMIT 1", $row['id'])->fetchColumn();
            }
            $archive = $referenced ? 1 : 2;
            query($db, 'UPDATE exercises SET archived=?,canonical=?,revision=revision+1 WHERE owner=? AND id=?',
                $archive, $referenced ? $row['canonical'] : chr(1) . $row['id'], $owner, $row['id']);
            $result[$referenced ? 'archived' : 'removed']++;
        }
        return $result;
    });
    respond($result);
}

function handleRequest(array $config): void
{
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if (!is_string($path) || !str_starts_with($path, '/api/')) {
        fail('Раздел недоступен.', 404);
        return;
    }
    if ($method !== 'POST' && $method !== 'GET') {
        fail('Метод недоступен.', 405);
        return;
    }
    if (str_starts_with($path,'/api/auth/yandex/')) {
        require_once __DIR__.'/yandex-login.php';
        if(yandexProbeEnabled($config,$_SERVER)&&in_array($path,['/api/auth/yandex/start','/api/auth/yandex/callback','/api/auth/yandex/result'],true)){
            yandexProbeEndpoint($config,$path);
        }else yandexLiveEndpoint($config,$path);
        return;
    }
    if(str_starts_with($path,'/api/auth/vk/')){
        require_once __DIR__.'/yandex-login.php';
        externalLiveEndpoint($config,$path,'vk');
        return;
    }
    $post = $method === 'POST';
    $body = new stdClass();
    if ($post) {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        if ($origin !== $config['origin'] || ($config['require_https'] ?? true) && ($_SERVER['HTTPS'] ?? '') !== 'on') {
            fail('Недопустимый источник запроса.', 403);
            return;
        }
        $requestLimit=$path==='/api/body/wardrobe'?131072:(in_array($path,['/api/body/measurement','/api/body/draft','/api/personal-backup'],true)?13000000:1500000);
        $raw = file_get_contents('php://input', false, null, 0, $requestLimit+1);
        if (strlen($raw) > $requestLimit) {
            fail('Запрос слишком большой.', 413);
            return;
        }
        $body = json_decode($raw);
        if (!$body instanceof stdClass) {
            fail('Некорректный запрос.');
            return;
        }
    }
    if ($path==='/api/gym/promo/qr-event') {
        if(($body->placement??null)!=='qr'){fail('Некорректное событие.',400);return;}
        require_once __DIR__.'/gym-promo.php';gymPromoEvent(connectDatabase($config),$post,$body);return;
    }
    if ($path==='/api/gym/qr/analytics/event') {
        require_once __DIR__.'/gym-qr-analytics.php';gymQrAnalyticsEndpoint(connectDatabase($config),$path,$post,$body,[],gymQrAnalyticsEnabled($config));return;
    }
    if (in_array($path,['/api/gym/qr/public','/api/gym/qr/photo'],true)) {
        require_once __DIR__.'/gym-qr-analytics.php';gymQrPublicEndpoint(connectDatabase($config),$path,$post,gymQrAnalyticsEnabled($config));return;
    }
    if ($path === '/api/gym/access/prepare') {
        require_once __DIR__.'/gym-club-access.php';
        gymClubAccessPrepareEndpoint(connectDatabase($config),$post,$body,gymAccessCodeKey($config));
        return;
    }
    if ($path === '/api/registration') {
        $docs=publicRegistrationDocuments($config);
        if (!$post) {
            respond($docs===null?['enabled'=>false]:['enabled'=>true,'documents'=>['version'=>$docs['version'],'revision'=>$docs['revision'],'paths'=>$docs['paths']]]);
            return;
        }
        if ($docs===null) {
            fail('Самостоятельная регистрация пока недоступна.', 403);
            return;
        }
        if (strlen($raw) > 4096) { fail('Запрос слишком большой.', 413); return; }
        $db=connectDatabase($config);
        $session=$_COOKIE['lift_session']??null;
        if(is_string($session)&&preg_match('/^[0-9a-f]{64}$/D',$session)
            &&query($db,'SELECT 1 FROM sessions s JOIN accounts a ON a.login=s.login AND a.generation=s.generation WHERE s.token=? AND s.expires>? AND a.active=1',hash('sha256',$session),nowMs())->fetchColumn()){
            fail('Сначала выйди из текущего аккаунта.',409);return;
        }
        query($db,'DELETE FROM login_attempts WHERE expires<=?',nowMs());
        $result=registerPublicAthlete($db,$body,$_SERVER['REMOTE_ADDR']??'unknown',$config);
        if($result['status']!==201){fail($result['error'],$result['status']);return;}
        if(($body->qrAnalyticsConsent??null)===true){require_once __DIR__.'/gym-qr-analytics.php';if(gymQrAnalyticsEnabled($config))gymQrCountRegistration($db,$body,$result['user']);}
        issueSession($db,$result['user']);
        return;
    }
    if ($path === '/api/login' && $post) {
        logIn(connectDatabase($config), $body);
        return;
    }
    $session = $_COOKIE['lift_session'] ?? null;
    if (!is_string($session) || !preg_match('/^[0-9a-f]{64}$/D', $session)) {
        fail('Войди в дневник.', 401);
        return;
    }
    $db = connectDatabase($config);
    $token = hash('sha256', $session);
    $user = query($db, 'SELECT a.* FROM sessions s JOIN accounts a ON a.login=s.login AND a.generation=s.generation
        WHERE s.token=? AND s.expires>? AND a.active=1', $token, nowMs())->fetch();
    if (!$user) {
        fail('Войди в дневник.', 401);
        return;
    }
    if(!accountIdentityValid($user)) {
        fail('Тип учётной записи настроен некорректно.',403);return;
    }
    $accountType=$user['account_type']??(!empty($user['admin'])?'super_admin':'athlete');
    if ($path === '/api/logout' && $post) {
        query($db, 'DELETE FROM sessions WHERE token=?', $token);
        setSessionCookie('', -3600);
        respond(['ok' => true]);
        return;
    }
    if ($path === '/api/password' && $post) {
        changePassword($db, $user, $body);
        return;
    }
    $targetId=$_GET['athlete']??null;
    if($targetId!==null){
        if(($user['account_type']??(!empty($user['admin'])?'super_admin':'athlete'))!=='athlete'){fail('Административная учётная запись не может открывать дневник спортсмена.',403);return;}
        if($user['temporary']){fail('Сначала смени временный пароль.',403);return;}
        if(!in_array($path,['/api/state','/api/body','/api/body/photo','/api/record','/api/exercise/media','/api/recovery/journal'],true)){fail('Действие недоступно для подопечного.',403);return;}
        $target=coachTarget($db,$user,$targetId,in_array($path,['/api/body','/api/body/photo'],true));
        if(!$target){fail('Нет разрешения на доступ к подопечному.',403);return;}
        if($path==='/api/recovery/journal'){
            if($post){fail('Дневник восстановления доступен тренеру только для чтения.',403);return;}
            require_once __DIR__.'/recovery-journal.php';
            $day=$_GET['day']??null;
            if(!validRecoveryJournalDay($day)){fail('Некорректная дата.');return;}
            respond(['journal'=>readRecoveryJournal($db,$target['login'],$day)]);return;
        }
        if($path==='/api/state'&&!$post){diaryState($db,$target,$user);return;}
        if($path==='/api/body'&&!$post){bodyState($db,$target,true);return;}
        if($path==='/api/body/photo'&&!$post){photoRead($db,$target,true);return;}
        if($path==='/api/exercise/media'&&$post){exerciseMedia($db,$target,$body,true);return;}
        if($path==='/api/record'&&$post){writeRecord($db,$target,$body,$user['login']);return;}
        fail('Действие недоступно.',403);return;
    }
    if ($path === '/api/state' && !$post) {
        if($accountType==='super_admin') { adminState($db,$user); return; }
        if($accountType==='club_admin') { clubAdminState($db,$user); return; }
        if($accountType!=='athlete') {
            fail('Тип учётной записи не поддерживается.',403);return;
        }
        if(!$user['temporary'])onboardingObserve($db,$user);
        $user['temporary'] ? respond(['account' => accountView($user)]) : diaryState($db, $user);
        return;
    }
    if ($user['temporary']) {
        fail('Сначала смени временный пароль.', 403);
        return;
    }
    if(!accountRouteAllowed($accountType,$path)) {
        fail('Эта функция недоступна для данного типа учётной записи.',403);return;
    }
    if ($path === '/api/accounts/club-admin' && $post) {
        if (empty($user['admin'])) { fail('Недостаточно прав.',403); return; }
        createClubAdminAccount($db,$user,$body);
        return;
    }
    if ($path === '/api/gym/access/activate') {
        require_once __DIR__.'/gym-club-access.php';
        gymClubAccessActivateEndpoint($db,$user,$post);
        return;
    }
    if ($path === '/api/gym/access/admin') {
        require_once __DIR__.'/gym-club-access.php';
        gymClubAccessAdminEndpoint($db,$user,$post,$body,gymAccessCodeKey($config));
        return;
    }
    if ($path === '/api/gym/staff/admin') {
        require_once __DIR__.'/gym-club-access.php';
        gymClubStaffAdminEndpoint($db,$user,$post,$body);
        return;
    }
    if ($path === '/api/gym/permissions' && !$post) {
        require_once __DIR__.'/gym-club-access.php';
        gymClubPermissionsEndpoint($db,$user);
        return;
    }
    if ($path === '/api/gym/access/mine') {
        require_once __DIR__.'/gym-club-access.php';
        gymClubAccessMineEndpoint($db,$user,$post);
        return;
    }
    if ($path === '/api/recovery/journal') {
        if ($accountType !== 'athlete') { fail('Недостаточно прав.',403); return; }
        require_once __DIR__.'/recovery-journal.php';
        $day = $post ? ($body->day ?? null) : ($_GET['day'] ?? null);
        if (!validRecoveryJournalDay($day)) { fail('Некорректная дата.'); return; }
        $owner = $user['login'];
        if (!$post) { respond(['journal'=>readRecoveryJournal($db,$owner,$day)]); return; }
        $revision = $body->revision ?? null;
        $action = $body->action ?? 'save';
        if (!is_int($revision) || $revision < 0 || $revision > 9007199254740991 || !in_array($action,['save','delete'],true)) { fail('Некорректная операция.'); return; }
        if ($action === 'delete') {
            if ($revision < 1) { fail('Некорректная ревизия.'); return; }
            $ok = deleteRecoveryJournal($db,$owner,$day,$revision);
        } else {
            if (cleanRecoveryJournal($body->data ?? null) === null) { fail('Проверь показатели дневника.'); return; }
            $ok = writeRecoveryJournal($db,$owner,$day,$body->data,$revision);
        }
        if (!$ok) { respond(['error'=>'Запись уже изменена.','journal'=>readRecoveryJournal($db,$owner,$day)],409); return; }
        respond(['journal'=>readRecoveryJournal($db,$owner,$day)]); return;
    }
    if ($path === '/api/privacy') { require_once __DIR__.'/privacy.php'; privacyEndpoint($db,$user,$post,$body,$config,$token); return; }
    if ($path === '/api/profile/name' && $post) { updateAccountFirstName($db,$user,$body); return; }
    if (str_starts_with($path,'/api/anatomy-extra/')) {
        require_once __DIR__ . '/anatomy-extra/api.php';
        anatomyExtra($db,$user,$path,$post,$body);
        return;
    }
    if ($path === '/api/generator/settings') {
        require_once __DIR__ . '/workout-generator.php';
        generatorPreferences($db,$user,$post,$body);
        return;
    }
    if ($path==='/api/gym/qr/activation') {
        require_once __DIR__.'/gym-qr-analytics.php';gymQrActivationEndpoint($db,$user,$post,$body);return;
    }
    if ($path==='/api/gym/promo/event') {
        require_once __DIR__.'/gym-promo.php';gymPromoEvent($db,$post,$body,$user);return;
    }
    if ($path==='/api/gym/promo/report') {
        require_once __DIR__.'/gym-promo.php';gymPromoReportEndpoint($db,$user,$post);return;
    }
    if ($path==='/api/gym/promo/admin') {
        require_once __DIR__.'/gym-promo.php';gymPromoAdminEndpoint($db,$user,$post,$body);return;
    }
    if ($path==='/api/gym/qr/analytics/admin') {
        require_once __DIR__.'/gym-qr-analytics.php';gymQrAnalyticsEndpoint($db,$path,$post,$body,$user,gymQrAnalyticsEnabled($config));return;
    }
    if ($path==='/api/gym/qr/admin') {
        require_once __DIR__.'/gym-qr.php';gymQrAdminEndpoint($db,$user,$post,$body);return;
    }
    if ($path==='/api/gym/floor-map/admin') {
        require_once __DIR__.'/gym-floor-map-endpoint.php';gymFloorMapAdminEndpoint($db,$user,$post,$body);return;
    }
    if (in_array($path,['/api/gym/floor-map','/api/gym/equipment-location'],true)) {
        require_once __DIR__.'/gym-floor-map-endpoint.php';gymFloorMapReadEndpoint($db,$user,$path,$post);return;
    }
    if ($path==='/api/gym/instances/admin') {
        require_once __DIR__.'/gym-instances.php';gymRegistryEndpoint($db,$user,$post,$body);return;
    }
    if (in_array($path,['/api/gym','/api/gym/photo','/api/gym/admin'],true)) {
        require_once __DIR__.'/gym.php';gymEndpoint($db,$user,$path,$post,$body);return;
    }
    match (true) {
        $path === '/api/onboarding/report' && !$post => onboardingReport($db,$user),
        $path === '/api/onboarding' => onboardingEndpoint($db,$user,$post,$body),
        $path === '/api/help' && !$post => helpCatalog($db,$user),
        $path === '/api/help/admin' && $user['admin'] => $post ? helpSave($db,$body) : helpCatalog($db,$user,true),
        $path === '/api/coach/admin' && $user['admin'] => $post ? coachAdmin($db,$body) : coachAdminState($db),
        $path === '/api/coach/consent' => $post ? coachConsent($db,$user,$body) : respond(coachConsentState($db,$user)),
        $path === '/api/coach/summary' && !$post => coachSummary($db,$user),
        $path === '/api/coach/batch' && $post => coachBatch($db,$user,$body),
        $path === '/api/coach/audit' && !$post => coachAuditState($db,$user),
        $path === '/api/body/photo-admin' && $user['admin'] => photoAdmin($db,$user,$post,$body),
        $path === '/api/body/photo-consent' && $post => photoConsent($db,$user,$body),
        $path === '/api/body/photo' && !$post => photoRead($db,$user),
        $path === '/api/body/draft' => bodyDraft($db,$user,$post,$body),
        $path === '/api/body' && !$post => bodyState($db,$user),
        $path === '/api/body/profile' && $post => bodySaveProfile($db,$user,$body),
        $path === '/api/body/avatar' && $post => bodySaveAvatar($db,$user,$body),
        $path === '/api/body/wardrobe' && $post => bodySaveWardrobe($db,$user,$body),
        $path === '/api/body/measurement' && $post => bodySaveMeasurement($db,$user,$body),
        $path === '/api/push/settings' => $post ? pushSave($db,$user,$body) : pushState($db,$user),
        $path === '/api/navigation/config' && $post => saveBottomNavigation($db,$user,$body),
        $path === '/api/overview/config' && $post => saveOverviewConfig($db,$user,$body),
        $path === '/api/overview/settings' && $post => saveOverviewLayout($db,$user,$body),
        $path === '/api/rest/settings' && $post => saveRestSettings($db, $user, $body),
        $path === '/api/character/settings' => $post ? saveCharacterSettings($db,$user,$body) : respond(['characterSettings'=>characterSettings($db,$user['login'])]),
        $path === '/api/record' && $post => writeRecord($db, $user, $body),
        $path === '/api/templates/shared' && $post => writeSharedTemplate($db, $user, $body),
        $path === '/api/personal-backup' => personalBackupEndpoint($db,$user,$post,$body),
        $path === '/api/import' && $post => importRecords($db, $user, $body),
        $path === '/api/exercise/media' && $post => exerciseMedia($db,$user,$body),
        $path === '/api/exercise' && $post => writeExercise($db, $user, $body),
        $path === '/api/exercises/remove' && $post => removeExercises($db, $user, $body),
        $path === '/api/achievements/settings' && $post && $user['admin'] => saveAchievementSettings($db, $body),
        $path === '/api/accounts' && $user['admin'] => $post ? accountAdmin($db, $body)
            : respond(['accounts' => array_map('accountView', query($db, 'SELECT login, display_login, admin, account_type, active, temporary FROM accounts WHERE account_type<>\'club_admin\' ORDER BY display_login')->fetchAll())]),
        default => fail('Раздел недоступен.', 404),
    };
}
