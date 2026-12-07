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
