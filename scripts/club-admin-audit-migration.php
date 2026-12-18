<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/../lift-diary-private/club-admin-audit.php';
try {
 $mode=$argv[1]??'preview';
 if(!in_array($mode,['preview','apply'],true))throw new RuntimeException('Use preview or apply');
 $db=connectDatabase(require __DIR__.'/../lift-diary-private/config.php');
 $before=clubAdminAuditState($db);
 if($mode==='apply')clubAdminAuditInstall($db);
 echo json_encode(['mode'=>$mode,'before'=>$before,'after'=>clubAdminAuditState($db)],JSON_THROW_ON_ERROR).PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,"Club admin audit migration failed.\n");exit(1);}
