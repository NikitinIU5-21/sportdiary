<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
require_once __DIR__ . '/storage.php';

try {
    $db = connectDatabase(require __DIR__ . '/config.php');
    installSharedTemplates($db);
    fwrite(STDOUT, "Shared templates ready.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Shared template migration failed: ' . $error->getCode() . "\n");
    exit(1);
}
