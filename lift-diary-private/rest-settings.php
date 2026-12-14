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


// A versioned, allow-listed list; empty means intentionally no widgets.
function defaultOverviewLayout(): array {
    return ['week','next','last','calendar','body','quick','achievements'];
}
function cleanOverviewLayout(mixed $value): ?array {
    if (!is_array($value) || !array_is_list($value) || count($value)>count(defaultOverviewLayout())) return null;
    $seen=[];
    foreach ($value as $id) {
        if (!is_string($id) || !in_array($id,defaultOverviewLayout(),true) || isset($seen[$id])) return null;
        $seen[$id]=true;
    }
    return $value;
}
function overviewLayout(PDO $db,string $owner): array {
    $raw=query($db,'SELECT settings FROM rest_settings WHERE owner=?',$owner)->fetchColumn();
    $settings=$raw===false?null:json_decode($raw);
    return cleanOverviewLayout($settings->overviewV1??null)??defaultOverviewLayout();
}
function saveOverviewLayout(PDO $db,array $user,stdClass $body): void {
    $items=cleanOverviewLayout($body->items??null);
    $base=cleanOverviewLayout($body->base??null);
    if ($items===null || $base===null || ($body->owner??null)!==$user['login']) { fail('Проверь настройки обзора.'); return; }
    $owner=$user['login'];
    $result=transaction($db,function() use($db,$owner,$base,$items) {
        query($db,'INSERT INTO rest_settings (owner,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=settings',$owner,encodeJson(defaultRestSettings()));
        $raw=query($db,'SELECT settings FROM rest_settings WHERE owner=? FOR UPDATE',$owner)->fetchColumn();
        $settings=json_decode($raw);
        $current=cleanOverviewLayout($settings->overviewV1??null)??defaultOverviewLayout();
        if ($current!==$base && $current!==$items) return ['conflict'=>true,'items'=>$current];
        query($db,'UPDATE rest_settings SET settings=JSON_MERGE_PATCH(settings,?) WHERE owner=?',encodeJson(['overviewV1'=>$items]),$owner);
        return ['conflict'=>false,'items'=>$items];
    });
    if ($result['conflict']) { respond(['error'=>'Обзор уже изменён на другом устройстве. Отмени редактирование и обнови страницу.','overviewLayout'=>$result['items']],409); return; }
    respond(['overviewLayout'=>$result['items']]);
}

function overviewWidgetTypes(): array {
    return [...defaultOverviewLayout(),'count','sets','volume','time'];
}
function overviewWidgetSizes(string $type): array {
    return in_array($type,['count','sets','volume','time'],true)?['compact','wide']:['wide'];
}
function overviewWidget(string $type): array {
    return ['id'=>$type,'type'=>$type,'size'=>overviewWidgetSizes($type)[0],'settings'=>(object)[]];
}
function cleanOverviewConfig(mixed $value): ?array {
    if (!is_array($value)||!array_is_list($value)||count($value)>count(overviewWidgetTypes())) return null;
    $seen=[];$out=[];
    foreach ($value as $row) {
        if (is_string($row)&&in_array($row,defaultOverviewLayout(),true)) $row=(object)overviewWidget($row);
        if (!$row instanceof stdClass||!is_string($row->type??null)||!in_array($row->type,overviewWidgetTypes(),true)||($row->id??null)!==$row->type||isset($seen[$row->id])||!in_array($row->size??null,overviewWidgetSizes($row->type),true)||!($row->settings??null) instanceof stdClass||count(get_object_vars($row->settings))!==0) return null;
        $seen[$row->id]=true;
        $out[]=['id'=>$row->id,'type'=>$row->type,'size'=>$row->size,'settings'=>(object)[]];
    }
    return $out;
}
function overviewConfigFromSettings(mixed $settings): array {
    return cleanOverviewConfig($settings->overviewV2??null)??cleanOverviewConfig($settings->overviewV1??null)??array_map('overviewWidget',defaultOverviewLayout());
}
function overviewConfig(PDO $db,string $owner): array {
    $raw=query($db,'SELECT settings FROM rest_settings WHERE owner=?',$owner)->fetchColumn();
    return overviewConfigFromSettings($raw===false?null:json_decode($raw));
}
function saveOverviewConfig(PDO $db,array $user,stdClass $body): void {
    $items=cleanOverviewConfig($body->items??null);$base=cleanOverviewConfig($body->base??null);
    if ($items===null||$base===null||($body->owner??null)!==$user['login']) { fail('Проверь настройки обзора.'); return; }
    $owner=$user['login'];
    $result=transaction($db,function() use($db,$owner,$base,$items) {
        query($db,'INSERT INTO rest_settings (owner,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=settings',$owner,encodeJson(defaultRestSettings()));
        $raw=query($db,'SELECT settings FROM rest_settings WHERE owner=? FOR UPDATE',$owner)->fetchColumn();
        $current=overviewConfigFromSettings(json_decode($raw));
        if (encodeJson($current)!==encodeJson($base)&&encodeJson($current)!==encodeJson($items)) return ['conflict'=>true,'items'=>$current];
        $legacy=array_values(array_filter(array_column($items,'type'),fn($id)=>in_array($id,defaultOverviewLayout(),true)));
        query($db,'UPDATE rest_settings SET settings=JSON_MERGE_PATCH(settings,?) WHERE owner=?',encodeJson(['overviewV2'=>$items,'overviewV1'=>$legacy]),$owner);
        return ['conflict'=>false,'items'=>$items];
    });
    if ($result['conflict']) { respond(['error'=>'Обзор уже изменён на другом устройстве. Отмени редактирование и обнови страницу.','overviewConfig'=>$result['items']],409); return; }
    respond(['overviewConfig'=>$result['items']]);
}
