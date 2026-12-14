<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
require __DIR__.'/../lift-diary-private/coach.php';
require __DIR__.'/../lift-diary-private/body.php';
require __DIR__.'/../lift-diary-private/body-photos.php';
function respond(array $body,int $status=200):void{$GLOBALS['response']=[$status,$body];}
function fail(string $error,int $status=400):void{respond(['error'=>$error],$status);}
function ok(bool $v,string $message):void{if(!$v)throw new RuntimeException($message);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$a='acl-fixture-athlete';$b='acl-fixture-coach';$c='acl-fixture-coach2';$u='acl-fixture-unrelated';
foreach([$a,$b,$c,$u] as $id)query($db,'INSERT INTO accounts(login,display_login,hash,temporary) VALUES(?,?,?,0)',$id,$id,'test-only');
try{
 foreach([$b,$c] as $id){query($db,'INSERT INTO coach_roles(coach) VALUES(?)',$id);query($db,'INSERT INTO coach_links(coach,athlete) VALUES(?,?)',$id,$a);}
 query($db,'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)',$a,'2025-01-02',encodeJson(['weight'=>80]));
 $athlete=['login'=>$a];$trainer=['login'=>$b];
 ok(coachTarget($db,$trainer,$a)!==null,'Training link');
 ok(coachTarget($db,$trainer,$a,true)===null,'Default deny');
 coachConsent($db,$athlete,(object)['coach'=>$b,'consent'=>true]);ok($GLOBALS['response'][0]===200,'Grant confirmed');
 $map=array_column($GLOBALS['response'][1]['coaches'],'consent','id');ok((int)$map[$b]===1&&(int)$map[$c]===0,'Per-coach grant');
 $target=coachTarget($db,$trainer,$a,true);ok($target!==null,'Granted body access');
 bodyState($db,$target,true);ok($GLOBALS['response'][1]['measurements'][0]['values']['weight']===80,'Correct athlete data');ok($GLOBALS['response'][1]['photoPolicy']['mode']==='none','No implicit photo access');
 ok(coachTarget($db,['login'=>$c],$a,true)===null,'Other coach denied');
 ok(coachTarget($db,$trainer,$u,true)===null,'Unrelated athlete denied');
 coachConsent($db,['login'=>$u],(object)['coach'=>$b,'consent'=>true]);ok($GLOBALS['response'][0]===404,'Unassigned grant denied');
 photoConsent($db,$athlete,(object)['shareCoach'=>true]);ok(coachTarget($db,['login'=>$c],$a,true)===null,'Photo consent cannot grant measurements');
 coachConsent($db,$athlete,(object)['coach'=>$b,'consent'=>false]);ok(coachTarget($db,$trainer,$a,true)===null,'Revocation');
 ok(coachTarget($db,$trainer,$a)!==null,'Training link unaffected');
 coachConsent($db,$athlete,(object)['coach'=>$b,'consent'=>true]);query($db,'UPDATE accounts SET active=0 WHERE login=?',$b);ok(coachTarget($db,$trainer,$a,true)===null,'Inactive coach denied');
 echo "COACH_BODY_CONSENT_OK\n";
}finally{foreach([$a,$b,$c,$u] as $id)query($db,'DELETE FROM accounts WHERE login=?',$id);}
