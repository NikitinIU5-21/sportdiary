<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';require __DIR__.'/../lift-diary-private/gym-qr-analytics.php';
function aqCheck(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
aqCheck(gymQrAnalyticsState($db)==='pending','Expected pending');gymQrAnalyticsInstall($db);gymQrAnalyticsInstall($db);
$list=gymQrGymList($db,'boomerang');$row=array_values(array_filter($list['items'],fn($i)=>$i['eligible']&&$i['token']))[0];$t=$row['token'];
aqCheck(gymQrCount($db,$t,'open')&&gymQrCount($db,$t,'open')&&gymQrCount($db,$t,'signup-click'),'Aggregate count failed');
aqCheck(!gymQrCount($db,$t,'unknown')&&!gymQrCount($db,str_repeat('f',32),'open'),'Invalid event counted');
gymQrCountRegistration($db,(object)['qrToken'=>$t,'qrAnalyticsConsent'=>false]);
gymQrCountRegistration($db,(object)['qrToken'=>$t,'qrAnalyticsConsent'=>true]);
$r=gymQrAnalyticsReport($db,'boomerang',30);aqCheck($r['totals']===['opens'=>2,'clicks'=>1,'registrations'=>1]&&!$r['firstWorkoutAvailable'],'Aggregate report mismatch');
gymQrChange($db,(object)['equipmentId'=>$row['equipmentId'],'instanceId'=>$row['instanceId'],'action'=>'revoke','expectedToken'=>$t]);
aqCheck(!gymQrCount($db,$t,'open'),'Revoked token counted');
echo "GYM_QR_AGGREGATE_CONSENT_REPORT_OK\n";
