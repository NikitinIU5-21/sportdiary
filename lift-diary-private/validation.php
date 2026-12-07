<?php
declare(strict_types=1);

const COLLECTIONS = ['workout' => 'workouts', 'plan' => 'plans', 'template' => 'templates'];

function textWithin(mixed $value, int $length): bool
{
    return is_string($value) && mb_strlen($value, 'UTF-8') <= $length;
}

function displayLogin(mixed $value): string
{
    return is_string($value) && mb_check_encoding($value, 'UTF-8') ? trim($value) : '';
}
function loginName(mixed $value): string
{
    return mb_strtolower(displayLogin($value), 'UTF-8');
}
function validLogin(string $value): bool
{
    return preg_match('/^[A-Za-zА-Яа-яЁё0-9._-]{3,48}$/uD', $value) === 1;
}

function validPassword(mixed $value): bool
{
    return textWithin($value, 128) && mb_strlen($value, 'UTF-8') >= 8;
}

function exerciseId(mixed $value): bool
{
    return is_string($value) && preg_match('/^[a-z0-9-]{1,100}$/D', $value) === 1;
}

function validDate(mixed $value): bool
{
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) {
        return false;
    }
    [$year, $month, $day] = array_map('intval', explode('-', $value));
    return checkdate($month, $day, $year);
}

function uuid(mixed $value): bool
{
    return is_string($value) && preg_match('/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD', $value) === 1;
}

function cleanRecurrence(string $start, mixed $rule): ?array
{
    if (!$rule instanceof stdClass || !in_array($rule->frequency ?? null, ['daily', 'weekly'], true)
        || !is_int($rule->interval ?? null) || $rule->interval < 1 || $rule->interval > 52
        || !validDate($rule->until ?? null) || !is_array($rule->weekdays ?? null) || count($rule->weekdays) > 7) {
        return null;
    }
    foreach ($rule->weekdays as $day) {
        if (!is_int($day) || $day < 0 || $day > 6) {
            return null;
        }
    }
    $startDate = new DateTimeImmutable($start, new DateTimeZone('UTC'));
    $days = (int) $startDate->diff(new DateTimeImmutable($rule->until, new DateTimeZone('UTC')))->format('%r%a');
    if ($days < 0 || $days > 366) {
        return null;
    }
    $startDay = (int) $startDate->format('N') - 1;
    $weekdays = array_values(array_unique($rule->weekdays));
    if ($rule->frequency === 'weekly' && $weekdays !== []) {
        $matches = false;
        for ($offset = 0; $offset <= $days; $offset++) {
            $day = $offset + $startDay;
            if (intdiv($day, 7) % $rule->interval === 0 && in_array($day % 7, $weekdays, true)) {
                $matches = true;
                break;
            }
        }
        if (!$matches) {
            return null;
        }
    }
    return ['frequency' => $rule->frequency, 'interval' => $rule->interval, 'until' => $rule->until, 'weekdays' => $weekdays];
}

