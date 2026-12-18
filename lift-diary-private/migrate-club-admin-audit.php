<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/club-admin-audit.php';
try {
 $mode=$argv[1]??'';$config=$argv[2]??'';
 if(!in_array($mode,['--preview','--apply'],true)||!is_file($config))throw new RuntimeException('Invalid migration arguments');
 $db=connectDatabase(require $config);
 $before=clubAdminAuditState($db);
 if($mode==='--apply')clubAdminAuditInstall($db);
 $after=clubAdminAuditState($db);
 echo json_encode(['before'=>$before,'after'=>$after],JSON_THROW_ON_ERROR).PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,"Club admin audit migration failed.\n");exit(1);}
