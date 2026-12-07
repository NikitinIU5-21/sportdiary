<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';
require_once __DIR__ . '/achievements.php';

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

function accountView(array $user): array
{
    return ['login' => $user['login'], 'admin' => (bool) $user['admin'],
        'active' => (bool) $user['active'], 'temporary' => (bool) $user['temporary']];
}

function issueSession(PDO $db, array $user): void
{
    $token = bin2hex(random_bytes(32));
    query($db, 'INSERT INTO sessions VALUES (?,?,?,?)', hash('sha256', $token), $user['login'],
        nowMs() + SESSION_SECONDS * 1000, $user['generation']);
    setSessionCookie($token, SESSION_SECONDS);
    respond(['account' => accountView($user)]);
}

function rateLimited(PDO $db, string $login, string $ip): bool
{
    $now = nowMs();
    return transaction($db, function () use ($db, $login, $ip, $now) {
        $sql = 'INSERT INTO login_attempts VALUES (?,?,1) ON DUPLICATE KEY UPDATE
            attempts=IF(expires<=?,1,attempts+1), expires=IF(expires<=?,?,expires)';
        $ipKey = 'ip:' . hash('sha256', $ip);
        $userKey = 'user:' . $login;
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
    $user = query($db, 'SELECT * FROM accounts WHERE login=? AND active=1', $login)->fetch();
    $hash = $user['hash'] ?? '$2y$12$4Pqg2cMxaCNDYJuW3RaOwOMyTgBNDXjXoqK6EA3zF/CdhMRvFHkQO';
    if (!password_verify(passwordInput($password), $hash) || !$user) {
        fail('Неверный логин или пароль.', 401);
        return;
    }
    query($db, 'DELETE FROM login_attempts WHERE bucket=?', 'user:' . $login);
    query($db, 'DELETE FROM login_attempts WHERE expires<=?', nowMs());
    query($db, 'DELETE FROM sessions WHERE expires<=?', nowMs());
    issueSession($db, $user);
}

function changePassword(PDO $db, array $user, stdClass $body): void
{
    $password = $body->password ?? null;
    $current = $body->current ?? null;
    if (!validPassword($password)) {
        fail('Пароль должен содержать от 12 до 128 символов.');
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
        'description' => $row['description'], 'personal' => $row['owner'] !== '',
        'archived' => (bool) $row['archived'], 'removed' => (int) $row['archived'] === 2, 'revision' => (int) $row['revision']];
}

function selectExercises(PDO $db, string $login): array
{
    return query($db, "SELECT * FROM exercises WHERE owner='' OR owner=? ORDER BY name", $login)->fetchAll();
}

function diaryState(PDO $db, array $user): void
{
    $diary = ['workouts' => [], 'plans' => [], 'templates' => []];
    $usedIds = [];
    [$records, $catalog, $sharedRows, $planHistory] = transaction($db, fn () => [
        query($db, 'SELECT kind,data,revision FROM records WHERE owner=? AND deleted=0', $user['login'])->fetchAll(),
        selectExercises($db, $user['login']),
        query($db, 'SELECT data,revision FROM shared_templates ORDER BY id')->fetchAll(),
        achievementPlanHistory($db, $user['login']),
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
    respond(['account' => accountView($user), 'diary' => $diary, 'exercises' => $exercises, 'sharedTemplates' => $sharedTemplates, 'achievementPlanHistory' => $planHistory]);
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

function writeRecord(PDO $db, array $user, stdClass $body): void
{
    $kind = $body->kind ?? null;
    $record = $body->record ?? null;
    $revision = $body->revision ?? null;
    $login = $user['login'];
    if (!is_string($kind) || !isset(COLLECTIONS[$kind])) {
        fail('Некорректный тип записи.');
        return;
    }
    if ($body->remove ?? false) {
        if (!uuid($record->id ?? null) || !is_int($revision) || $revision < 1) {
            fail('Некорректная запись.');
            return;
        }
        $removed = catalogTransaction($db, function () use ($db, $login, $kind, $record, $revision) {
            if ($kind === 'plan') achievementArchivePlan($db, $login, $record->id, $revision);
            return query($db,
            'UPDATE records SET deleted=1, revision=revision+1 WHERE owner=? AND kind=? AND id=? AND revision=? AND deleted=0',
            $login, $kind, $record->id, $revision)->rowCount();
        });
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
    $status = catalogTransaction($db, function () use ($db, $kind, $record, $login, $revision) {
        $data = cleanRecord($kind, $record, array_fill_keys(array_column(selectExercises($db, $login), 'id'), true));
        if ($data === null) {
            return 'invalid';
        }
        if (isset($data['planId']) && query($db, 'SELECT id FROM records WHERE owner=? AND occurrence_plan=? AND occurrence_date=? AND id<>?',
            $login, $data['planId'], $data['planDate'], $data['id'])->fetchColumn()) {
            return 'duplicate';
        }
        $json = encodeJson($data);
        if ($revision !== null) {
            if ($kind === 'plan') achievementArchivePlan($db, $login, $data['id'], $revision);
            return query($db, 'UPDATE records SET data=?,revision=revision+1 WHERE owner=? AND kind=? AND id=? AND revision=? AND deleted=0',
                $json, $login, $kind, $data['id'], $revision)->rowCount() ? 'ok' : 'conflict';
        }
        $existing = query($db, 'SELECT data,deleted FROM records WHERE owner=? AND kind=? AND id=?',
            $login, $kind, $data['id'])->fetch();
        if ($existing) {
            $previous = json_decode($existing['data'], true, flags: JSON_THROW_ON_ERROR);
            return !$existing['deleted'] && $previous == $data ? 'ok' : 'conflict';
        }
        query($db, 'INSERT INTO records (owner,kind,id,data) VALUES (?,?,?,?)', $login, $kind, $data['id'], $json);
        return 'ok';
    });
    match ($status) {
        'ok' => respond(['ok' => true]),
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
    $name = exerciseDisplayName($body->name);
    $key = canonicalExercise($name);
    if ($key === '' || !textWithin($name, 100) || strlen($key) > 1200) {
        fail('Укажи название и группу мышц.');
        return;
    }
    $owner = $common ? '' : $user['login'];
    [$result, $suggested] = catalogTransaction($db, function () use ($db, $user, $common, $body, $owner, $id, $name, $key, $group, $description, $revision) {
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
            ? query($db, 'UPDATE exercises SET name=?,canonical=?,muscle=?,description=?,archived=?,revision=revision+1
                WHERE owner=? AND id=? AND revision=? AND archived<2', $name, $key, trim($group), trim($description),
                (int) (bool) ($body->archived ?? false), $owner, $id, $revision)->rowCount()
            : query($db, 'INSERT INTO exercises (owner,id,name,canonical,muscle,description) VALUES (?,?,?,?,?,?)
                ON DUPLICATE KEY UPDATE id=id', $owner, $id, $name, $key, trim($group), trim($description))->rowCount();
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

function accountAdmin(PDO $db, stdClass $body): void
{
    $login = loginName($body->login ?? null);
    $action = $body->action ?? null;
    if (!validLogin($login) || $login === 'admin') {
        fail('Логин должен содержать от 3 до 48 латинских букв, цифр, точек, дефисов или подчёркиваний.');
        return;
    }
    if (in_array($action, ['create', 'reset'], true)) {
        if (!validPassword($body->password ?? null)) {
            fail('Пароль должен содержать от 12 до 128 символов.');
            return;
        }
        $hash = makePasswordHash($body->password);
        if ($action === 'create') {
            if (query($db, 'INSERT INTO accounts (login, hash) VALUES (?,?) ON DUPLICATE KEY UPDATE login=login',
                $login, $hash)->rowCount()) {
                respond(['ok' => true]);
            } else {
                fail('Этот логин уже занят.', 409);
            }
            return;
        }
        transaction($db, function () use ($db, $login, $hash) {
            query($db, 'UPDATE accounts SET hash=?,temporary=1,generation=generation+1 WHERE login=? AND admin=0', $hash, $login);
            query($db, 'DELETE FROM sessions WHERE login=?', $login);
        });
    } elseif ($action === 'access' && is_bool($body->active ?? null)) {
        transaction($db, function () use ($db, $login, $body) {
            query($db, 'UPDATE accounts SET active=?,generation=generation+1 WHERE login=? AND admin=0', (int) $body->active, $login);
            query($db, 'DELETE FROM sessions WHERE login=?', $login);
        });
    } else {
        fail('Неизвестное действие.');
        return;
    }
    respond(['ok' => true]);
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
    $post = $method === 'POST';
    $body = new stdClass();
    if ($post) {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        if ($origin !== $config['origin'] || ($config['require_https'] ?? true) && ($_SERVER['HTTPS'] ?? '') !== 'on') {
            fail('Недопустимый источник запроса.', 403);
            return;
        }
        $raw = file_get_contents('php://input', false, null, 0, 1500001);
        if (strlen($raw) > 1500000) {
            fail('Запрос слишком большой.', 413);
            return;
        }
        $body = json_decode($raw);
        if (!$body instanceof stdClass) {
            fail('Некорректный запрос.');
            return;
        }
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
    if ($path === '/api/state' && !$post) {
        $user['temporary'] ? respond(['account' => accountView($user)]) : diaryState($db, $user);
        return;
    }
    if ($user['temporary']) {
        fail('Сначала смени временный пароль.', 403);
        return;
    }
    match (true) {
        $path === '/api/record' && $post => writeRecord($db, $user, $body),
        $path === '/api/templates/shared' && $post => writeSharedTemplate($db, $user, $body),
        $path === '/api/import' && $post => importRecords($db, $user, $body),
        $path === '/api/exercise' && $post => writeExercise($db, $user, $body),
        $path === '/api/exercises/remove' && $post => removeExercises($db, $user, $body),
        $path === '/api/accounts' && $user['admin'] => $post ? accountAdmin($db, $body)
            : respond(['accounts' => array_map('accountView', query($db, 'SELECT login, admin, active, temporary FROM accounts ORDER BY login')->fetchAll())]),
        default => fail('Раздел недоступен.', 404),
    };
}
