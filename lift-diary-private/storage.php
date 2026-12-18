<?php
declare(strict_types=1);

require_once __DIR__ . '/validation.php';

function connectDatabase(array $config): PDO
{
    return new PDO(
        'mysql:host=' . $config['db_host'] . ';port=' . ($config['db_port'] ?? 3306)
            . ';dbname=' . $config['db_name'] . ';charset=utf8mb4',
        $config['db_user'],
        $config['db_password'],
        [PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]
    );
}

function query(PDO $db, string $sql, mixed ...$values): PDOStatement
{
    $statement = $db->prepare($sql);
    $statement->execute($values);
    return $statement;
}

function transaction(PDO $db, callable $work): mixed
{
    $db->beginTransaction();
    try {
        $result = $work();
        $db->commit();
        return $result;
    } catch (Throwable $error) {
        $db->rollBack();
        throw $error;
    }
}

function catalogTransaction(PDO $db, callable $work): mixed
{
    // Serializes catalog edits with writes to records that reference exercise IDs.
    return transaction($db, function () use ($db, $work) {
        query($db, 'SELECT id FROM catalog_guard WHERE id=1 FOR UPDATE')->fetchColumn();
        return $work();
    });
}

function encodeJson(mixed $value): string
{
    return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function nowMs(): int
{
    return (int) (microtime(true) * 1000);
}

function passwordInput(string $password): string
{
    return hash('sha256', $password);
}

function makePasswordHash(string $password): string
{
    return password_hash(passwordInput($password), PASSWORD_DEFAULT);
}

function setupDatabase(PDO $db, string $adminPassword): void
{
    foreach (array_filter(array_map('trim', explode(';', file_get_contents(__DIR__ . '/schema.sql')))) as $sql) {
        $db->exec($sql);
    }
    $db->exec(file_get_contents(__DIR__ . '/shared-templates.sql'));
    require_once __DIR__.'/gym.php';gymInstall($db);
    transaction($db, function () use ($db, $adminPassword) {
        query($db, 'INSERT INTO catalog_guard (id) VALUES (1) ON DUPLICATE KEY UPDATE id=id');
        if (query($db, "SELECT 1 FROM accounts WHERE login='admin'")->fetchColumn()) {
            throw new RuntimeException('An admin account already exists.');
        }
        query($db, "INSERT INTO accounts (login, hash, admin, account_type, display_login, login_key) VALUES ('admin', ?, 1, 'super_admin', 'admin', 'admin')", makePasswordHash($adminPassword));
        $catalog = json_decode(file_get_contents(__DIR__ . '/catalog.json'), true, flags: JSON_THROW_ON_ERROR);
        foreach ($catalog as $item) {
            query($db, "INSERT INTO exercises (owner, id, name, canonical, muscle, description) VALUES ('',?,?,?,?,?)",
                $item['id'], $item['name'], canonicalExercise($item['name']), $item['group'], $item['description']);
        }
        seedSharedTemplates($db);
    });
}

function installSharedTemplates(PDO $db): void
{
    $db->exec(file_get_contents(__DIR__ . '/shared-templates.sql'));
    catalogTransaction($db, fn () => seedSharedTemplates($db));
}

function seedSharedTemplates(PDO $db): void
{
    $catalog = array_merge(
        json_decode(file_get_contents(__DIR__ . '/catalog.json'), true, flags: JSON_THROW_ON_ERROR),
        json_decode(file_get_contents(__DIR__ . '/catalog-expansion.json'), true, flags: JSON_THROW_ON_ERROR)
    );
    $templates = json_decode(file_get_contents(__DIR__ . '/shared-templates.json'), true, flags: JSON_THROW_ON_ERROR);
    $catalogById = array_column($catalog, null, 'id');
    $resolved = [];
    foreach ($templates as $template) {
        // Preserve administrator edits and do not resolve unused exercise references.
        if (query($db, 'SELECT 1 FROM shared_templates WHERE id=?', $template['id'])->fetchColumn()) {
            continue;
        }
        foreach ($template['items'] as &$item) {
            $id = $item['id'];
            if (!isset($resolved[$id])) {
                $exercise = $catalogById[$id] ?? throw new RuntimeException('Unknown shared template exercise.');

                $name = canonicalExercise($exercise['name']);
                query($db, "INSERT INTO exercises (owner,id,name,canonical,muscle,description) VALUES ('',?,?,?,?,?)
                    ON DUPLICATE KEY UPDATE id=id", $id, $exercise['name'], $name, $exercise['group'], $exercise['description']);
                $resolved[$id] = query($db, "SELECT id FROM exercises WHERE owner='' AND archived=0 AND (id=? OR canonical=?)
                    ORDER BY (id=?) DESC LIMIT 1", $id, $name, $id)->fetchColumn();
                if (!$resolved[$id]) {
                    throw new RuntimeException('An exercise for a shared template could not be resolved.');
                }
            }
            $item['id'] = $resolved[$id];
        }
        unset($item);
        if (count(array_unique(array_column($template['items'], 'id'))) !== count($template['items'])) {
            throw new RuntimeException('Duplicate exercise after shared template resolution.');
        }
        query($db, 'INSERT INTO shared_templates (id,data) VALUES (?,?) ON DUPLICATE KEY UPDATE id=id',
            $template['id'], encodeJson($template));
    }
}
