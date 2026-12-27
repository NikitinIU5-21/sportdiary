<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';
require_once __DIR__.'/gym-floor-map-variants.php';
if(($argc!==2&&$argc!==3)||!in_array($argv[1],['--preview','--apply'],true)){
 echo "Usage: php migrate-gym-floor-map-variants.php --preview|--apply [absolute config.php path]\n";exit(2);
}
try{
 $config=$argv[2]??__DIR__.'/config.php';
 if(!is_file($config)||is_link($config))throw new RuntimeException('Missing config');
 $db=connectDatabase(require $config);
 if($argv[1]==='--preview'){
  $db->exec('START TRANSACTION READ ONLY');
  try{$state=gymFloorMapVariantsState($db);$db->rollBack();}
  catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
  echo "GYM_FLOOR_MAP_VARIANTS_SCHEMA_STATE=".strtoupper($state)."\nGYM_FLOOR_MAP_VARIANTS_PREVIEW_OK\n";
 }else{
  gymFloorMapVariantsInstall($db);
  echo "GYM_FLOOR_MAP_VARIANTS_SCHEMA_READY\n";
 }
}catch(Throwable $e){
 fwrite(STDERR,"GYM_FLOOR_MAP_VARIANTS_MIGRATION_FAILED (inspect schema before retry)\n");exit(1);
}
