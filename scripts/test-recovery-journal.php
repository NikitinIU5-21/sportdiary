<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/recovery-journal.php';
function expectRecovery(bool $ok,string $message): void {
    if (!$ok) throw new RuntimeException($message);
}
expectRecovery(cleanRecoveryJournal((object)[])===array_fill_keys(['sleepMinutes','sleepQuality','fatigue','soreness','stress','energy'],null),'Missing observations');
expectRecovery(cleanRecoveryJournal((object)['sleepMinutes'=>450,'energy'=>5,'owner'=>'other'])===['sleepMinutes'=>450,'sleepQuality'=>null,'fatigue'=>null,'soreness'=>null,'stress'=>null,'energy'=>5],'Allowed fields');
foreach ([(object)['sleepMinutes'=>1441],(object)['fatigue'=>0],(object)['stress'=>'3'],(object)['energy'=>2.5],null,[]] as $invalid) expectRecovery(cleanRecoveryJournal($invalid)===null,'Invalid payload');
foreach (['2026-02-30','2026-13-01','2026-1-01','0000-01-01',null] as $invalid) expectRecovery(!validRecoveryJournalDay($invalid),'Invalid date');
expectRecovery(validRecoveryJournalDay('2028-02-29'),'Leap day');
echo "Recovery journal validation OK\n";
