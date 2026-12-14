<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';require_once __DIR__.'/gym-qr-analytics.php';
if(($argc!==2&&$argc!==3)||!in_array($argv[1],['--preview','--apply'],true)){echo "Usage: php migrate-gym-qr-analytics.php --preview|--apply [config.php]\n";exit(2);}
try{$config=$argv[2]??__DIR__.'/config.php';if(!is_file($config)||is_link($config))throw new RuntimeException('Missing config');$db=connectDatabase(require $config);echo "GYM_QR_ANALYTICS_STATE=".strtoupper(gymQrAnalyticsState($db))."\n";if($argv[1]==='--apply'){gymQrAnalyticsInstall($db);echo "GYM_QR_ANALYTICS_READY\n";}else echo "GYM_QR_ANALYTICS_PREVIEW_OK\n";}catch(Throwable $e){fwrite(STDERR,"GYM_QR_ANALYTICS_MIGRATION_FAILED\n");exit(1);}
