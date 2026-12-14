<?php
declare(strict_types=1);
// No legal documents are invented or implicitly approved by this module.
function externalRegistrationDocuments(array $config,?string $webRoot=null): ?array {
    if(($config['external_registration_enabled']??false)!==true)return null;
    $version=$config['external_registration_version']??null;
    $approved=$config['external_registration_hashes']??null;
    if(!is_string($version)||!preg_match('/^[a-zA-Z0-9._-]{1,48}$/D',$version)||!is_array($approved))return null;
    $paths=['terms'=>'/legal/terms.html','privacy'=>'/legal/privacy.html','consent'=>'/legal/consent.html'];
    $webRoot??=dirname(__DIR__).'/www/mysportdairy.ru';
    $hashes=[];
    foreach($paths as $key=>$path){
        $file=$webRoot.$path;
        if(!is_file($file)||!is_readable($file)||filesize($file)===0||!is_string($approved[$key]??null))return null;
        $hash=hash_file('sha256',$file);
        if(!is_string($hash)||!hash_equals($approved[$key],$hash))return null;
        $hashes[$key]=$hash;
    }
    return ['version'=>$version,'paths'=>$paths,'hashes'=>$hashes,'revision'=>hash('sha256',$version.':'.implode(':',$hashes))];
}

function externalRegistrationProof(array $body,?array $documents): array {
    $expected=['confirm','consent','firstName','login','password','privacy','revision','terms','version'];
    $keys=array_keys($body);sort($keys);
    if($documents===null||$keys!==$expected||($body['version']??null)!==$documents['version']||($body['revision']??null)!==$documents['revision']
        ||($body['terms']??null)!==true||($body['privacy']??null)!==true||($body['consent']??null)!==true)
        throw new DomainException('Registration documents not accepted or changed');
    foreach(['firstName','login','password','confirm'] as $key)if(!is_string($body[$key]))throw new DomainException('Invalid registration');
    if($body['password']!==$body['confirm'])throw new DomainException('Password confirmation mismatch');
    return ['version'=>$documents['version'],'hashes'=>$documents['hashes'],'revision'=>$documents['revision'],'terms'=>true,'privacy'=>true,'consent'=>true];
}
