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

function readRecoveryJournal(PDO $db, string $owner, string $day): ?array {
    if (!validRecoveryJournalDay($day)) throw new InvalidArgumentException('Invalid day');
    $row = query($db,'SELECT data,revision FROM recovery_journal WHERE owner=? AND day=?',$owner,$day)->fetch(PDO::FETCH_ASSOC);
    if ($row === false) return null;
    return ['day'=>$day,'data'=>json_decode($row['data'],true,512,JSON_THROW_ON_ERROR),'revision'=>(int)$row['revision']];
}
function writeRecoveryJournal(PDO $db, string $owner, string $day, stdClass $body, int $revision): bool {
    $data = cleanRecoveryJournal($body);
    if (!validRecoveryJournalDay($day) || $data === null || $revision < 0) throw new InvalidArgumentException('Invalid journal');
    if ($revision === 0) {
        try {
            query($db,'INSERT INTO recovery_journal (owner,day,data,revision) VALUES (?,?,?,?)',$owner,$day,encodeJson($data),random_int(1,9007199254740991));
            return true;
        } catch (PDOException $e) {
            if ((int)($e->errorInfo[1] ?? 0) === 1062) return false;
            throw $e;
        }
    }
    return query($db,'UPDATE recovery_journal SET data=?,revision=? WHERE owner=? AND day=? AND revision=?',encodeJson($data),random_int(1,9007199254740991),$owner,$day,$revision)->rowCount() === 1;
}
function deleteRecoveryJournal(PDO $db, string $owner, string $day, int $revision): bool {
    if (!validRecoveryJournalDay($day) || $revision < 1) throw new InvalidArgumentException('Invalid journal');
    return query($db,'DELETE FROM recovery_journal WHERE owner=? AND day=? AND revision=?',$owner,$day,$revision)->rowCount() === 1;
}
