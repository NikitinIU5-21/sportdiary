<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';
require_once __DIR__.'/gym-promo.php';
require_once __DIR__.'/gym-promo-schema.php';
if(($argc!==2&&$argc!==3)||!in_array($argv[1],['--preview','--apply'],true)){echo "Usage: php migrate-gym-promo.php --preview|--apply [config.php]\n";exit(2);}
try{
 $config=$argv[2]??__DIR__.'/config.php';
 if(!is_file($config)||is_link($config))throw new RuntimeException('Missing config');
 $db=connectDatabase(require $config);
 $state=gymPromoSchemaState($db);
 echo 'GYM_PROMO_STATE='.strtoupper($state)."\n";
 if($argv[1]==='--preview'){echo "GYM_PROMO_PREVIEW_OK\n";exit;}
 gymPromoInstall($db);
 echo "GYM_PROMO_SCHEMA_READY\n";
}catch(Throwable $e){fwrite(STDERR,"GYM_PROMO_MIGRATION_FAILED\n");exit(1);}
