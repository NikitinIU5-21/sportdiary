<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/photo-cipher.php';
function cipherCheck(bool $ok):void{if(!$ok)throw new RuntimeException('Cipher test failed');}
function cipherReject(callable $fn):void{try{$fn();}catch(RuntimeException|InvalidArgumentException $e){return;}throw new RuntimeException('Invalid ciphertext accepted');}
$keys=['first'=>random_bytes(32),'second'=>random_bytes(32)];
$ctx=photoCipherContext('fixture','2025-01-03','front','saved');
$plain=random_bytes(1024);
$a=photoCipherSeal($plain,$keys,'first',$ctx);$b=photoCipherSeal($plain,$keys,'first',$ctx);
cipherCheck($a!==$b&&photoCipherOpen($a,$keys,$ctx)===$plain&&photoCipherOpen($b,$keys,$ctx)===$plain);
$changed=$a;$changed[strlen($changed)-1]=chr(ord($changed[strlen($changed)-1])^1);
cipherReject(fn()=>photoCipherOpen($changed,$keys,$ctx));
foreach([photoCipherContext('other','2025-01-03','front','saved'),photoCipherContext('fixture','2025-01-04','front','saved'),photoCipherContext('fixture','2025-01-03','side','saved'),photoCipherContext('fixture','2025-01-03','front','draft')] as $bad) cipherReject(fn()=>photoCipherOpen($a,$keys,$bad));
cipherReject(fn()=>photoCipherOpen($a,['first'=>$keys['second']],$ctx));
cipherReject(fn()=>photoCipherOpen($a,['second'=>$keys['second']],$ctx));
cipherReject(fn()=>photoCipherOpen(substr($a,0,-1),$keys,$ctx));
cipherReject(fn()=>photoCipherOpen($plain,$keys,$ctx));
$rotated=photoCipherSeal(photoCipherOpen($a,$keys,$ctx),$keys,'second',$ctx);
cipherCheck(photoCipherOpen($rotated,['second'=>$keys['second']],$ctx)===$plain);
$max=random_bytes(3145728);cipherCheck(photoCipherOpen(photoCipherSeal($max,$keys,'first',$ctx),$keys,$ctx)===$max);
echo "PHOTO_CIPHER_FIXTURE_OK\n";

require_once __DIR__.'/../lift-diary-private/photo-storage-cipher.php';
$raw=base64_decode('UklGRhwAAABXRUJQVlA4TA8AAAAvD8ADAAcQ/Y/+ByKi/wEA',true);
$config=['photo_cipher_mode'=>'write','photo_cipher_active_key'=>'first','photo_cipher_keys'=>['first'=>base64_encode($keys['first'])]];
PhotoStorageCipher::configure($config);
$stored=PhotoStorageCipher::seal($raw,'fixture','2025-01-03','front','saved');
cipherCheck($stored!==$raw&&PhotoStorageCipher::open($stored,'fixture','2025-01-03','front','saved')===$raw);
cipherCheck(PhotoStorageCipher::open($raw,'fixture','2025-01-03','front','saved')===$raw);
$draft=photoStoredDraftEncode($raw,'fixture','2025-01-03','front');
$json=json_encode(['front'=>$draft,'side'=>null],JSON_THROW_ON_ERROR);
$read=photoStoredDraftRead($json,'fixture','2025-01-03');
cipherCheck($read->front===base64_encode($raw)&&$read->side===null);
cipherReject(fn()=>photoStoredDraftRead($json,'other','2025-01-03'));
cipherReject(fn()=>PhotoStorageCipher::open($stored,'fixture','2025-01-03','front','draft'));
PhotoStorageCipher::configure(array_replace($config,['photo_cipher_mode'=>'strict']));
cipherReject(fn()=>PhotoStorageCipher::open($raw,'fixture','2025-01-03','front','saved'));
cipherCheck(PhotoStorageCipher::open($stored,'fixture','2025-01-03','front','saved')===$raw);
PhotoStorageCipher::configure(['photo_cipher_keys'=>$config['photo_cipher_keys']]);
cipherCheck(PhotoStorageCipher::open($stored,'fixture','2025-01-03','front','saved')===$raw);
cipherReject(fn()=>PhotoStorageCipher::configure(['photo_cipher_mode'=>'write']));
PhotoStorageCipher::configure([]);
cipherReject(fn()=>PhotoStorageCipher::open($stored,'fixture','2025-01-03','front','saved'));
cipherCheck(PhotoStorageCipher::seal($raw,'fixture','2025-01-03','front','saved')===$raw);
echo "PHOTO_STORAGE_CIPHER_FIXTURE_OK\n";
