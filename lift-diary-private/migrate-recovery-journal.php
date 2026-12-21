<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {http_response_code(404);exit(1);}
ini_set('display_errors','0');
require_once __DIR__.'/storage.php';
require_once __DIR__.'/recovery-schema.php';
try {
 $mode=$argv[1]??'';
 if(!in_array($mode,['--preview','--apply'],true)||count($argv)>3)throw new RuntimeException('Explicit mode required');
 $config=$argv[2]??__DIR__.'/config.php';
 if(!is_file($config))throw new RuntimeException('Missing database configuration');
 $db=connectDatabase(require $config);
 echo json_encode(runRecoveryMigration($db,$mode==='--apply'),JSON_THROW_ON_ERROR).PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,"Recovery migration refused.\n");exit(1);}
