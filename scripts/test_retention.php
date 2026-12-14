<?php
declare(strict_types=1);

require __DIR__ . '/../lift-diary-private/maintenance-cron.php';

function retentionCheck(bool $ok, string $message): void
{
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

$db = new PDO(
    'mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4',
    'lift_fixture',
    'fixture-only-password',
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
);

$owner = 'retention-fixture';
$bucketPrefix = 'retention-fixture:';
$day = '2020-01-02';
$recordId = '5b00a100-0000-4000-8000-000000000099';
$legacyMaxDays = (int) query($db, 'SELECT max_days FROM body_photo_settings WHERE id=1')->fetchColumn();

try {
    query($db, 'DELETE FROM sessions WHERE login=?', $owner);
    query($db, 'DELETE FROM records WHERE owner=?', $owner);
    query($db, 'DELETE FROM body_drafts WHERE owner=?', $owner);
    query($db, 'DELETE FROM body_measurements WHERE owner=?', $owner);
    query($db, 'DELETE FROM login_attempts WHERE bucket LIKE ?', $bucketPrefix . '%');
    query($db, 'DELETE FROM accounts WHERE login=?', $owner);

    query($db, 'INSERT INTO accounts(login,hash,temporary) VALUES(?,?,0)', $owner, 'synthetic-only');
    $now = nowMs();

    for ($i = 0; $i < 501; $i++) {
        $token = hash('sha256', 'retention-session-' . $i);
        query($db, 'INSERT INTO sessions(token,login,expires,generation) VALUES(?,?,?,0)', $token, $owner, $now - 1000);
        $bucket = $bucketPrefix . str_pad((string) $i, 4, '0', STR_PAD_LEFT);
        query($db, 'INSERT INTO login_attempts(bucket,expires,attempts) VALUES(?,?,1)', $bucket, $now - 1000);
    }

    $futureToken = hash('sha256', 'retention-session-future');
    query($db, 'INSERT INTO sessions(token,login,expires,generation) VALUES(?,?,?,0)', $futureToken, $owner, $now + 60000);
    query($db, 'INSERT INTO login_attempts(bucket,expires,attempts) VALUES(?,?,1)', $bucketPrefix . 'future', $now + 60000);

    query($db, 'UPDATE body_photo_settings SET max_days=52 WHERE id=1');
    query($db, 'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)', $owner, $day, encodeJson(['weight' => 80]));
    $photo = str_repeat('synthetic-photo-byte', 2);
    query($db, 'INSERT INTO body_photos(owner,day,pose,content,bytes) VALUES(?,?,?,?,?)', $owner, $day, 'front', $photo, strlen($photo));
    query($db, 'INSERT INTO body_drafts(owner,day,revision,data,photo_data,photo_epoch,updated) VALUES(?,?,1,?,?,1,?)',
        $owner, $day, encodeJson(['values' => ['weight' => '80']]), encodeJson(['front' => base64_encode($photo)]), '2020-01-02 00:00:00');
    query($db, 'INSERT INTO records(owner,kind,id,data,deleted) VALUES(?,?,?,?,1)',
        $owner, 'workout', $recordId, encodeJson(['id' => $recordId, 'name' => 'Old deleted workout', 'date' => $day, 'items' => []]));

    $preview = retentionRun($db, '--preview', $now);
    retentionCheck($preview['before']['sessions'] >= 501, 'Preview missed expired sessions');
    retentionCheck($preview['before']['login_attempts'] >= 501, 'Preview missed expired attempt buckets');
    retentionCheck($preview['deleted']['sessions'] === 0 && $preview['deleted']['login_attempts'] === 0, 'Preview deleted data');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM sessions WHERE login=?', $owner)->fetchColumn() === 502, 'Preview changed sessions');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM body_photos WHERE owner=?', $owner)->fetchColumn() === 1, 'Preview changed photos');

    $applied = retentionRun($db, '--apply', $now);
    retentionCheck($applied['deleted']['sessions'] >= 501, 'Expired sessions were not cleaned in batches');
    retentionCheck($applied['deleted']['login_attempts'] >= 501, 'Expired attempt buckets were not cleaned in batches');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM sessions WHERE login=? AND expires<=?', $owner, $now)->fetchColumn() === 0, 'Expired sessions remain');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM sessions WHERE login=? AND expires>?', $owner, $now)->fetchColumn() === 1, 'Future session was deleted');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM login_attempts WHERE bucket LIKE ? AND expires<=?', $bucketPrefix . '%', $now)->fetchColumn() === 0, 'Expired attempt buckets remain');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM login_attempts WHERE bucket=? AND expires>?', $bucketPrefix . 'future', $now)->fetchColumn() === 1, 'Future attempt bucket was deleted');

    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM body_photos WHERE owner=? AND day=?', $owner, $day)->fetchColumn() === 1, 'Manual-retention photo was deleted');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM body_drafts WHERE owner=? AND day=? AND photo_data IS NOT NULL', $owner, $day)->fetchColumn() === 1, 'Draft photo was deleted');
    retentionCheck((int) query($db, 'SELECT COUNT(*) FROM records WHERE owner=? AND id=? AND deleted=1', $owner, $recordId)->fetchColumn() === 1, 'Soft-deleted workout was physically purged');

    $again = retentionRun($db, '--apply', $now);
    retentionCheck($again['deleted']['sessions'] === 0 && $again['deleted']['login_attempts'] === 0, 'Cleanup is not idempotent');
    try {
        retentionDeleteExpiredTechnicalRows($db, 'body_photos', $now);
        throw new RuntimeException('Photo table unexpectedly accepted by cleanup allowlist');
    } catch (InvalidArgumentException $expected) {
    }

    echo "RETENTION_PREVIEW_BATCHED_CLEANUP_MANUAL_PHOTOS_AND_IDEMPOTENCY_OK\n";
} finally {
    query($db, 'DELETE FROM sessions WHERE login=?', $owner);
    query($db, 'DELETE FROM records WHERE owner=?', $owner);
    query($db, 'DELETE FROM body_drafts WHERE owner=?', $owner);
    query($db, 'DELETE FROM body_measurements WHERE owner=?', $owner);
    query($db, 'DELETE FROM login_attempts WHERE bucket LIKE ?', $bucketPrefix . '%');
    query($db, 'DELETE FROM accounts WHERE login=?', $owner);
    query($db, 'UPDATE body_photo_settings SET max_days=? WHERE id=1', $legacyMaxDays);
}
