<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/storage.php';

const RETENTION_BATCH_SIZE = 500;
const RETENTION_MAX_BATCHES = 20;

/**
 * Only rows with an application-defined expiry are eligible.
 * Identifiers are selected from this fixed allowlist, never from user input.
 */
function retentionExpiryColumn(string $table): string
{
    $columns = ['sessions' => 'expires', 'login_attempts' => 'expires', 'gym_qr_activation_pending' => 'expires'];
    if (!isset($columns[$table])) {
        throw new InvalidArgumentException('Unsupported retention table');
    }
    return $columns[$table];
}

function retentionCountExpiredTechnicalRows(PDO $db, string $table, int $cutoffMs): int
{
    if ($cutoffMs < 0) {
        throw new InvalidArgumentException('Invalid retention cutoff');
    }
    $column = retentionExpiryColumn($table);
    return (int) query($db, "SELECT COUNT(*) FROM {$table} WHERE {$column}<=?", $cutoffMs)->fetchColumn();
}

function retentionPreview(PDO $db, int $cutoffMs): array
{
    $result=[
        'sessions' => retentionCountExpiredTechnicalRows($db, 'sessions', $cutoffMs),
        'login_attempts' => retentionCountExpiredTechnicalRows($db, 'login_attempts', $cutoffMs),
    ];
    if(query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_activation_pending'")->fetchColumn())
        $result['gym_qr_activation_pending']=retentionCountExpiredTechnicalRows($db,'gym_qr_activation_pending',$cutoffMs);
    return $result;
}

/**
 * Delete at most 10,000 expired technical rows per invocation.
 * Each bounded statement commits independently; a later run safely resumes.
 */
function retentionDeleteExpiredTechnicalRows(PDO $db, string $table, int $cutoffMs): int
{
    $column = retentionExpiryColumn($table);
    if ($cutoffMs < 0) {
        throw new InvalidArgumentException('Invalid retention cutoff');
    }
    $deletedTotal = 0;
    for ($batch = 0; $batch < RETENTION_MAX_BATCHES; $batch++) {
        $deleted = query(
            $db,
            "DELETE FROM {$table} WHERE {$column}<=? LIMIT " . RETENTION_BATCH_SIZE,
            $cutoffMs
        )->rowCount();
        $deletedTotal += $deleted;
        if ($deleted < RETENTION_BATCH_SIZE) {
            break;
        }
    }
    return $deletedTotal;
}

function retentionRun(PDO $db, string $mode, int $cutoffMs): array
{
    if (!in_array($mode, ['--preview', '--apply'], true)) {
        throw new InvalidArgumentException('Use --preview or --apply');
    }
    $before = retentionPreview($db, $cutoffMs);
    $deleted=array_fill_keys(array_keys($before),0);
    if ($mode === '--apply') foreach(array_keys($before) as $table)
        $deleted[$table]=retentionDeleteExpiredTechnicalRows($db,$table,$cutoffMs);
    $remaining = retentionPreview($db, $cutoffMs);
    return ['before' => $before, 'deleted' => $deleted, 'remaining' => $remaining];
}

function retentionCliMain(array $argv): int
{
    if (count($argv) > 2) {
        throw new InvalidArgumentException('Use --preview or --apply');
    }
    $mode = $argv[1] ?? '--preview';
    if (!in_array($mode, ['--preview', '--apply'], true)) {
        throw new InvalidArgumentException('Use --preview or --apply');
    }

    $lockPath = __DIR__ . '/.maintenance-cron.lock';
    if (is_link($lockPath)) {
        throw new RuntimeException('Unsafe maintenance lock');
    }
    $lock = fopen($lockPath, 'c');
    if ($lock === false || !chmod($lockPath, 0600)) {
        if (is_resource($lock)) {
            fclose($lock);
        }
        throw new RuntimeException('Maintenance lock unavailable');
    }
    if (!flock($lock, LOCK_EX | LOCK_NB)) {
        fclose($lock);
        echo "RETENTION_ALREADY_RUNNING\n";
        return 0;
    }

    try {
        $configPath = __DIR__ . '/config.php';
        if (!is_file($configPath) || is_link($configPath)) {
            throw new RuntimeException('Server configuration unavailable');
        }
        $config = require $configPath;
        if (!is_array($config)) {
            throw new RuntimeException('Server configuration unavailable');
        }
        $db = connectDatabase($config);
        $result = retentionRun($db, $mode, nowMs());
        echo 'RETENTION_MODE=' . ($mode === '--apply' ? 'apply' : 'preview') . "\n";
        foreach (array_keys($result['before']) as $table) {
            echo 'RETENTION_EXPIRED_' . strtoupper($table) . '=' . $result['before'][$table] . "\n";
            if ($mode === '--apply') {
                echo 'RETENTION_DELETED_' . strtoupper($table) . '=' . $result['deleted'][$table] . "\n";
                echo 'RETENTION_REMAINING_' . strtoupper($table) . '=' . $result['remaining'][$table] . "\n";
            }
        }
        echo $mode === '--apply' ? "RETENTION_APPLY_OK\n" : "RETENTION_PREVIEW_ONLY\n";
        return 0;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    try {
        exit(retentionCliMain($argv));
    } catch (Throwable $error) {
        fwrite(STDERR, 'RETENTION_CLEANUP_FAILED: ' . $error::class . "\n");
        exit(1);
    }
}
