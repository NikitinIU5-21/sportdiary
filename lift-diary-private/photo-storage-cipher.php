<?php
declare(strict_types=1);
require_once __DIR__.'/photo-cipher.php';
require_once __DIR__.'/photo-keyring.php';

// Request-local configuration from private server config; no keys stored in Git.
// "off" remains compatible with legacy rows. "write" encrypts new writes and reads both formats.
// "strict" rejects plaintext on reads; use only after verified migration.
final class PhotoStorageCipher {
    private static array $keys=[];
    private static string $mode='off';
    private static ?string $active=null;
    public static function configure(array $config,bool $server=false): void {
        self::$keys=[];self::$mode='off';self::$active=null;
        $mode=$config['photo_cipher_mode']??'off';
        if(!in_array($mode,['off','write','strict'],true))throw new RuntimeException('Photo cipher configuration invalid');
        if($server&&array_key_exists('photo_cipher_keys',$config))throw new RuntimeException('Inline server photo keys are not permitted');
        $keys=$config['photo_cipher_keys']??[];
        if(array_key_exists('photo_cipher_keyring_file',$config)){
            if(!is_string($config['photo_cipher_keyring_file'])||array_key_exists('photo_cipher_keys',$config))throw new RuntimeException('Photo cipher configuration invalid');
            $keys=photoReadExternalKeyring($config['photo_cipher_keyring_file'],dirname(__DIR__));
        }
        if(!is_array($keys))throw new RuntimeException('Photo cipher configuration invalid');
        $decoded=[];
        foreach($keys as $id=>$encoded){
            if(!is_string($id)||!is_string($encoded))throw new RuntimeException('Photo cipher configuration invalid');
            $raw=base64_decode($encoded,true);
            if($raw===false)throw new RuntimeException('Photo cipher configuration invalid');
            photoCipherKey([$id=>$raw],$id);$decoded[$id]=$raw;
        }
        $active=$config['photo_cipher_active_key']??null;
        if($mode!=='off'){
            if(!is_string($active))throw new RuntimeException('Photo cipher configuration invalid');
            photoCipherKey($decoded,$active);
        }
        self::$keys=$decoded;self::$mode=$mode;self::$active=is_string($active)?$active:null;
    }
    public static function seal(string $plain,string $owner,string $day,string $pose,string $kind): string {
        if(self::$mode==='off')return $plain;
        return photoCipherSeal($plain,self::$keys,self::$active,photoCipherContext($owner,$day,$pose,$kind));
    }
    public static function open(string $stored,string $owner,string $day,string $pose,string $kind): string {
        if(str_starts_with($stored,PHOTO_CIPHER_MAGIC))return photoCipherOpen($stored,self::$keys,photoCipherContext($owner,$day,$pose,$kind));
        if(self::$mode==='strict'||!str_starts_with($stored,'RIFF')||substr($stored,8,4)!=='WEBP')throw new RuntimeException('Photo storage format invalid');
        return $stored;
    }
}
function photoStoredDraftRead(?string $json,string $owner,string $day): mixed {
    if($json===null)return null;
    $photos=json_decode($json,false,flags:JSON_THROW_ON_ERROR);
    if(!$photos instanceof stdClass)throw new RuntimeException('Photo draft format invalid');
    foreach(get_object_vars($photos) as $pose=>$value){
        if(!in_array($pose,['front','side','back'],true))throw new RuntimeException('Photo draft format invalid');
        if($value===null)continue;
        if(!is_string($value)||($raw=base64_decode($value,true))===false)throw new RuntimeException('Photo draft format invalid');
        $photos->$pose=base64_encode(PhotoStorageCipher::open($raw,$owner,$day,$pose,'draft'));
    }
    return $photos;
}
function photoStoredDraftEncode(string $raw,string $owner,string $day,string $pose): string {
    return base64_encode(PhotoStorageCipher::seal($raw,$owner,$day,$pose,'draft'));
}
