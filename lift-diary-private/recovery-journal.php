<?php
declare(strict_types=1);

function cleanRecoveryJournal(mixed $body): ?array {
    if (!$body instanceof stdClass) return null;
    $out = [];
    foreach (['sleepMinutes'=>[0,1440],'sleepQuality'=>[1,5],'fatigue'=>[1,5],'soreness'=>[1,5],'stress'=>[1,5],'energy'=>[1,5]] as $key=>[$min,$max]) {
        $value = $body->$key ?? null;
        if ($value !== null && (!is_int($value) || $value < $min || $value > $max)) return null;
        $out[$key] = $value;
    }
    return $out;
}
function validRecoveryJournalDay(mixed $day): bool {
    if (!is_string($day) || !preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D',$day,$parts)) return false;
    return (int)$parts[1] >= 1000 && checkdate((int)$parts[2],(int)$parts[3],(int)$parts[1]);
}
