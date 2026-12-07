<?php
declare(strict_types=1);

function defaultRestSettings(): array {
    return ['enabled'=>true,'mode'=>'timer','seconds'=>90,'auto'=>false,'sound'=>true,'vibration'=>false,'compact'=>true];
}
function cleanRestSettings(mixed $body): ?array {
    if (!$body instanceof stdClass) return null;
    $out = [];
    foreach (defaultRestSettings() as $key => $default) {
        $v = $body->$key ?? null;
        if (is_bool($default) && !is_bool($v)) return null;
        if ($key === 'mode' && !in_array($v,['timer','stopwatch'],true)) return null;
        if ($key === 'seconds' && (!is_int($v) || $v < 1 || $v > 3600)) return null;
        $out[$key] = $v;
    }
    return $out;
}
function restSettings(PDO $db, string $owner): array {
    $raw = query($db,'SELECT settings FROM rest_settings WHERE owner=?',$owner)->fetchColumn();
    return $raw === false ? defaultRestSettings() : (cleanRestSettings(json_decode($raw)) ?? defaultRestSettings());
}
function saveRestSettings(PDO $db,array $user,stdClass $body): void {
    $settings = cleanRestSettings($body);
    if ($settings === null) { fail('Проверь настройки таймера.'); return; }
    query($db,'INSERT INTO rest_settings (owner,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=?',
        $user['login'],encodeJson($settings),encodeJson($settings));
    respond(['restSettings'=>$settings]);
}
