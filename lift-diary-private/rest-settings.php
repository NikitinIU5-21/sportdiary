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
    query($db,'INSERT INTO rest_settings (owner,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=JSON_MERGE_PATCH(settings,?)',
        $user['login'],encodeJson($settings),encodeJson($settings));
    respond(['restSettings'=>$settings]);
}

function cleanCharacterSettings(mixed $body): ?array {
    if (!$body instanceof stdClass) return null;
    $name = $body->name ?? null;
    if (!is_string($name) || !preg_match('//u',$name) || preg_match('/[\x00-\x1f\x7f]/u',$name)) return null;
    $name = trim($name);
    if ($name === '') $name = 'Подходыч';
    if (preg_match_all('/./us',$name) > 30) return null;
    $out = ['name'=>$name];
    foreach (['enabled','speech','hideOnInput'] as $key) {
        if (!is_bool($body->$key ?? null)) return null;
        $out[$key] = $body->$key;
    }
    foreach (['hero'=>[0,5],'outfit'=>[0,6],'size'=>[50,150]] as $key=>[$lo,$hi]) {
        $v = $body->$key ?? null;
        if (!is_int($v) || $v < $lo || $v > $hi) return null;
        // Legacy IDs 3–5 remain readable and accepted from older clients.
        // They are normalized to the default athlete, never displayed as retired heroes.
        $out[$key] = $key === 'hero' && $v > 2 ? 2 : $v;
    }
    foreach (['frequency'=>['rare','normal','often','events'],'behavior'=>['calm','lively','funny']] as $key=>$values) {
        if (!in_array($body->$key ?? null,$values,true)) return null;
        $out[$key] = $body->$key;
    }
    return $out;
}
function characterSettings(PDO $db,string $owner): ?array {
    $raw = query($db,'SELECT settings FROM rest_settings WHERE owner=?',$owner)->fetchColumn();
    $data = $raw === false ? null : json_decode($raw);
    return cleanCharacterSettings($data->character ?? null);
}
function saveCharacterSettings(PDO $db,array $user,stdClass $body): void {
    $settings = cleanCharacterSettings($body);
    if ($settings === null) { fail('Проверь имя и параметры персонажа.'); return; }
    $patch = ['character'=>$settings];
    // Merge atomically into the existing row. Concurrent timer and character changes preserve each other.
    query($db,'INSERT INTO rest_settings (owner,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=JSON_MERGE_PATCH(settings,?)',
        $user['login'],encodeJson(defaultRestSettings()+$patch),encodeJson($patch));
    respond(['characterSettings'=>$settings]);
}
