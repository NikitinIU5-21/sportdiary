<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/account-purge.php';

function accountPurgeApplyCli(array $argv): int {
    if($argv!==[$argv[0],'--apply'])throw new DomainException('Explicit apply required');
    $owner=rtrim((string)fgets(STDIN,128),"\r\n");
    $digest=rtrim((string)fgets(STDIN,128),"\r\n");
    $confirmation=rtrim((string)fgets(STDIN,128),"\r\n");
    if(!preg_match('/^[a-zA-Z0-9~._-]{1,48}$/D',$owner)||$owner==='admin'||!preg_match('/^[a-f0-9]{64}$/D',$digest)||$confirmation!=='PURGE CONFIRMED ACCOUNT')
        throw new DomainException('Invalid approval input');
    $path=__DIR__.'/../lift-diary-private/config.php';
    if(!is_file($path)||is_link($path))throw new DomainException('Production purge disabled');
    $config=require $path;
    if(!is_array($config)||($config['account_purge_apply_enabled']??false)!==true)
        throw new DomainException('Production purge disabled');
    $db=connectDatabase($config);
    $result=accountPurgeTransaction($db,$owner,$digest);
    echo encodeJson(['mode'=>'apply','result'=>$result]).PHP_EOL;
    return 0;
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    try{exit(accountPurgeApplyCli($argv));}
    catch(Throwable $e){fwrite(STDERR,'ACCOUNT_PURGE_APPLY_FAILED: '.$e::class.PHP_EOL);exit(1);}
}
