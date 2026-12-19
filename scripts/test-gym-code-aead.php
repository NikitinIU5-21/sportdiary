<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/gym-club-access.php';
function verifyAead(bool $ok): void {if(!$ok)throw new RuntimeException('AEAD regression failed');}
function rejectsAead(callable $fn): void {try{$fn();}catch(RuntimeException $e){return;}throw new RuntimeException('Expected AEAD rejection');}
$key=random_bytes(32);$code='К7М2Р9';
$a=gymAccessEncryptCode($code,$key);$b=gymAccessEncryptCode($code,$key);
verifyAead($a!==$b&&strlen($a)<=128);
verifyAead(gymAccessDecryptCode($a,$key)===$code);
verifyAead(gymAccessDecryptCode(null,$key)===null);
rejectsAead(fn()=>gymAccessDecryptCode($a,random_bytes(32)));
rejectsAead(fn()=>gymAccessDecryptCode($a,''));
foreach([0,1,13,29] as $i){$bad=$a;$bad[$i]=chr(ord($bad[$i])^1);rejectsAead(fn()=>gymAccessDecryptCode($bad,$key));}
rejectsAead(fn()=>gymAccessDecryptCode(substr($a,0,20),$key));
echo "GYM_CODE_AEAD_OK\n";
