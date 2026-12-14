<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/api.php';require __DIR__.'/../lift-diary-private/gym-qr.php';
function qrCheck(bool $ok,string $m):void{if(!$ok)throw new RuntimeException($m);}
function qrReject(callable $fn,int $code):void{try{$fn();}catch(DomainException $e){qrCheck($e->getCode()===$code,'Unexpected rejection');return;}throw new RuntimeException('Expected rejection');}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
gymRegistryInstall($db);qrCheck(gymQrState($db)==='pending','Expected pending');gymQrInstall($db);gymQrInstall($db);
$id='boomerang-002';$change=fn($b)=>gymRegistryChange($db,(object)(['equipmentId'=>$id]+$b));
$s=$change(['action'=>'create','count'=>1,'zone'=>'QR test','requestId'=>'33333333-3333-4333-8333-333333333333']);$instance=$s['instances'][0];$op=fn($action,$token=null)=>gymQrChange($db,(object)['equipmentId'=>$id,'instanceId'=>$instance['id'],'action'=>$action,'expectedToken'=>$token]);
qrReject(fn()=>$op('issue'),409);
$gp=$s['permissions']['gym'];$s=$change(['action'=>'gym-policy','allowed'=>true,'confirmed'=>true,'revision'=>$gp['revision'],'catalogRevision'=>$gp['catalogRevision']]);$mp=$s['permissions']['model'];$s=$change(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>false,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);
$t=$op('issue')['token'];qrCheck(gymQrToken($t)&&$op('issue')['token']===$t,'Issue not idempotent');$card=gymQrPublicCard($db,$t);qrCheck($card!==null&&$card['photoCount']===0&&!isset($card['notes'],$card['token'],$card['equipmentId'])&&$card['code']===$instance['code'],'Public DTO invalid');
$next=$op('replace',$t)['token'];qrCheck($next!==$t&&gymQrPublicCard($db,$t)===null&&gymQrPublicCard($db,$next)!==null,'Replacement failed');qrReject(fn()=>$op('replace',$t),409);
$mp=$s['permissions']['model'];$s=$change(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>true,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);qrCheck(gymQrPublicCard($db,$next)['photoCount']===2,'Photo approval missing');
query($db,'UPDATE gym_equipment SET revision=revision+1 WHERE id=?',$id);qrCheck(gymQrPublicCard($db,$next)===null,'Changed material still visible');
$op('revoke',$next);qrCheck(gymQrPublicCard($db,$next)===null,'Revocation failed');
$s=gymRegistrySnapshot($db,gymRegistryModel($db,$id));$mp=$s['permissions']['model'];$s=$change(['action'=>'model-policy','textAllowed'=>true,'photosAllowed'=>true,'confirmed'=>true,'revision'=>$mp['revision'],'catalogRevision'=>$mp['catalogRevision'],'gymPolicyRevision'=>$s['permissions']['gym']['revision']]);$third=$op('issue')['token'];
$s=$change(['action'=>'instance','id'=>$instance['id'],'revision'=>$instance['revision'],'zone'=>'QR test','archived'=>true]);qrCheck(gymQrPublicCard($db,$third)===null,'Archived instance visible');$row=$s['instances'][0];$change(['action'=>'instance','id'=>$row['id'],'revision'=>$row['revision'],'zone'=>'QR test','archived'=>false]);qrCheck(gymQrPublicCard($db,$third)===null,'Revoked passport resurrected');
qrCheck(gymQrPublicCard($db,str_repeat('f',32))===null,'Unknown token visible');
echo "GYM_QR_ISSUE_REPLACE_REVOKE_PUBLIC_PERMISSION_OK\n";