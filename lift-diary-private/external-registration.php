<?php
declare(strict_types=1);
// No legal documents are invented or implicitly approved by this module.
// A separately approved photo document must never be substituted by general consent.
function approvedPhotoConsentDocument(array $config,?string $webRoot=null): ?array {
    $version=$config['photo_consent_document_version']??null;
    $approved=$config['photo_consent_document_hash']??null;
    if(!is_string($version)||!preg_match('/^[a-zA-Z0-9._-]{1,48}$/D',$version)||!is_string($approved)||!preg_match('/^[a-f0-9]{64}$/D',$approved))return null;
    $webRoot??=dirname(__DIR__).'/www/mysportdairy.ru';
    $path='/legal/photo-consent.html';$file=$webRoot.$path;
    if(!is_file($file)||!is_readable($file)||filesize($file)===0)return null;
    $hash=hash_file('sha256',$file);
    if(!is_string($hash)||!hash_equals($approved,$hash))return null;
    $general=$webRoot.'/legal/consent.html';
    if(is_file($general)&&is_readable($general)&&hash_file('sha256',$general)===$hash)return null;
    if(($config['external_registration_hashes']['consent']??null)===$hash)return null;
    return ['version'=>$version,'paths'=>['consent'=>$path],'hashes'=>['consent'=>$hash],
        'revision'=>hash('sha256','photo-consent:'.$version.':'.$hash)];
}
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
    // Only enable after independent approval of contractual basis and a dedicated photo consent document.
    $photoMode=($config['registration_photo_consent_mode']??false)===true;
    $photoDocument=null;
    if($photoMode){
        $photoDocument=approvedPhotoConsentDocument($config,$webRoot);
        if($photoDocument===null||!is_string($config['registration_photo_consent_hash']??null)||!hash_equals($photoDocument['hashes']['consent'],$config['registration_photo_consent_hash']))return null;
        $paths['consent']=$photoDocument['paths']['consent'];
        $hashes['generalConsent']=$hashes['consent'];
        $hashes['consent']=$photoDocument['hashes']['consent'];
    }
    return ['version'=>$version,'paths'=>$paths,'hashes'=>$hashes,'consentMode'=>$photoMode?'optional-photo':'required-general',
        'photoDocument'=>$photoDocument,
        'revision'=>hash('sha256',$version.':'.implode(':',$hashes).($photoMode?':optional-photo:'.$photoDocument['revision']:''))];
}

function externalRegistrationProof(array $body,?array $documents): array {
    $expected=['confirm','consent','firstName','login','password','privacy','revision','terms','version'];
    $keys=array_keys($body);sort($keys);
    $photoMode=($documents['consentMode']??null)==='optional-photo';
    if($documents===null||$keys!==$expected||($body['version']??null)!==$documents['version']||($body['revision']??null)!==$documents['revision']
        ||($body['terms']??null)!==true||($body['privacy']??null)!==true||!is_bool($body['consent']??null)||(!$photoMode&&$body['consent']!==true))
        throw new DomainException('Registration documents not accepted or changed');
    foreach(['firstName','login','password','confirm'] as $key)if(!is_string($body[$key]))throw new DomainException('Invalid registration');
    if($body['password']!==$body['confirm'])throw new DomainException('Password confirmation mismatch');
    return ['version'=>$documents['version'],'hashes'=>$documents['hashes'],'revision'=>$documents['revision'],'terms'=>true,'privacy'=>true,'consent'=>$body['consent'],'photoConsent'=>$photoMode&&$body['consent']===true,'consentMode'=>$photoMode?'optional-photo':'required-general','photoDocument'=>$documents['photoDocument']??null];
}
