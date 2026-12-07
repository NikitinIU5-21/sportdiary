<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

try {
    $private = dirname(__DIR__, 2) . '/lift-diary-private';
    require_once $private . '/api.php';
    $config = require $private . '/config.php';
    handleRequest($config);
} catch (Throwable $error) {
    error_log('Lift Diary API: ' . $error::class . ' ' . $error->getCode());
    http_response_code(500);
    echo '{"error":"Не удалось выполнить запрос. Попробуй ещё раз."}';
}
