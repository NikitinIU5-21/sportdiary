<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/account-purge.php';

function accountPurgePreviewCli(array $argv): int {
    if(count($argv)!==2||$argv[1]!=='--preview')
        throw new InvalidArgumentException('Use --preview; supply account identifier on stdin');
    $owner=fgets(STDIN,128);
    if($owner===false)throw new DomainException('Missing account identifier');
    $owner=rtrim($owner,"\r\n");
    if(!preg_match('/^[a-zA-Z0-9~._-]{1,48}$/D',$owner)||$owner==='admin')
        throw new DomainException('Invalid account identifier');
    $path=__DIR__.'/../lift-diary-private/config.php';
    if(!is_file($path)||is_link($path))throw new RuntimeException('Server configuration unavailable');
    $config=require $path;
    if(!is_array($config))throw new RuntimeException('Server configuration unavailable');
    $db=connectDatabase($config);
    $plan=accountPurgeReadOnlyPreview($db,$owner);
    echo encodeJson(['mode'=>'preview','plan'=>$plan,'applyAvailable'=>false]).PHP_EOL;
    return 0;
}

function accountPurgeReadOnlyPreview(PDO $db,string $owner): array {
    $db->exec('START TRANSACTION READ ONLY');
    try {
        return accountPurgePlan($db,$owner);
    } finally {
        $db->exec('ROLLBACK');
    }
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    try{exit(accountPurgePreviewCli($argv));}
    catch(Throwable $e){fwrite(STDERR,'ACCOUNT_PURGE_PREVIEW_FAILED: '.$e::class.PHP_EOL);exit(1);}
}