function cleanRecord(mixed $kind, mixed $row, array $visible): ?array
{
    if (!is_string($kind) || !isset(COLLECTIONS[$kind]) || !$row instanceof stdClass
        || !uuid($row->id ?? null) || !textWithin($row->name ?? null, 120) || trim($row->name) === ''
        || ($kind !== 'template' && !validDate($row->date ?? null)) || !is_array($row->items ?? null)
        || count($row->items) > 50 || ($kind !== 'plan' && $row->items === [])) {
        return null;
    }
    $actual = $kind === 'workout';
    $items = [];
    $seen = [];
    foreach ($row->items as $item) {
        if (!$item instanceof stdClass || !exerciseId($item->id ?? null) || !isset($visible[$item->id])
            || isset($seen[$item->id]) || !is_array($item->sets ?? null) || $item->sets === [] || count($item->sets) > 100) {
            return null;
        }
        $seen[$item->id] = true;
        $tracking = $item->tracking ?? 'strength';
        $types = ['strength'=>['kg','reps'],'reps'=>['reps'],'time'=>['seconds'],'weightedTime'=>['kg','seconds'],'cardio'=>['seconds','meters'],'carry'=>['kg','seconds','meters'],'timedReps'=>['seconds','reps']];
        if (!is_string($tracking) || !isset($types[$tracking])) return null;
        $sets = [];
        foreach ($item->sets as $set) {
            if (!$set instanceof stdClass) return null;
            $clean = [];
            foreach ($types[$tracking] as $field) {
                $v = $set->$field ?? null;
                $required = $actual && !($tracking === 'carry' && $field !== 'kg');
                $max = $field === 'seconds' ? 86400 : 100000;
                if ($v === null ? $required : (!(is_int($v) || (in_array($field,['kg','meters'],true) && is_float($v))) || $v < ($field === 'kg' ? 0 : 1) || $v > $max)) return null;
                $clean[$field] = $v;
            }
            if ($actual && $tracking === 'carry' && $clean['seconds'] === null && $clean['meters'] === null) return null;
            $kg = $clean['kg'] ?? null;
            if (isset($set->completed) && !is_bool($set->completed)) return null;
            if ($set->completed ?? false) $clean['completed'] = true;
            if (isset($set->drop) && !is_bool($set->drop)) return null;
            if ($set->drop ?? false) {
                if (!$sets || $tracking !== "strength") return null;
                $previous = $sets[count($sets)-1]['kg'];
                if ($previous !== null && $kg !== null && $kg >= $previous) return null;
                $clean['drop'] = true;
            }
            $sets[] = $clean;
        }
        $cleanItem = ['id' => $item->id, 'sets' => $sets];
        if (isset($item->tracking)) $cleanItem['tracking'] = $tracking;
        foreach (['restSeconds' => [0,360], 'cardioMinutes' => [1,120]] as $key => [$min,$max]) {
            if (!isset($item->$key)) continue;
            $value = $item->$key;
            if (!is_int($value) || $value < $min || $value > $max) return null;
            $cleanItem[$key] = $value;
        }
        if ($actual && isset($item->difficulty)) {
            if (!is_int($item->difficulty) || $item->difficulty < 1 || $item->difficulty > 5) return null;
            $cleanItem['difficulty'] = $item->difficulty;
        }
        if ($actual && isset($item->comment)) {
            if (!textWithin($item->comment, 500)) return null;
            if (trim($item->comment) !== '') $cleanItem['comment'] = trim($item->comment);
        }
        if (isset($item->superset)) {
            if (!is_int($item->superset) || $item->superset < 1 || $item->superset > 25) return null;
            $cleanItem['superset'] = $item->superset;
            $rest = $item->supersetRest ?? 90;
            if (!is_int($rest) || $rest < 1 || $rest > 3600) return null;
            $cleanItem['supersetRest'] = $rest;
        }
        $items[] = $cleanItem;
    }
    $groups = [];
    foreach ($items as $item) if (isset($item['superset'])) $groups[$item['superset']][] = $item;
    foreach ($groups as $group) {
        if (count($group)<2) return null;
        $rounds = count(array_filter($group[0]['sets'],fn($set)=>empty($set['drop'])));
        foreach ($group as $item) if ($item['supersetRest']!==$group[0]['supersetRest'] || count(array_filter($item['sets'],fn($set)=>empty($set['drop'])))!==$rounds) return null;
    }
    $result = ['id' => $row->id, 'name' => trim($row->name), 'items' => $items];
    if (isset($row->warmupMinutes)) {
        if (!is_int($row->warmupMinutes) || $row->warmupMinutes < 0 || $row->warmupMinutes > 20) return null;
        $result['warmupMinutes'] = $row->warmupMinutes;
    }
    if(isset($row->coachNote)){
        if(!textWithin($row->coachNote,1000))return null;
        $result['coachNote']=$row->coachNote;
    }
    if ($kind !== 'template') {
        $result['date'] = $row->date;
    }
    if ($kind === 'plan' && isset($row->recurrence)) {
        $result['recurrence'] = cleanRecurrence($row->date, $row->recurrence);
        if ($result['recurrence'] === null) {
            return null;
        }
    }
    if ($actual) {
        if (isset($row->comment)) {
            if (!textWithin($row->comment, 1000)) return null;
            if (trim($row->comment) !== '') $result['comment'] = trim($row->comment);
        }
        if (isset($row->durationMinutes)) {
            if (!is_int($row->durationMinutes) || $row->durationMinutes < 1 || $row->durationMinutes > 1440) return null;
            $result['durationMinutes'] = $row->durationMinutes;
        }
        $effort = $row->effort ?? '';
        if (!in_array($effort, ['', 'easy', 'normal', 'hard'], true)) {
            return null;
        }
        $result['effort'] = $effort;
        $utc = new DateTimeZone('UTC');
        try {
            $created = textWithin($row->createdAt ?? null, 30) && $row->createdAt !== ''
                ? new DateTimeImmutable($row->createdAt, $utc) : new DateTimeImmutable('now', $utc);
        } catch (Exception) {
            $created = new DateTimeImmutable('now', $utc);
        }
        $result['createdAt'] = $created->setTimezone($utc)->format('Y-m-d\TH:i:s.v\Z');
        if (isset($row->planId) || isset($row->planDate)) {
            if (!uuid($row->planId ?? null) || !validDate($row->planDate ?? null)) {
                return null;
            }
            $result['planId'] = $row->planId;
            $result['planDate'] = $row->planDate;
        }
    }
    return $result;
}

function normalizedExercise(string $value): string
{
    $text = mb_strtolower(Normalizer::normalize($value, Normalizer::FORM_KC), 'UTF-8');
    return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', str_replace('ё', 'е', $text)));
}

function canonicalExercise(string $value): string
{
    $key = normalizedExercise($value);
    $squats = ['присед', 'приседания', 'приседание', 'присид', 'присиды', 'присед со штангой',
        'присид со штангой', 'приседания со штангой'];
    return in_array($key, $squats, true) ? 'приседания со штангой' : $key;
}

function exerciseDisplayName(string $value): string
{
    $normalized = Normalizer::normalize($value, Normalizer::FORM_KC);
    $text = mb_strtolower(trim(preg_replace('/\s+/u', ' ', $normalized)), 'UTF-8');
    return mb_strtoupper(mb_substr($text, 0, 1, 'UTF-8'), 'UTF-8') . mb_substr($text, 1, null, 'UTF-8');
}

function exerciseDistance(string $a, string $b): int
{
    $left = mb_str_split($a, 1, 'UTF-8');
    $right = mb_str_split($b, 1, 'UTF-8');
    $previous = range(0, count($right));
    foreach ($left as $i => $letter) {
        $row = [$i + 1];
        foreach ($right as $j => $other) {
            $row[] = min($previous[$j + 1] + 1, $row[$j] + 1, $previous[$j] + (int) ($letter !== $other));
        }
        $previous = $row;
    }
    return $previous[count($right)];
}

function similarExercise(string $name, string $key, array $rows): ?array
{
    $limit = mb_strlen($key, 'UTF-8') >= 13 ? 2 : 1;
    $best = null;
    $plain = normalizedExercise($name);
    foreach ($rows as $row) {
        $other = normalizedExercise($row['name']);
        $gap = min(exerciseDistance($key, $row['canonical']), exerciseDistance($plain, $other));
        if ($gap <= $limit && ($best === null || $gap < $best[0])) {
            $best = [$gap, $row];
        }
    }
    return $best[1] ?? null;
}
