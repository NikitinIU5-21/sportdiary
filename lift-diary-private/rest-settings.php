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
    return [...defaultOverviewLayout(),'count','sets','volume','time','exercise','measurement'];
}
function overviewWidgetSizes(string $type): array {
    return in_array($type,['count','sets','volume','time'],true)?['compact','wide']:(in_array($type,['exercise','measurement'],true)?['wide','expanded']:['wide']);
}
function overviewWidget(string $type): array {
    return ['id'=>$type,'type'=>$type,'size'=>overviewWidgetSizes($type)[0],'settings'=>(object)overviewWidgetDefaults($type)];
}

function overviewWidgetDefaults(string $type): array {
    if (in_array($type,['count','sets','volume','time'],true)) return ['period'=>'week'];
    if ($type==='exercise') return ['period'=>'30','exerciseId'=>'','metric'=>'weight'];
    if ($type==='measurement') return ['period'=>'30','field'=>'weight'];
    return [];
}
function cleanOverviewWidgetSettings(string $type,mixed $raw): ?object {
    if (!$raw instanceof stdClass) return null;
    $defaults=overviewWidgetDefaults($type);
    if (array_diff_key(get_object_vars($raw),$defaults)) return null;
    $s=array_replace($defaults,get_object_vars($raw));
    if (array_key_exists('period',$s)&&!in_array($s['period'],['week','7','30','90','365'],true)) return null;
    if ($type==='exercise'&&(!is_string($s['exerciseId'])||preg_match('/^(?:[a-z0-9-]{1,100})?$/D',$s['exerciseId'])!==1||!in_array($s['metric'],['weight','volume','reps','seconds','meters','difficulty'],true))) return null;
    if ($type==='measurement'&&!in_array($s['field'],['weight','neck','shoulderWidth','shoulders','chest','waist','abdomen','hips','bicepsL','bicepsR','forearmL','forearmR','thighL','thighR','calfL','calfR','fat','muscle'],true)) return null;
    return (object)$s;
}
function cleanOverviewConfig(mixed $value): ?array {
    if (!is_array($value)||!array_is_list($value)||count($value)>24) return null;
    $seen=[];$out=[];
    foreach ($value as $row) {
        if (is_string($row)&&in_array($row,defaultOverviewLayout(),true)) $row=(object)overviewWidget($row);
        if (!$row instanceof stdClass||!is_string($row->type??null)||!in_array($row->type,overviewWidgetTypes(),true)||!is_string($row->id??null)||isset($seen[$row->id])||!in_array($row->size??null,overviewWidgetSizes($row->type),true)) return null;
        $repeatable=in_array($row->type,['exercise','measurement'],true);
        if ($repeatable?preg_match('/^'.$row->type.'-(?:[1-9]|1[0-9]|2[0-4])$/D',$row->id)!==1:$row->id!==$row->type) return null;
        $settings=cleanOverviewWidgetSettings($row->type,$row->settings??null);
        if ($settings===null) return null;
        $seen[$row->id]=true;
        $out[]=['id'=>$row->id,'type'=>$row->type,'size'=>$row->size,'settings'=>$settings];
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

function defaultBottomNavigation(): array { return ['overview','plan','progress']; }
function cleanBottomNavigation(mixed $value): ?array {
    if (!is_array($value)||!array_is_list($value)||count($value)<1||count($value)>3) return null;
    $allowed=['overview','plan','progress','history','achievements','templates','generator','catalog','gym','body','anatomy','settings','help'];
    $seen=[];
    foreach ($value as $id) {
        if (!is_string($id)||!in_array($id,$allowed,true)||isset($seen[$id])) return null;
        $seen[$id]=true;
    }
    return $value;
}
function bottomNavigationConfig(PDO $db,string $owner): array {
    $raw=query($db,'SELECT settings FROM rest_settings WHERE owner=?',$owner)->fetchColumn();
    $settings=$raw===false?null:json_decode($raw);
    return cleanBottomNavigation($settings->bottomNavV1??null)??defaultBottomNavigation();
}
function saveBottomNavigation(PDO $db,array $user,stdClass $body): void {
    $items=cleanBottomNavigation($body->items??null);$base=cleanBottomNavigation($body->base??null);
    if ($items===null||$base===null||($body->owner??null)!==$user['login']) { fail('Проверь настройки нижней панели.');return; }
    $owner=$user['login'];
    $result=transaction($db,function() use($db,$owner,$base,$items) {
        query($db,'INSERT INTO rest_settings (owner,settings) VALUES (?,?) ON DUPLICATE KEY UPDATE settings=settings',$owner,encodeJson(defaultRestSettings()));
        $raw=query($db,'SELECT settings FROM rest_settings WHERE owner=? FOR UPDATE',$owner)->fetchColumn();
        $settings=json_decode($raw);$current=cleanBottomNavigation($settings->bottomNavV1??null)??defaultBottomNavigation();
        if ($current!==$base&&$current!==$items) return ['conflict'=>true,'items'=>$current];
        query($db,'UPDATE rest_settings SET settings=JSON_MERGE_PATCH(settings,?) WHERE owner=?',encodeJson(['bottomNavV1'=>$items]),$owner);
        return ['conflict'=>false,'items'=>$items];
    });
    if ($result['conflict']) { respond(['error'=>'Панель изменена на другом устройстве. Открой раздел заново после обновления страницы.','bottomNavigation'=>$result['items']],409);return; }
    respond(['bottomNavigation'=>$result['items']]);
}
