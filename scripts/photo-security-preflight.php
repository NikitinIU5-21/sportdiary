<?php
declare(strict_types=1);
// CLI only. Read-only capability check; no database connections, no key values in output.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
function securityPreflight(string $keyDir,string $appDir,string $webDir,string $backupDir):array {
    $real=realpath($keyDir);$app=realpath($appDir);$web=realpath($webDir);$backup=realpath($backupDir);
    $under=static fn(string $p,string $root):bool=>$p===$root||str_starts_with($p,$root.DIRECTORY_SEPARATOR);
    $separate=$real!==false&&$app!==false&&$web!==false&&$backup!==false&&!$under($real,$app)&&!$under($real,$web)&&!$under($real,$backup)&&!is_link($keyDir)&&is_dir($real);
    $mode=$separate?fileperms($real):false;
    $private=$mode!==false&&($mode&0777)===0700&&(!function_exists('posix_geteuid')||fileowner($real)===posix_geteuid());
    $aead=function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt');
    $stream=function_exists('sodium_crypto_secretstream_xchacha20poly1305_init_push');
    $roundtrip=false;
    if($aead&&$stream){
        // Ephemeral synthetic key; never persisted or printed.
        try{
            $key=random_bytes(32);$nonce=random_bytes(24);$sample='synthetic-preflight';
            $cipher=sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($sample,'preflight',$nonce,$key);
            [$state,$header]=sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
            $frame=sodium_crypto_secretstream_xchacha20poly1305_push($state,$sample,'preflight',SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL);
            $pull=sodium_crypto_secretstream_xchacha20poly1305_init_pull($header,$key);
            $roundtrip=sodium_crypto_aead_xchacha20poly1305_ietf_decrypt($cipher,'preflight',$nonce,$key)===$sample&&sodium_crypto_secretstream_xchacha20poly1305_pull($pull,$frame,'preflight')===[$sample,SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL];
            sodium_memzero($key);
        }catch(Throwable $e){$roundtrip=false;}
    }
    return ['phpVersion'=>PHP_VERSION,'sodiumAead'=>$aead,'sodiumSecretstream'=>$stream,'syntheticRoundtrip'=>$roundtrip,'pdoMysql'=>extension_loaded('pdo_mysql'),'keyDirectorySeparate'=>$separate,'keyDirectoryPrivate'=>$private,'readyForKeyProvisioning'=>$separate&&$private&&$roundtrip&&extension_loaded('pdo_mysql')];
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    if($argc!==5){fwrite(STDERR,"Usage: php photo-security-preflight.php KEY_DIR APP_DIR WEB_DIR BACKUP_DIR\n");exit(2);}
    try{$result=securityPreflight($argv[1],$argv[2],$argv[3],$argv[4]);echo json_encode($result,JSON_THROW_ON_ERROR)."\n";exit($result['readyForKeyProvisioning']?0:1);}
    catch(Throwable $e){fwrite(STDERR,"Security preflight failed; details suppressed\n");exit(1);}
}
