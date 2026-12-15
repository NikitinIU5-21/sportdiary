<?php
declare(strict_types=1);
require_once __DIR__.'/backup-cipher.php';
function backupFixtureStream(string $data=''){
    $f=fopen('php://temp/maxmemory:8388608','w+b');
    backupCipherWrite($f,$data);rewind($f);return $f;
}
function backupFixtureEncrypt(string $data,string $key,string $context):string{
    $i=backupFixtureStream($data);$o=backupFixtureStream();
    try{backupEncryptStream($i,$o,$key,$context);rewind($o);return stream_get_contents($o);}finally{fclose($i);fclose($o);}
}
function backupFixtureDecrypt(string $data,string $key,string $context):string{
    $i=backupFixtureStream($data);$o=backupFixtureStream();
    try{backupDecryptStream($i,$o,$key,$context);rewind($o);return stream_get_contents($o);}finally{fclose($i);fclose($o);}
}
function backupFixtureCheck(bool $ok):void{if(!$ok)throw new RuntimeException('Backup fixture assertion failed');}
function backupFixtureReject(callable $fn):void{try{$fn();}catch(RuntimeException|InvalidArgumentException $e){return;}throw new RuntimeException('Invalid backup accepted');}
$key=random_bytes(32);$context='fixture/database.sql';
foreach(['',random_bytes(BACKUP_CHUNK),random_bytes(BACKUP_CHUNK*2+37)] as $plain){
    $cipher=backupFixtureEncrypt($plain,$key,$context);
    backupFixtureCheck(backupFixtureDecrypt($cipher,$key,$context)===$plain);
    backupFixtureCheck($cipher!==backupFixtureEncrypt($plain,$key,$context));
    backupFixtureReject(fn()=>backupFixtureDecrypt($cipher,random_bytes(32),$context));
    backupFixtureReject(fn()=>backupFixtureDecrypt($cipher,$key,'fixture/files.tar.gz'));
    backupFixtureReject(fn()=>backupFixtureDecrypt(substr($cipher,0,-1),$key,$context));
    backupFixtureReject(fn()=>backupFixtureDecrypt($cipher.'x',$key,$context));
    $bad=$cipher;$bad[strlen($bad)-1]=chr(ord($bad[strlen($bad)-1])^1);
    backupFixtureReject(fn()=>backupFixtureDecrypt($bad,$key,$context));
}
echo "BACKUP_CIPHER_FIXTURE_OK\n";
