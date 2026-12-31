<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/storage.php';
require_once __DIR__.'/gym-qr-analytics.php';
function gymQrReleaseState(PDO $db): string {
 if(!gymSchemaReady($db))throw new RuntimeException('Existing gym catalog required');
 $names="'gym_equipment_instances','gym_qr_gym_policy','gym_qr_model_policy','gym_qr_passports','gym_qr_daily','gym_qr_activation_pending'";
 $count=(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ($names)")->fetchColumn();
 if($count===0)return 'pending';
 if($count!==6)throw new RuntimeException('Partial QR schema');
 if(gymRegistryState($db)==='upgrade'||gymPresenceAuditState($db)==='pending')return 'upgrade';
 $columns=query($db,"SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_qr_passports'")->fetchAll(PDO::FETCH_COLUMN);
 if(!in_array('gym_id',$columns,true)&&!in_array('category',$columns,true)&&gymQrState($db,true)==='ready')return 'upgrade';
 if(gymQrAnalyticsState($db)!=='ready')throw new RuntimeException('Partial or incompatible QR schema; manual review required');
 return 'ready';
}
function gymQrReleaseInstall(PDO $db): void {
 if(gymQrReleaseState($db)==='pending'){
  gymRegistryInstall($db);
  gymQrInstall($db);
  gymQrAnalyticsInstall($db);
 }
 if(gymQrReleaseState($db)==='upgrade'){
  gymRegistryInstall($db);
  gymQrMigrateCategoryTargets($db);
 }
 if(gymQrReleaseState($db)!=='ready')throw new RuntimeException('QR schema not ready');
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 ini_set('display_errors','0');
 try{
  if(count($argv)!==3||!in_array($argv[1],['--preview','--apply'],true)||!is_file($argv[2])||is_link($argv[2]))throw new RuntimeException('Invalid CLI arguments');
  $config=require $argv[2];if(!is_array($config))throw new RuntimeException('Invalid config');
  $db=connectDatabase($config);
  echo 'GYM_QR_RELEASE_SCHEMA_STATE='.strtoupper(gymQrReleaseState($db))."\n";
  if($argv[1]==='--apply'){gymQrReleaseInstall($db);echo "GYM_QR_RELEASE_SCHEMA_READY\n";}
  else echo "GYM_QR_RELEASE_PREVIEW_OK\n";
 }catch(Throwable $e){fwrite(STDERR,"GYM_QR_RELEASE_MIGRATION_FAILED (inspect additive schema before retry)\n");exit(1);}
}
