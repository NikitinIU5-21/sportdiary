<?php
declare(strict_types=1);

// Preserve the schedule of closed weeks before any change to a plan.
function achievementArchivePlan(PDO $db, string $owner, string $id, int $revision): void
{
    $row = query($db, "SELECT data FROM records WHERE owner=? AND kind='plan' AND id=? AND revision=? AND deleted=0 FOR UPDATE", $owner, $id, $revision)->fetch();
    if (!$row) return;
    $monday = (new DateTimeImmutable('now', new DateTimeZone('Europe/Moscow')))->modify('monday this week')->format('Y-m-d');
    query($db, 'INSERT INTO achievement_plan_history (owner,plan_id,revision,effective_until,data) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE revision=revision',
        $owner, $id, $revision, $monday, $row['data']);
}
function achievementPlanHistory(PDO $db, string $owner): array
{
    return array_map(static fn(array $row): array => [
        'plan' => json_decode($row['data'], true, flags: JSON_THROW_ON_ERROR),
        'until' => $row['effective_until'],
    ], query($db, 'SELECT data,effective_until FROM achievement_plan_history WHERE owner=? ORDER BY plan_id,revision', $owner)->fetchAll());
}

function achievementDefaults(): array
{
    return ['levels'=>[0,5,15,30,60,100], 'streak'=>[2,4,8,12], 'count'=>[10,25,50,100], 'strength'=>[1,3,5,10]];
}
function validAchievementThresholds(mixed $input): ?array
{
    if (!$input instanceof stdClass) return null;
    $result = [];
    foreach (achievementDefaults() as $key=>$defaults) {
        $values = $input->$key ?? null;
        if (!is_array($values) || count($values)!==count($defaults)) return null;
        $last = -1;
        foreach ($values as $i=>$value) {
            if (!is_int($value) || $value <= $last || $value > 1000000 || ($key==='levels' && $i===0 ? $value!==0 : $value<1)) return null;
            $last = $value;
        }
        $result[$key] = $values;
    }
    return $result;
}
function achievementSettings(PDO $db): array
{
    $row = query($db, 'SELECT thresholds,revision FROM achievement_settings WHERE id=1')->fetch();
    return $row ? ['thresholds'=>json_decode($row['thresholds'],true,flags:JSON_THROW_ON_ERROR),'revision'=>(int)$row['revision']] : ['thresholds'=>achievementDefaults(),'revision'=>0];
}
function saveAchievementSettings(PDO $db, stdClass $body): void
{
    $settings = validAchievementThresholds($body->thresholds ?? null);
    $revision = $body->revision ?? null;
    if ($settings===null || !is_int($revision) || $revision<0) {
        fail('Пороги должны быть целыми возрастающими числами; первый уровень — 0. Максимум 1 000 000.');
        return;
    }
    $ok = transaction($db, function () use ($db,$settings,$revision) {
        // Existing guard serializes initial settings creation as well.
        query($db, 'SELECT id FROM catalog_guard WHERE id=1 FOR UPDATE')->fetchColumn();
        if (achievementSettings($db)['revision']!==$revision) return false;
        query($db, 'INSERT INTO achievement_settings (id,thresholds,revision) VALUES (1,?,1) ON DUPLICATE KEY UPDATE thresholds=?,revision=revision+1', encodeJson($settings),encodeJson($settings));
        return true;
    });
    if (!$ok) { fail('Настройки изменены на другом устройстве. Обнови страницу.',409); return; }
    respond(['ok'=>true]);
}
