<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
require_once __DIR__ . '/storage.php';

try {
    $config = require __DIR__ . '/config.php';
    $delivery = __DIR__ . '/admin-first-login.txt';
    umask(0077);
    $password = bin2hex(random_bytes(20));
    $credentials = "Логин: admin\nВременный пароль: " . $password . "\n";
    $file = fopen($delivery, 'x');
    if ($file === false) {
        throw new RuntimeException('The first-login file already exists or could not be created.');
    }
    try {
        $written = fwrite($file, $credentials);
        fclose($file);
        if ($written !== strlen($credentials)) {
            throw new RuntimeException('The first-login file could not be saved.');
        }
        setupDatabase(connectDatabase($config), $password);
    } catch (Throwable $error) {
        unlink($delivery);
        throw $error;
    }
    fwrite(STDOUT, "Database initialized. First login is stored outside the website root.\n");
} catch (Throwable $error) {
    $detail = $error instanceof PDOException ? $error->getCode() : $error->getMessage();
    fwrite(STDERR, 'Setup failed: ' . $detail . "\n");
    exit(1);
}
