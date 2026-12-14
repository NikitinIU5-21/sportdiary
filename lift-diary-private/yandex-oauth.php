<?php
declare(strict_types=1);
// Server-side OAuth transport only. No account creation or live route in this stage.
const YANDEX_ID_CALLBACK = 'https://mysportdiary.ru/api/auth/yandex/callback';

function yandexBase64Url(string $bytes): string {
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function yandexOAuthAttempt(): array {
    return ['state'=>yandexBase64Url(random_bytes(32)), 'verifier'=>yandexBase64Url(random_bytes(32)), 'expires'=>time()+600];
}

function yandexValidClientId(string $id): bool {
    return preg_match('/^[a-zA-Z0-9_-]{1,128}$/D',$id)===1;
}

function yandexAuthorizationUrl(string $clientId,array $attempt): string {
    if(!yandexValidClientId($clientId)||!preg_match('/^[a-zA-Z0-9_-]{43}$/D',$attempt['verifier']??'')||
       !preg_match('/^[a-zA-Z0-9_-]{43}$/D',$attempt['state']??'')) throw new InvalidArgumentException('Invalid OAuth attempt');
    return 'https://oauth.yandex.ru/authorize?'.http_build_query([
        'response_type'=>'code','client_id'=>$clientId,'redirect_uri'=>YANDEX_ID_CALLBACK,
        'scope'=>'login:info','optional_scope'=>'login:email','state'=>$attempt['state'],
        'code_challenge'=>yandexBase64Url(hash('sha256',$attempt['verifier'],true)), 'code_challenge_method'=>'S256',
    ],'', '&',PHP_QUERY_RFC3986);
}

// Caller must consume server-side session attempt BEFORE invoking this function.
function yandexCallbackCode(array $attempt,array $query,int $now): string {
    $expected=$attempt['state']??null;$actual=$query['state']??null;
    $code=$query['code']??null;$expires=$attempt['expires']??null;
    if(!is_string($expected)||!is_string($actual)||!hash_equals($expected,$actual)||
       !is_int($expires)||$expires<=$now||array_key_exists('error',$query)||
       !is_string($code)||!preg_match('/^[!-~]{1,1024}$/D',$code)) {
        throw new RuntimeException('OAuth attempt invalid or expired');
    }
    return $code;
}

function yandexRequestJson(string $endpoint,?array $form=null,?string $token=null): array {
    // Fixed endpoints only, never follow redirects or put tokens in URLs.
    $urls=['token'=>'https://oauth.yandex.ru/token','info'=>'https://login.yandex.ru/info?format=json'];
    if(!isset($urls[$endpoint])) throw new InvalidArgumentException('Unknown OAuth endpoint');
    $ch=curl_init($urls[$endpoint]);
    if($ch===false) throw new RuntimeException('OAuth transport unavailable');
    $headers=['Accept: application/json'];
    if($form!==null) $headers[]='Content-Type: application/x-www-form-urlencoded';
    if($token!==null){
        if(!preg_match('/^[!-~]{1,4096}$/D',$token)) throw new RuntimeException('Invalid OAuth token');
        $headers[]='Authorization: OAuth '.$token;
    }
    $body='';
    try {
        $options=[CURLOPT_HTTPHEADER=>$headers,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
            CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>12,
            CURLOPT_WRITEFUNCTION=>static function($ch,string $chunk)use(&$body):int{
                if(strlen($body)+strlen($chunk)>65536)return 0;
                $body.=$chunk;return strlen($chunk);
            }];
        if($form!==null){$options[CURLOPT_POST]=true;$options[CURLOPT_POSTFIELDS]=http_build_query($form,'','&',PHP_QUERY_RFC3986);}
        curl_setopt_array($ch,$options);
        if(curl_exec($ch)!==true||curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200)
            throw new RuntimeException('Yandex ID request failed');
        $result=json_decode($body,true);
        if(!is_array($result)||isset($result['error'])) throw new RuntimeException('Invalid Yandex ID response');
        return $result;
    }finally{curl_close($ch);}
}

function yandexIdentity(array $profile,string $clientId): array {
    $id=$profile['id']??null;
    if(!is_string($id)||!preg_match('/^[0-9]{1,64}$/D',$id)||($profile['client_id']??null)!==$clientId)
        throw new RuntimeException('Invalid Yandex ID identity');
    $name=$profile['first_name']??null;
    $email=$profile['default_email']??null;
    return ['provider'=>'yandex','subject'=>$id,
        'firstName'=>is_string($name)&&strlen($name)<=240?$name:null,
        'email'=>is_string($email)&&strlen($email)<=254&&filter_var($email,FILTER_VALIDATE_EMAIL)?$email:null];
}

function yandexExchangeIdentity(string $clientId,string $code,string $verifier,?string $secret=null): array {
    if(!yandexValidClientId($clientId)||!preg_match('/^[a-zA-Z0-9_-]{43}$/D',$verifier)||
       !preg_match('/^[!-~]{1,1024}$/D',$code))throw new InvalidArgumentException('Invalid OAuth exchange');
    $form=['grant_type'=>'authorization_code','client_id'=>$clientId,'code'=>$code,'code_verifier'=>$verifier];
    if(is_string($secret)&&$secret!=='')$form['client_secret']=$secret;
    $response=yandexRequestJson('token',$form);
    $token=$response['access_token']??null;
    if(!is_string($token)||$token==='')throw new RuntimeException('Missing OAuth token');
    // No persistent access/refresh tokens needed to sign in.
    return yandexIdentity(yandexRequestJson('info',null,$token),$clientId);
}
