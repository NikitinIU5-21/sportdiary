<?php
declare(strict_types=1);
// Operational CLI diagnostic; never copy into the document root.
// Outputs only capability flags, document match flags and schema metadata.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
ini_set('display_errors','0');ini_set('log_errors','0');
function regSecurityCrypto():array{
    $aead=function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt');
    $stream=function_exists('sodium_crypto_secretstream_xchacha20poly1305_init_push');
    $roundtrip=false;
    if($aead&&$stream)try{
        $key=random_bytes(32);$nonce=random_bytes(24);$sample='synthetic-reg-check';
        $cipher=sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($sample,'probe',$nonce,$key);
        [$state,$header]=sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
        $frame=sodium_crypto_secretstream_xchacha20poly1305_push($state,$sample,'probe',SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL);
        $pull=sodium_crypto_secretstream_xchacha20poly1305_init_pull($header,$key);
        $roundtrip=sodium_crypto_aead_xchacha20poly1305_ietf_decrypt($cipher,'probe',$nonce,$key)===$sample&&sodium_crypto_secretstream_xchacha20poly1305_pull($pull,$frame,'probe')===[$sample,SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL];
        sodium_memzero($key);
    }catch(Throwable $e){}
    return ['phpVersion'=>PHP_VERSION,'sodiumAead'=>$aead,'sodiumSecretstream'=>$stream,'syntheticRoundtrip'=>$roundtrip,'pdoMysql'=>extension_loaded('pdo_mysql')];
}
function regSecurityDirectory(string $home):array{
    // Proposed directory, not created or populated by this check.
    $path=$home.'/.lift-security-keys';$real=realpath($path);
    $separate=$real!==false&&$real===$path&&is_dir($path)&&!is_link($path);
    $mode=$separate?fileperms($real):false;
    $private=$mode!==false&&($mode&0777)===0700&&(!function_exists('posix_geteuid')||fileowner($real)===posix_geteuid());
    return ['proposedKeyDirectoryExists'=>$separate,'proposedKeyDirectoryPrivate'=>$private];
}
function regLegalMatches(string $root,array $expected):array{
    $result=[];
    foreach($expected as $name=>$hash){
        $file=$root.'/legal/'.$name;
        $actual=is_file($file)&&!is_link($file)&&is_readable($file)?@hash_file('sha256',$file):false;
        $result[$name]=is_string($actual)&&hash_equals($hash,$actual);
    }
    return $result;
}
function regSecurityConfig(string $home):array{
    $file=$home.'/lift-diary-private/config.php';
    if(!is_file($file)||is_link($file)||!is_readable($file))throw new RuntimeException('Config unavailable');
    ob_start();
    try{$config=require $file;}finally{ob_end_clean();}
    if(!is_array($config))throw new RuntimeException('Config unavailable');
    return $config;
}
function regSecuritySchema(array $c):array{
    if(!extension_loaded('pdo_mysql'))return ['checked'=>false];
    $db=null;
    try{
        $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_TIMEOUT=>8,PDO::ATTR_EMULATE_PREPARES=>false,PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false]);
        $db->exec('START TRANSACTION READ ONLY');
        $q=$db->prepare("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE'");
        $result=['checked'=>true];
        foreach(['body_photos','body_drafts','body_photo_access','external_registration_consents','body_photo_consent_events'] as $name){$q->execute([$name]);$result[$name]=(int)$q->fetchColumn()===1;}
        $db->exec('ROLLBACK');return $result;
    }catch(Throwable $e){if($db)try{$db->exec('ROLLBACK');}catch(Throwable $ignored){}return ['checked'=>false];}
}
function regSecuritySelfTest():void{
    $crypto=regSecurityCrypto();
    if(!$crypto['syntheticRoundtrip'])throw new RuntimeException('Synthetic crypto failed');
    $dir=sys_get_temp_dir().'/reg-probe-'.bin2hex(random_bytes(8));mkdir($dir,0700);mkdir($dir.'/legal',0700);
    try{
        if(regSecurityDirectory($dir)['proposedKeyDirectoryExists'])throw new RuntimeException('Unexpected key directory');
        mkdir($dir.'/.lift-security-keys',0700);
        if(!regSecurityDirectory($dir)['proposedKeyDirectoryPrivate'])throw new RuntimeException('Private directory rejected');
        chmod($dir.'/.lift-security-keys',0755);clearstatcache();
        if(regSecurityDirectory($dir)['proposedKeyDirectoryPrivate'])throw new RuntimeException('Unsafe mode accepted');
        file_put_contents($dir.'/legal/consent.html','fixture');
        if(!regLegalMatches($dir,['consent.html'=>hash('sha256','fixture')])['consent.html'])throw new RuntimeException('Matching document rejected');
        if(regLegalMatches($dir,['consent.html'=>hash('sha256','different')])['consent.html'])throw new RuntimeException('Mismatched document accepted');
        if(regLegalMatches($dir,['photo-consent.html'=>hash('sha256','fixture')])['photo-consent.html'])throw new RuntimeException('Missing document accepted');
        echo "REG_SECURITY_PREFLIGHT_FIXTURE_OK\n";
    }finally{
        if(is_file($dir.'/legal/consent.html'))unlink($dir.'/legal/consent.html');
        if(is_dir($dir.'/.lift-security-keys'))rmdir($dir.'/.lift-security-keys');
        rmdir($dir.'/legal');rmdir($dir);
    }
}
try{
    if(($argv[1]??null)==='--self-test'){regSecuritySelfTest();exit;}
    $home=realpath((string)getenv('HOME'));
    if($home===false)throw new RuntimeException('Home unavailable');
    $root=$home.'/www/mysportdairy.ru';
    if(!is_dir($root)||!is_dir($home.'/lift-diary-private'))throw new RuntimeException('Project unavailable');
    $expected=['terms.html'=>'83365830d83962078f9720dbf318cc4476f7e7098c140942d1a392c07df98979','privacy.html'=>'5e097406d472841231a65aee73c4b988d25ee2737b9627afec19378fd116ca32','consent.html'=>'ebbf2f742e873292b8af454dc6a6290bfb2266fca38afb263a1ed177422ea670','oauth.html'=>'3ae614c7d3ca552fc98ed243ed4e71d81a18c47605dd5495fe76dc2da7e6d31a'];
    $config=regSecurityConfig($home);
    $flags=[];
    foreach(['external_registration_enabled','self_registration_enabled','registration_photo_consent_mode','photo_consent_management_enabled'] as $name)$flags[$name]=($config[$name]??false)===true;
    $mode=$config['photo_cipher_mode']??'off';
    $report=['crypto'=>regSecurityCrypto(),'keyDirectory'=>regSecurityDirectory($home),'publishedLegalV1'=>regLegalMatches($root,$expected),'photoConsentPageExists'=>is_file($root.'/legal/photo-consent.html'),'flags'=>$flags,'cipherMode'=>in_array($mode,['off','write','strict'],true)?$mode:'invalid','schema'=>regSecuritySchema($config),'webRuntimeChecked'=>false,'databaseRestoreTested'=>false];
    echo json_encode($report,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES)."\nREG_SECURITY_PREFLIGHT_READ_ONLY_OK\n";
    if(!$report['schema']['checked'])exit(1);
}catch(Throwable $e){fwrite(STDERR,"REG_SECURITY_PREFLIGHT_FAILED; details suppressed\n");exit(1);}
