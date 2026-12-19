<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';require __DIR__.'/../lift-diary-private/gym-qr-analytics.php';
function aqCheck(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
aqCheck(gymQrAnalyticsEnabled([])&&!gymQrAnalyticsEnabled(['gym_qr_analytics_enabled'=>false]),'Aggregate defaults or kill switch incorrect');
// The preceding QR migration fixture installs analytics to simulate a complete legacy release.
aqCheck(gymQrAnalyticsState($db)==='ready','Expected ready after QR release migration');gymQrAnalyticsInstall($db);gymQrAnalyticsInstall($db);
$list=gymQrGymList($db,'boomerang');$row=array_values(array_filter($list['items'],fn($i)=>$i['eligible']&&$i['token']))[0];$t=$row['token'];
aqCheck(gymQrCount($db,$t,'open')&&gymQrCount($db,$t,'open')&&gymQrCount($db,$t,'signup-click'),'Aggregate count failed');
aqCheck(!gymQrCount($db,$t,'unknown')&&!gymQrCount($db,str_repeat('f',32),'open'),'Invalid event counted');
$owner='fixture-qr-activation';query($db,"INSERT INTO accounts(login,hash,admin,active,temporary,generation) VALUES(?,'fixture',0,1,0,0)",$owner);
$user=['login'=>$owner,'admin'=>0,'temporary'=>0];
gymQrCountRegistration($db,(object)['qrToken'=>$t,'qrAnalyticsConsent'=>false],$user);
aqCheck(!query($db,'SELECT 1 FROM gym_qr_activation_pending WHERE owner=?',$owner)->fetchColumn(),'No consent created link');
gymQrCountRegistration($db,(object)['qrToken'=>$t,'qrAnalyticsConsent'=>true],$user);
aqCheck(!query($db,'SELECT 1 FROM gym_qr_activation_pending WHERE owner=?',$owner)->fetchColumn(),'Aggregate signup created personal link');
aqCheck(!gymQrFirstWorkout($db,$user),'Aggregate-only signup attributed workout');
$owner='fixture-qr-activation-full';query($db,"INSERT INTO accounts(login,hash,admin,active,temporary,generation) VALUES(?,'fixture',0,1,0,0)",$owner);$user=['login'=>$owner,'admin'=>0,'temporary'=>0];
gymQrCountRegistration($db,(object)['qrToken'=>$t,'qrAnalyticsConsent'=>true,'qrActivationConsent'=>true],$user,true);
aqCheck((bool)query($db,'SELECT 1 FROM gym_qr_activation_pending WHERE owner=?',$owner)->fetchColumn(),'Missing activation');
aqCheck(gymQrFirstWorkout($db,$user)&&!gymQrFirstWorkout($db,$user),'Activation not single-use');
aqCheck(!query($db,'SELECT 1 FROM gym_qr_activation_pending WHERE owner=?',$owner)->fetchColumn(),'Link retained after first workout');
$r=gymQrAnalyticsReport($db,'boomerang',30,true);aqCheck($r['totals']===['opens'=>2,'clicks'=>1,'registrations'=>2,'firstWorkouts'=>1]&&$r['firstWorkoutAvailable'],'Aggregate report mismatch');
query($db,'INSERT INTO gym_qr_activation_pending(owner,instance_id,expires) VALUES(?,?,?)',$owner,$row['instanceId'],nowMs()-1);
aqCheck(!gymQrFirstWorkout($db,$user)&&!query($db,'SELECT 1 FROM gym_qr_activation_pending WHERE owner=?',$owner)->fetchColumn(),'Expired attribution counted or retained');
query($db,'INSERT INTO gym_qr_activation_pending(owner,instance_id,expires) VALUES(?,?,?)',$owner,$row['instanceId'],nowMs()+10000);
require_once __DIR__.'/../lift-diary-private/maintenance-cron.php';
aqCheck(retentionDeleteExpiredTechnicalRows($db,'gym_qr_activation_pending',nowMs()+20000)===1,'Expiry cleanup failed');
gymQrChange($db,(object)['equipmentId'=>$row['equipmentId'],'instanceId'=>$row['instanceId'],'action'=>'revoke','expectedToken'=>$t]);
aqCheck(!gymQrCount($db,$t,'open'),'Revoked token counted');
require_once __DIR__.'/../lift-diary-private/migrate-gym-qr-release.php';aqCheck(gymQrReleaseState($db)==='ready','QR release schema incomplete');gymQrReleaseInstall($db);aqCheck(gymQrReleaseState($db)==='ready','QR release reapply failed');
echo "GYM_QR_AGGREGATE_CONSENT_REPORT_OK\n";
