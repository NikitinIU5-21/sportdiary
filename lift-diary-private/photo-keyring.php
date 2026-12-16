<?php
declare(strict_types=1);
// Only private server configuration may point here. Never expose a key or filename in responses.
function photoReadExternalKeyring(string $file,string $home): array {
    $fail=static function():never{throw new RuntimeException('Photo keyring unavailable or unsafe');};
    $homeReal=realpath($home);$real=realpath($file);
    if($homeReal===false||$real===false||$real!==$file||is_link($file)||!is_file($real))$fail();
    $dir=dirname($real);
    // Exact canonical path; must be below a separate, owner-only directory in the account home.
    if(!str_starts_with($dir,$homeReal.DIRECTORY_SEPARATOR)||$dir===$homeReal)$fail();
    foreach(['www','lift-diary-private','.lift-release-backups'] as $name){
        $root=$homeReal.DIRECTORY_SEPARATOR.$name;
        $actual=realpath($root);
        foreach(array_unique([$root,$actual?:$root]) as $blocked){
            if($dir===$blocked||str_starts_with($dir,$blocked.DIRECTORY_SEPARATOR))$fail();
        }
    }
    $ds=stat($dir);$fs=stat($real);
    if(!$ds||!$fs||($ds['mode']&0777)!==0700||($fs['mode']&0777)!==0600||$fs['nlink']!==1||$ds['uid']!==$fs['uid']||$fs['size']<2||$fs['size']>16384)$fail();
    if(function_exists('posix_geteuid')&&$fs['uid']!==posix_geteuid())$fail();
    $h=@fopen($real,'rb');
    if($h===false)$fail();
    try{
        $opened=fstat($h);
        if(!$opened||$opened['ino']!==$fs['ino']||$opened['dev']!==$fs['dev']||($opened['mode']&0777)!==0600)$fail();
        $raw=stream_get_contents($h,16385);
        if(!is_string($raw)||strlen($raw)>16384)$fail();
        $keys=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
        if(!is_array($keys)||array_is_list($keys)||count($keys)>32)$fail();
        return $keys;
    }catch(Throwable $e){$fail();}finally{fclose($h);}
}
