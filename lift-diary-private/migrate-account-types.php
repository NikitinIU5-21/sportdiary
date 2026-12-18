<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors', '0');
require_once __DIR__ . '/storage.php';

if (($argc !== 2 && $argc !== 3) || !in_array($argv[1], ['--preview', '--apply'], true)) {
    fwrite(STDERR, "Usage: php migrate-account-types.php --preview|--apply [absolute config.php path]\n");
    exit(2);
}

function accountTypeSchema(PDO $db): array {
    $tables = query($db, "SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
        WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts'")->fetchAll(PDO::FETCH_KEY_PAIR);
    if (($tables['accounts'] ?? null) !== 'InnoDB') throw new RuntimeException('Accounts table missing or not InnoDB');
    $columns = query($db, "SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
        FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts'")
        ->fetchAll(PDO::FETCH_UNIQUE);
    foreach (['login','admin','active','temporary','generation'] as $required) {
        if (!isset($columns[$required])) throw new RuntimeException('Required account column missing');
    }
    if (isset($columns['account_type'])) {
        $type = strtolower((string)$columns['account_type']['COLUMN_TYPE']);
        if ($type !== "enum('athlete','club_admin','super_admin')" ||
            $columns['account_type']['IS_NULLABLE'] !== 'NO' ||
            $columns['account_type']['COLUMN_DEFAULT'] !== 'athlete') {
            throw new RuntimeException('Existing account_type column has an incompatible contract');
        }
    }
    return $columns;
}

try {
    $configPath = $argv[2] ?? __DIR__ . '/config.php';
    if (!is_file($configPath) || is_link($configPath)) throw new RuntimeException('Config file unavailable');
    $db = connectDatabase(require $configPath);
    $columns = accountTypeSchema($db);
    $hasType = isset($columns['account_type']);
    $counts = $hasType
        ? query($db, 'SELECT account_type,COUNT(*) AS total FROM accounts GROUP BY account_type ORDER BY account_type')->fetchAll()
        : query($db, "SELECT CASE WHEN admin=1 THEN 'super_admin' ELSE 'athlete' END AS account_type,
            COUNT(*) AS total FROM accounts GROUP BY admin ORDER BY admin")->fetchAll();
    $staff = query($db, "SELECT COUNT(*) AS assignments,
        COUNT(DISTINCT s.account_login) AS accounts,
        SUM(CASE WHEN a.admin=1 THEN 1 ELSE 0 END) AS super_admin_assignments
        FROM gym_club_staff s JOIN accounts a ON a.login=s.account_login
        WHERE s.revoked_at IS NULL")->fetch();
    $state = $hasType ? 'READY' : 'PENDING';
    echo "ACCOUNT_TYPE_SCHEMA_STATE={$state}\n";
    foreach ($counts as $row) echo "ACCOUNT_TYPE_".strtoupper($row['account_type'])."=".(int)$row['total']."\n";
    echo "ACTIVE_CLUB_STAFF_ASSIGNMENTS=".(int)$staff['assignments']."\n";
    echo "ACTIVE_CLUB_STAFF_ACCOUNTS=".(int)$staff['accounts']."\n";
    echo "SUPER_ADMIN_CLUB_ASSIGNMENTS=".(int)$staff['super_admin_assignments']."\n";
    if ($argv[1] === '--preview') { echo "ACCOUNT_TYPE_PREVIEW_OK\n"; exit(0); }

    if (!$hasType) {
        $db->exec("ALTER TABLE accounts ADD COLUMN account_type
            ENUM('athlete','club_admin','super_admin') NOT NULL DEFAULT 'athlete' AFTER admin");
    }
    // Preserve all existing identities and data. Only legacy super-admin flags are mapped.
    query($db, "UPDATE accounts SET account_type='super_admin' WHERE admin=1 AND account_type<>'super_admin'");
    query($db, "UPDATE accounts SET account_type='athlete' WHERE admin=0 AND account_type='super_admin'");
    $invalid = (int)query($db, "SELECT COUNT(*) FROM accounts
        WHERE (admin=1 AND account_type<>'super_admin')
           OR (admin=0 AND account_type='super_admin')")->fetchColumn();
    if ($invalid !== 0) throw new RuntimeException('Account type invariant failed');
    echo "ACCOUNT_TYPE_SCHEMA_READY\n";
} catch (Throwable $error) {
    fwrite(STDERR, "ACCOUNT_TYPE_MIGRATION_FAILED (inspect schema and rerun preview)\n");
    exit(1);
}
