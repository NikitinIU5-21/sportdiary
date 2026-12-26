<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';
require_once __DIR__.'/equipment-compatibility.php';
if(($argc!==2&&$argc!==3)||!in_array($argv[1],['--preview','--apply'],true)){
 echo "Usage: php migrate-equipment-compatibility.php --preview|--apply [absolute config.php path]\n";exit(2);
}
try{
 $config=$argv[2]??__DIR__.'/config.php';
 if(!is_file($config)||is_link($config))throw new RuntimeException('Missing config');
 $db=connectDatabase(require $config);
 if($argv[1]==='--preview'){
  $db->exec('START TRANSACTION READ ONLY');
  try{$state=equipmentCompatibilityState($db);$db->rollBack();}
  catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
  echo "EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=".strtoupper($state)."\nEQUIPMENT_COMPATIBILITY_PREVIEW_OK\n";
 }else{
  equipmentCompatibilityInstall($db);
  echo "EQUIPMENT_COMPATIBILITY_SCHEMA_READY\n";
 }
}catch(Throwable $e){
 fwrite(STDERR,"EQUIPMENT_COMPATIBILITY_MIGRATION_FAILED: ".get_class($e)." - ".$e->getMessage()."\n");exit(1);
}
