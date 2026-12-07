<?php
declare(strict_types=1);

return [
    'db_host' => getenv('LIFT_DB_HOST') ?: 'localhost',
    'db_name' => getenv('LIFT_DB_NAME') ?: '',
    'db_user' => getenv('LIFT_DB_USER') ?: '',
    'db_password' => getenv('LIFT_DB_PASSWORD') ?: '',
    'origin' => getenv('LIFT_ORIGIN') ?: 'https://mysportdairy.ru',
];
