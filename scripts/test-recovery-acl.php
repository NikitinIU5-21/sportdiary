<?php
declare(strict_types=1);
// Static contract regression; HTTP integration is a separate acceptance check.
$source=file_get_contents(__DIR__.'/../lift-diary-private/api.php');
function recoveryAclAssert(bool $ok,string $message):void {if(!$ok)throw new RuntimeException($message);}
$start=strpos($source,'function accountRouteAllowed(');
$end=strpos($source,'function issueSession(',$start);
recoveryAclAssert($start!==false&&$end!==false,'route policy exists');
eval(substr($source,$start,$end-$start));
foreach(['athlete'=>true,'club_admin'=>false,'super_admin'=>false,'guest'=>false,'coach'=>false] as $role=>$allowed){
 recoveryAclAssert(accountRouteAllowed($role,'/api/recovery/journal')===$allowed,'role '.$role);
}
$start=strpos($source,"if (\$path === '/api/recovery/journal')");
$end=strpos($source,"if (\$path === '/api/privacy')",$start);
recoveryAclAssert($start!==false&&$end!==false,'journal route exists');
$route=substr($source,$start,$end-$start);
recoveryAclAssert(str_contains($route,"\$owner = \$user['login'];"),'owner from session');
recoveryAclAssert(!str_contains($route,'$body->owner')&&!str_contains($route,'$body->login'),'no client owner');
echo "RECOVERY_ACL_CONTRACT_OK\n";
