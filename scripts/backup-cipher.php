<?php
declare(strict_types=1);
// Isolated secretstream library. Not used by live release or rollback workflows.
// Caller supplies separate backup key and PRIVATE file streams; no key generation or storage here.
const BACKUP_MAGIC="MSDB\x01";
const BACKUP_CHUNK=1048576;
function backupCipherRead($stream,int $size): string {
    $out='';while(strlen($out)<$size&&!feof($stream)){
        $part=fread($stream,$size-strlen($out));
        if($part===false||($part===''&&!feof($stream)))throw new RuntimeException('Backup read failed');
        $out.=$part;
    }
    return $out;
}
function backupCipherWrite($stream,string $data): void {
    $offset=0;while($offset<strlen($data)){
        $n=fwrite($stream,substr($data,$offset));if(!$n)throw new RuntimeException('Backup write failed');$offset+=$n;
    }
}
function backupCipherKey(string $key): void {
    if(!function_exists('sodium_crypto_secretstream_xchacha20poly1305_init_push')||strlen($key)!==32)throw new RuntimeException('Backup encryption key unavailable');
}
function backupEncryptStream($input,$output,string $key,string $context): void {
    backupCipherKey($key);if($context==='')throw new InvalidArgumentException('Backup context required');
    [$state,$header]=sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
    backupCipherWrite($output,BACKUP_MAGIC.$header);
    while(true){
        $chunk=backupCipherRead($input,BACKUP_CHUNK);
        $final=strlen($chunk)<BACKUP_CHUNK;
        $encrypted=sodium_crypto_secretstream_xchacha20poly1305_push($state,$chunk,$context,$final?SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL:SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE);
        backupCipherWrite($output,pack('N',strlen($encrypted)).$encrypted);
        if($final)break;
    }
    if(!fflush($output))throw new RuntimeException('Backup flush failed');
}
// Decrypt into a private, disposable staging stream only. The output must
// never be imported or published unless this function returns successfully.
function backupDecryptStream($input,$output,string $key,string $context): void {
    backupCipherKey($key);if($context==='')throw new InvalidArgumentException('Backup context required');
    if(backupCipherRead($input,strlen(BACKUP_MAGIC))!==BACKUP_MAGIC)throw new RuntimeException('Backup format invalid');
    $header=backupCipherRead($input,SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES);
    if(strlen($header)!==SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES)throw new RuntimeException('Backup header truncated');
    $state=sodium_crypto_secretstream_xchacha20poly1305_init_pull($header,$key);
    while(true){
        $prefix=backupCipherRead($input,4);if(strlen($prefix)!==4)throw new RuntimeException('Backup final frame missing');
        $n=unpack('N',$prefix)[1];$overhead=SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_ABYTES;
        if($n<$overhead||$n>BACKUP_CHUNK+$overhead)throw new RuntimeException('Backup frame invalid');
        $cipher=backupCipherRead($input,$n);if(strlen($cipher)!==$n)throw new RuntimeException('Backup frame truncated');
        $result=sodium_crypto_secretstream_xchacha20poly1305_pull($state,$cipher,$context);
        if($result===false)throw new RuntimeException('Backup authentication failed');
        [$plain,$tag]=$result;
        if($tag===SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL){
            if(strlen($plain)>=BACKUP_CHUNK||backupCipherRead($input,1)!=='')throw new RuntimeException('Backup trailing data or invalid final frame');
            backupCipherWrite($output,$plain);break;
        }
        if($tag!==SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE||strlen($plain)!==BACKUP_CHUNK)throw new RuntimeException('Backup frame sequence invalid');
        backupCipherWrite($output,$plain);
    }
    if(!fflush($output))throw new RuntimeException('Backup flush failed');
}
