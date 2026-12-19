<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';
require_once __DIR__.'/gym-instances.php';
if(($argc!==2&&$argc!==3)||!in_array($argv[1],['--preview','--apply'],true)){
 echo "Usage: php migrate-gym-instances.php --preview|--apply [absolute config.php path]\n";exit(2);
}
try{
 $config=$argv[2]??__DIR__.'/config.php';
 if(!is_file($config)||is_link($config))throw new RuntimeException('Missing config');
 $db=connectDatabase(require $config);
 echo "GYM_REGISTRY_SCHEMA_STATE=".strtoupper(gymRegistryState($db))."\n";
 echo "GYM_PRESENCE_AUDIT_STATE=".strtoupper(gymPresenceAuditState($db))."\n";
 if($argv[1]==='--apply'){gymRegistryInstall($db);echo "GYM_REGISTRY_SCHEMA_READY\n";echo "GYM_PRESENCE_AUDIT_READY\n";}
 else echo "GYM_REGISTRY_PREVIEW_OK\n";
}catch(Throwable $e){fwrite(STDERR,"GYM_REGISTRY_MIGRATION_FAILED (inspect schema before retry)\n");exit(1);}
