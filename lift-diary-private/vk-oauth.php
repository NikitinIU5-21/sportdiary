<?php
declare(strict_types=1);
// Transport only. Do not mount until the exact callback is registered and
// server-side pending session/identity integration is tested.
require_once __DIR__.'/yandex-oauth.php';
const VK_ID_CLIENT = '54965517';
const VK_ID_ORIGIN = 'https://id.vk.ru';
const VK_ID_CALLBACK = 'https://mysportdiary.ru/api/auth/vk/callback';

function vkOAuthAttempt(): array {
    $a=yandexOAuthAttempt();$a['provider']='vk';return $a;
}

function vkAuthorizationUrl(array $attempt): string {
    if(($attempt['provider']??null)!=='vk'||!is_string($attempt['state']??null)||!is_string($attempt['verifier']??null)
        ||!preg_match('/^[a-zA-Z0-9_-]{43}$/D',$attempt['state'])||!preg_match('/^[a-zA-Z0-9_-]{43}$/D',$attempt['verifier']))
        throw new InvalidArgumentException('Invalid VK attempt');
    return VK_ID_ORIGIN.'/authorize?'.http_build_query([
        'response_type'=>'code','client_id'=>VK_ID_CLIENT,'redirect_uri'=>VK_ID_CALLBACK,
        'state'=>$attempt['state'],'code_challenge'=>yandexBase64Url(hash('sha256',$attempt['verifier'],true)),
        'code_challenge_method'=>'s256','scope'=>'',
    ],'','&',PHP_QUERY_RFC3986);
}

function vkCallbackFields(array $attempt,array $query,int $now): array {
    if(($attempt['provider']??null)!=='vk')throw new RuntimeException('Invalid VK attempt');
    $code=yandexCallbackCode($attempt,$query,$now);
    $device=$query['device_id']??null;
    if(!is_string($device)||!preg_match('/^[!-~]{1,512}$/D',$device))
        throw new RuntimeException('Invalid VK device');
    return ['code'=>$code,'device_id'=>$device];
}

function vkRequestJson(string $endpoint,array $form): array {
    $paths=['token'=>'/oauth2/auth','info'=>'/oauth2/user_info'];
    if(!isset($paths[$endpoint]))throw new InvalidArgumentException('Unknown VK endpoint');
    $ch=curl_init(VK_ID_ORIGIN.$paths[$endpoint]);
    if($ch===false)throw new RuntimeException('VK transport unavailable');
    $body='';
    try{
        curl_setopt_array($ch,[CURLOPT_HTTPHEADER=>['Accept: application/json','Content-Type: application/x-www-form-urlencoded'],
            CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query($form,'','&',PHP_QUERY_RFC3986),
            CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,
            CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>12,
            CURLOPT_WRITEFUNCTION=>static function($ch,string $chunk)use(&$body):int{
                if(strlen($body)+strlen($chunk)>65536)return 0;
                $body.=$chunk;return strlen($chunk);
            }]);
        if(curl_exec($ch)!==true||curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200)
            throw new RuntimeException('VK request failed');
        $r=json_decode($body,true,512,JSON_BIGINT_AS_STRING);
        if(!is_array($r)||array_key_exists('error',$r))throw new RuntimeException('Invalid VK response');
        return $r;
    }finally{curl_close($ch);}
}

function vkSubject(mixed $id): string {
    if(is_int($id)&&$id>0)$id=(string)$id;
    if(!is_string($id)||!preg_match('/^[1-9][0-9]{0,63}$/D',$id))throw new RuntimeException('Invalid VK subject');
    return $id;
}

function vkVerifiedToken(array $response,string $state): array {
    if(!is_string($response['state']??null)||!hash_equals($state,$response['state']))
        throw new RuntimeException('VK token state mismatch');
    $token=$response['access_token']??null;
    if(!is_string($token)||!preg_match('/^[!-~]{1,8192}$/D',$token))throw new RuntimeException('Invalid VK token');
    return ['token'=>$token,'subject'=>vkSubject($response['user_id']??null)];
}

function vkIdentity(array $response,string $tokenSubject): array {
    $user=$response['user']??null;
    if(!is_array($user)||vkSubject($user['user_id']??null)!==$tokenSubject)
        throw new RuntimeException('VK identity mismatch');
    $name=$user['first_name']??null;
    return ['provider'=>'vk','subject'=>$tokenSubject,'firstName'=>is_string($name)&&strlen($name)<=240?$name:null];
}

function vkExchangeIdentity(array $attempt,array $query,int $now): array {
    vkAuthorizationUrl($attempt); // validates provider, state and verifier
    $fields=vkCallbackFields($attempt,$query,$now);
    $response=vkRequestJson('token',[
        'grant_type'=>'authorization_code','client_id'=>VK_ID_CLIENT,'redirect_uri'=>VK_ID_CALLBACK,
        'code'=>$fields['code'],'device_id'=>$fields['device_id'],'code_verifier'=>$attempt['verifier'],'state'=>$attempt['state'],
    ]);
    $verified=vkVerifiedToken($response,$attempt['state']);
    // No browser-provided identity, no decoding unverified ID tokens, no stored access tokens.
    $info=vkRequestJson('info',['client_id'=>VK_ID_CLIENT,'access_token'=>$verified['token']]);
    return vkIdentity($info,$verified['subject']);
}
