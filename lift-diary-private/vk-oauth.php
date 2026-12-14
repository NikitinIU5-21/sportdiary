<?php
declare(strict_types=1);
// Server-side VK ID OAuth 2.1 transport. No SDK, browser tokens or live routes.
const VK_ID_CLIENT = '54965517';
const VK_ID_CALLBACK = 'https://mysportdiary.ru/api/auth/vk/callback';
const VK_ID_HOST = 'https://id.vk.ru';

function vkIdBase64Url(string $bytes): string {
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function vkIdAttempt(): array {
    return ['state'=>vkIdBase64Url(random_bytes(32)), 'verifier'=>vkIdBase64Url(random_bytes(32)), 'expires'=>time()+600];
}

function vkIdValidNonce(mixed $value): bool {
    return is_string($value)&&preg_match('/^[a-zA-Z0-9_-]{43}$/D',$value)===1;
}

function vkIdOpaque(mixed $value,int $limit): bool {
    return is_string($value)&&strlen($value)<=$limit&&preg_match('/^[!-~]+$/D',$value)===1;
}

function vkIdAuthorizationUrl(array $attempt): string {
    if(!vkIdValidNonce($attempt['state']??null)||!vkIdValidNonce($attempt['verifier']??null))
        throw new InvalidArgumentException('Invalid VK ID attempt');
    return VK_ID_HOST.'/authorize?'.http_build_query([
        'response_type'=>'code','client_id'=>VK_ID_CLIENT,'redirect_uri'=>VK_ID_CALLBACK,
        'scope'=>'','state'=>$attempt['state'],
        'code_challenge'=>vkIdBase64Url(hash('sha256',$attempt['verifier'],true)),
        'code_challenge_method'=>'s256',
    ],'', '&',PHP_QUERY_RFC3986);
}

// Caller must consume the stored attempt before processing the callback.
function vkIdExchangeForm(array $attempt,array $query,int $now): array {
    $expected=$attempt['state']??null;$actual=$query['state']??null;
    $expires=$attempt['expires']??null;
    if(!vkIdValidNonce($expected)||!is_string($actual)||!hash_equals($expected,$actual)||
        !is_int($expires)||$expires<=$now||array_key_exists('error',$query)||
        !vkIdOpaque($query['code']??null,2048)||!vkIdOpaque($query['device_id']??null,1024)||
        !vkIdValidNonce($attempt['verifier']??null))
        throw new RuntimeException('Invalid or expired VK ID callback');
    return [
        'grant_type'=>'authorization_code','client_id'=>VK_ID_CLIENT,'redirect_uri'=>VK_ID_CALLBACK,
        'code'=>$query['code'],'device_id'=>$query['device_id'],'code_verifier'=>$attempt['verifier'],
        'state'=>$expected,
    ];
}

function vkIdRequestJson(string $endpoint,array $form): array {
    $paths=['token'=>'/oauth2/auth','info'=>'/oauth2/user_info'];
    if(!isset($paths[$endpoint]))throw new InvalidArgumentException('Unknown VK ID endpoint');
    $ch=curl_init(VK_ID_HOST.$paths[$endpoint]);
    if($ch===false)throw new RuntimeException('VK ID transport unavailable');
    $body='';
    try{
        $options=[
            CURLOPT_HTTPHEADER=>['Accept: application/json','Content-Type: application/x-www-form-urlencoded'],
            CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query($form,'','&',PHP_QUERY_RFC3986),
            CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
            CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,
            CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>12,
            CURLOPT_WRITEFUNCTION=>static function($ch,string $chunk)use(&$body):int{
                if(strlen($body)+strlen($chunk)>65536)return 0;
                $body.=$chunk;return strlen($chunk);
            },
        ];
        if(!curl_setopt_array($ch,$options)||curl_exec($ch)!==true||curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200)
            throw new RuntimeException('VK ID request failed');
        $result=json_decode($body,true,512,JSON_BIGINT_AS_STRING);
        if(!is_array($result)||array_key_exists('error',$result))throw new RuntimeException('Invalid VK ID response');
        return $result;
    }finally{curl_close($ch);}
}

function vkIdSubject(mixed $id): string {
    if(is_int($id)&&$id>0)$id=(string)$id;
    if(!is_string($id)||!preg_match('/^[1-9][0-9]{0,63}$/D',$id))throw new RuntimeException('Invalid VK ID subject');
    return $id;
}

function vkIdToken(array $response,string $state): array {
    if(array_key_exists('error',$response)||!vkIdValidNonce($state)||!is_string($response['state']??null)||
        !hash_equals($state,$response['state'])||!vkIdOpaque($response['access_token']??null,8192))
        throw new RuntimeException('Invalid VK ID token response');
    return ['access_token'=>$response['access_token'],'subject'=>vkIdSubject($response['user_id']??null)];
}

function vkIdIdentity(array $response,string $expectedSubject): array {
    $profile=$response['user']??null;
    if(array_key_exists('error',$response)||!is_array($profile)||
        vkIdSubject($profile['user_id']??null)!==$expectedSubject)
        throw new RuntimeException('VK ID profile mismatch');
    $name=$profile['first_name']??null;
    // Do not request or retain phone, email, birthday, photo or refresh token.
    return ['provider'=>'vk','subject'=>$expectedSubject,
        'firstName'=>is_string($name)&&strlen($name)<=240?$name:null];
}

function vkIdExchangeIdentity(array $attempt,array $query,int $now): array {
    $form=vkIdExchangeForm($attempt,$query,$now);
    $token=vkIdToken(vkIdRequestJson('token',$form),$form['state']);
    return vkIdIdentity(vkIdRequestJson('info',['client_id'=>VK_ID_CLIENT,'access_token'=>$token['access_token']]),$token['subject']);
}
