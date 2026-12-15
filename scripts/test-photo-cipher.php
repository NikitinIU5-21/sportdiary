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
