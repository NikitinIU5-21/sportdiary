<?php
declare(strict_types=1);

function cleanGeneratorPreferences(stdClass $body): ?array
{
    $settings = $body->settings ?? null;
    if (!$settings instanceof stdClass || !is_bool($body->advanced ?? null)) return null;

    $result = [];
    foreach ([
        'goal'=>['strength','muscle','endurance','general'],
        'level'=>['beginner','intermediate','advanced'],
        'type'=>['strength','circuit','mixed'],
        'intensity'=>['light','medium','high'],
        'split'=>['full','upper','ppl','split','custom'],
    ] as $key => $allowed) {
        if (!in_array($settings->$key ?? null, $allowed, true)) return null;
        $result[$key] = $settings->$key;
    }
    foreach (['minutes'=>[15,120],'count'=>[1,10],'rest'=>[0,360],'warmup'=>[0,20],'weeks'=>[1,12]] as $key=>[$min,$max]) {
        $raw = $settings->$key ?? null;
        if ($key==='count' && $raw==='') {
            $result[$key] = '';
            continue;
        }
        if (!is_int($raw) && !(is_string($raw) && preg_match('/^\d{1,3}$/D', $raw))) return null;
        $value = (int) $raw;
        if ($value < $min || $value > $max) return null;
        $result[$key] = $value;
    }
    foreach (['superset','drop','history','strict','autoWarmup'] as $key) {
        if (!is_bool($settings->$key ?? null)) return null;
        $result[$key] = $settings->$key;
    }
    $equipment = ['Собственный вес','Турник','Брусья','Гантели','Штанга','Гиря','Скамья','Стойки','Резинка','Блок','Тренажёр','Кардиотренажёр','Степ','Ролик','Фитбол','Кольца','Скакалка','Другое'];
    foreach (['equipment'=>count($equipment),'favorites'=>300,'excludedExercises'=>300,'days'=>7] as $key=>$max) {
        $values = $settings->$key ?? null;
        if (!is_array($values) || count($values)>$max) return null;
        foreach ($values as $value) {
            $valid = match ($key) {
                'days' => is_int($value) && $value>=0 && $value<=6,
                'equipment' => in_array($value,$equipment,true),
                default => exerciseId($value),
            };
            if (!$valid) return null;
        }
        $result[$key] = array_values(array_unique($values,SORT_REGULAR));
    }
    $registry = json_decode(file_get_contents(__DIR__.'/muscle-classification.json'),true,flags: JSON_THROW_ON_ERROR);
    $areas = json_decode(file_get_contents(__DIR__.'/generator-anatomical-areas.json'),true,flags: JSON_THROW_ON_ERROR);
    $lists = [];
    $goalIds = [];
    foreach (['goals','excluded'] as $field) {
        if (!is_array($body->$field ?? null) || count($body->$field)>75) return null;
        $lists[$field] = [];
        foreach ($body->$field as $target) {
            if (!$target instanceof stdClass || !textWithin($target->group ?? null,60) || $target->group===''
                || !textWithin($target->subgroup ?? null,120) || !textWithin($target->key ?? null,80)
                || !in_array($target->priority ?? null,[1,2,3],true)) return null;
            $sub = 'sub:'.$target->group.'/'.$target->subgroup;
            if (str_starts_with($target->group,'area:')) {
                $area = substr($target->group,5);
                if (!isset($areas[$area]) || $target->key!=='' ||
                    ($target->subgroup!=='' && !in_array($target->subgroup,$areas[$area],true))) return null;
            } else {
                if ($target->subgroup!=='' && !isset($registry[$sub])) return null;
                if ($target->key!=='' && (str_starts_with($target->key,'sub:') || ($registry[$target->key]??null)!==$target->group)) return null;
            }
            $id = $target->key ?: ($target->subgroup ? $target->group.'/'.$target->subgroup : $target->group);
            if (isset($lists[$field][$id])) return null;
            $lists[$field][$id] = ['key'=>$target->key,'group'=>$target->group,'subgroup'=>$target->subgroup,'priority'=>$target->priority];
            if ($field==='goals') $goalIds[$id]=true;
        }
        $lists[$field] = array_values($lists[$field]);
    }
    $days = [];
    if (!(($body->byDay ?? null) instanceof stdClass)) return null;
    foreach (get_object_vars($body->byDay) as $key=>$day) {
        if (!isset($goalIds[$key]) || !in_array($day,$result['days'],true)) return null;
        $days[$key] = $day;
    }
    return ['settings'=>$result, 'goals'=>$lists['goals'], 'excluded'=>$lists['excluded'], 'byDay'=>(object)$days, 'advanced'=>$body->advanced];
}

function generatorPreferences(PDO $db, array $user, bool $post, stdClass $body): void
{
    if (!$post) {
        $value = query($db,'SELECT preferences FROM generator_preferences WHERE owner=?',$user['login'])->fetchColumn();
        respond(['preferences'=>$value===false?null:json_decode($value,false,flags: JSON_THROW_ON_ERROR)]);
        return;
    }
    $data = cleanGeneratorPreferences($body);
    if ($data===null) {
        fail('Проверь настройки и выбранные мышцы.');
        return;
    }
    $json = encodeJson($data);
    if (strlen($json)>40000) {
        fail('Слишком много сохранённых настроек.',413);
        return;
    }
    query($db,'INSERT INTO generator_preferences (owner,preferences) VALUES (?,?) ON DUPLICATE KEY UPDATE preferences=?',$user['login'],$json,$json);
    respond(['preferences'=>$data]);
}
