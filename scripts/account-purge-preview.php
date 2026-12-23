<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/account-purge-preview.php';
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    try{exit(accountPurgePreviewCli($argv));}
    catch(Throwable $e){fwrite(STDERR,'ACCOUNT_PURGE_PREVIEW_FAILED: '.$e::class.PHP_EOL);exit(1);}
}
