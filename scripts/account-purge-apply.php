<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/account-purge-apply.php';
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    try{exit(accountPurgeApplyCli($argv));}
    catch(Throwable $e){fwrite(STDERR,'ACCOUNT_PURGE_APPLY_FAILED: '.$e::class.PHP_EOL);exit(1);}
}
