<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/storage.php';
if(!in_array('--apply',$argv,true)){echo "Creates two media tables; pass --apply after backup.\n";exit;}
$db=connectDatabase(require __DIR__.'/config.php');
foreach(explode(';',file_get_contents(__DIR__.'/exercise-media.sql')) as $sql){
 if(trim($sql)!=='')$db->exec($sql);
}
echo "Exercise media tables ready.\n";
