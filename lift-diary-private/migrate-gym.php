<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/storage.php';
require_once __DIR__.'/gym.php';
if($argv!==[__FILE__,'--apply']&&($argc!==2||$argv[1]!=='--apply')){echo "Gym migration: two additive InnoDB tables and four provisional equipment records. Back up files and MySQL first; pass --apply.\n";exit;}
gymInstall(connectDatabase(require __DIR__.'/config.php'));
echo "GYM_CATALOG_INSTALLED\n";
