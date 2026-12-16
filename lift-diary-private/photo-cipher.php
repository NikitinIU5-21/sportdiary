<?php
declare(strict_types=1);
// Candidate cryptographic primitive; deliberately not wired to production readers/writers.
// Keyring: map of non-secret key identifiers to raw 32-byte keys, loaded outside webroot.
const PHOTO_CIPHER_MAGIC = "MSDP\x01";
function photoCipherKey(array $keys,string $id): string {
    if(!function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt'))throw new RuntimeException('Photo encryption unavailable');
    if(!preg_match('/^[A-Za-z0-9_-]{1,32}$/D',$id)||!isset($keys[$id])||!is_string($keys[$id])||strlen($keys[$id])!==32)throw new RuntimeException('Photo encryption key unavailable');
    return $keys[$id];
}
function photoCipherContext(string $owner,string $day,string $pose,string $kind): string {
    if(!preg_match('/^[A-Za-z0-9~._-]{1,48}$/D',$owner)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)||!in_array($pose,['front','side','back'],true)||!in_array($kind,['saved','draft'],true))throw new InvalidArgumentException('Invalid photo context');
    return implode("\0",['mysportdiary-photo-v1',$owner,$day,$pose,$kind]);
}
function photoCipherSeal(string $plain,array $keys,string $id,string $context): string {
    $key=photoCipherKey($keys,$id);
    if(strlen($plain)<1||strlen($plain)>3145728||$context==='')throw new InvalidArgumentException('Invalid photo payload');
    $header=PHOTO_CIPHER_MAGIC.chr(strlen($id)).$id;
    $nonce=random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
    return $header.$nonce.sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($plain,$header."\0".$context,$nonce,$key);
}
function photoCipherOpen(string $blob,array $keys,string $context): string {
    if(!str_starts_with($blob,PHOTO_CIPHER_MAGIC)||strlen($blob)<47||strlen($blob)>3145820||$context==='')throw new RuntimeException('Invalid photo envelope');
    $n=ord($blob[5]);if($n<1||$n>32||strlen($blob)<6+$n+24+16+1)throw new RuntimeException('Invalid photo envelope');
    $id=substr($blob,6,$n);$header=substr($blob,0,6+$n);$key=photoCipherKey($keys,$id);
    $nonce=substr($blob,6+$n,24);$cipher=substr($blob,6+$n+24);
    $plain=sodium_crypto_aead_xchacha20poly1305_ietf_decrypt($cipher,$header."\0".$context,$nonce,$key);
    if($plain===false||strlen($plain)<1||strlen($plain)>3145728)throw new RuntimeException('Photo authentication failed');
    return $plain;
}
