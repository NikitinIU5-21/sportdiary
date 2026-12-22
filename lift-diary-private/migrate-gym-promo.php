<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';
require_once __DIR__.'/gym-promo.php';
function gymPromoSchemaState(PDO $db): string {
 $tables=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('gym_promotions','gym_promo_daily')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==2||array_filter($tables,fn($e)=>$e!=='InnoDB'))throw new RuntimeException('Partial promotion schema');
 $expected=['gym_promotions'=>['gym_id','enabled','show_qr','show_program','show_gym','title','body','cta','contact','link','revision','updated_at'],'gym_promo_daily'=>['gym_id','day','placement','impressions','clicks']];
 foreach($expected as $table=>$columns){
  $actual=query($db,'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',$table)->fetchAll(PDO::FETCH_COLUMN);
  if($actual!==$columns)throw new RuntimeException('Promotion columns mismatch');
  $pk=query($db,"SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX",$table)->fetchAll(PDO::FETCH_COLUMN);
  if($pk!==($table==='gym_promotions'?['gym_id']:['gym_id','day','placement']))throw new RuntimeException('Promotion primary key mismatch');
  if((int)query($db,"SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME='gym_id' AND REFERENCED_TABLE_NAME='gym_locations' AND REFERENCED_COLUMN_NAME='id'",$table)->fetchColumn()!==1)throw new RuntimeException('Promotion foreign key mismatch');
 }
 return 'ready';
}
if(($argc!==2&&$argc!==3)||!in_array($argv[1],['--preview','--apply'],true)){echo "Usage: php migrate-gym-promo.php --preview|--apply [config.php]\n";exit(2);}
try{
 $config=$argv[2]??__DIR__.'/config.php';
 if(!is_file($config)||is_link($config))throw new RuntimeException('Missing config');
 $db=connectDatabase(require $config);
 $state=gymPromoSchemaState($db);
 echo 'GYM_PROMO_STATE='.strtoupper($state)."\n";
 if($argv[1]==='--preview'){echo "GYM_PROMO_PREVIEW_OK\n";exit;}
 if($state==='pending')foreach(explode(';',file_get_contents(__DIR__.'/gym-promo.sql')) as $sql)if(trim($sql)!=='')$db->exec($sql);
 if(gymPromoSchemaState($db)!=='ready')throw new RuntimeException('Promotion schema not ready');
 echo "GYM_PROMO_SCHEMA_READY\n";
}catch(Throwable $e){fwrite(STDERR,"GYM_PROMO_MIGRATION_FAILED\n");exit(1);}
