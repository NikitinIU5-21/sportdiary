<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/validation.php';
require __DIR__.'/../lift-diary-private/workout-generator.php';
function must(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); }
$body = json_decode('{"settings":{"goal":"muscle","level":"intermediate","type":"strength","intensity":"medium","split":"upper","minutes":45,"count":3,"rest":0,"warmup":5,"weeks":1,"superset":false,"drop":false,"history":false,"strict":true,"autoWarmup":true,"equipment":[],"favorites":[],"excludedExercises":[],"days":[0,2]},"goals":[{"group":"area:hips","subgroup":"Ягодичные мышцы","key":"","priority":2},{"group":"Ноги","subgroup":"Квадрицепс","key":"rectus_femoris","priority":1},{"group":"Кардио","subgroup":"","key":"","priority":2}],"excluded":[{"group":"area:forearms","subgroup":"","key":"","priority":2}],"byDay":{"area:hips/Ягодичные мышцы":2,"rectus_femoris":0},"advanced":true}',false,512,JSON_THROW_ON_ERROR);
$clean = cleanGeneratorPreferences($body);
must($clean !== null,'valid area and legacy targets rejected');
must($clean['goals'][0]['group']==='area:hips','area ID lost');
must($clean['goals'][1]['key']==='rectus_femoris','legacy muscle lost');
must($clean['byDay']->{'area:hips/Ягодичные мышцы'}===2,'day assignment lost');
foreach ([['area:invalid','',''],['area:hips','Трицепс',''],['area:hips','','rectus_femoris']] as [$group,$subgroup,$key]) {
 $bad=clone $body; $bad->goals=[(object)array_merge(compact('group','subgroup','key'),['priority'=>2])]; $bad->byDay=(object)[];
 must(cleanGeneratorPreferences($bad)===null,'invalid target accepted');
}
echo "GENERATOR_ANATOMY_PREFS_OK\n";
