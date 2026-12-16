<?php
declare(strict_types=1);
require_once __DIR__.'/yandex-probe.php';
require_once __DIR__.'/yandex-accounts.php';
require_once __DIR__.'/vk-oauth.php';
require_once __DIR__.'/external-registration.php';
require_once __DIR__.'/oauth-notice.php';

// Separate opt-in from diagnostic mode. Do not enable until schema, HTTP
// acceptance and production domain have been verified.
function yandexLoginEnabled(array $config,array $server): bool {
    return ($config['yandex_login_enabled']??false)===true
        && ($config['yandex_oauth_probe_enabled']??false)===false
        && ($config['origin']??null)===YANDEX_ID_ORIGIN
        && ($server['HTTP_HOST']??'')==='mysportdiary.ru'
        && ($server['HTTPS']??'')==='on';
}

function yandexBrowserAccount(PDO $db): ?array {
    $cookie=$_COOKIE['lift_session']??null;
    if(!is_string($cookie)||!preg_match('/^[0-9a-f]{64}$/D',$cookie))return null;
    $token=hash('sha256',$cookie);
    $a=query($db,'SELECT a.* FROM sessions s JOIN accounts a ON a.login=s.login AND a.generation=s.generation WHERE s.token=? AND s.expires>? AND a.active=1',$token,nowMs())->fetch();
    return $a?['account'=>$a,'token'=>$token]:null;
}

function yandexBindingMatches(array $pending,?array $browser): bool {
    if(($pending['mode']??null)==='login')return $browser===null;
    if(($pending['mode']??null)!=='link'||$browser===null)return false;
    return is_string($pending['token']??null)&&hash_equals($pending['token'],$browser['token'])
        && ($pending['owner']??null)===$browser['account']['login']
        && ($pending['generation']??null)===(int)$browser['account']['generation']
        && yandexAccountAllowed($browser['account']);
}

function yandexLiveBody(): array {
    $raw=file_get_contents('php://input',false,null,0,4097);
    if(!is_string($raw)||strlen($raw)>4096)throw new DomainException('Invalid request');
    $b=json_decode($raw);
    if(!$b instanceof stdClass)throw new DomainException('Invalid request');
    return get_object_vars($b);
}

function externalLoginEnabled(array $config,array $server,string $provider): bool {
    if($provider==='yandex')return yandexLoginEnabled($config,$server);
    return $provider==='vk'&&($config['vk_login_enabled']??false)===true
        && ($config['origin']??null)===YANDEX_ID_ORIGIN
        && ($server['HTTP_HOST']??'')==='mysportdiary.ru'&&($server['HTTPS']??'')==='on';
}

function externalLiveEndpoint(array $config,string $path,string $provider): void {
    header('Cache-Control: no-store');
    header('Referrer-Policy: no-referrer');
    $notice=externalOAuthNotice($config);
    $enabled=externalLoginEnabled($config,$_SERVER,$provider)&&$notice!==null;
    $method=$_SERVER['REQUEST_METHOD']??'';
    $prefix='/api/auth/'.$provider.'/';
    $cookie=externalOAuthCookie($provider);
    $pilot=in_array($path,[$prefix.'test-status',$prefix.'test-start',$prefix.'test-finish',$prefix.'test-cancel'],true);
    // Status/start/finish/cancel are explicitly separated; callback is shared and uses stored context.
    if($pilot)$path=$prefix.substr($path,strlen($prefix)+5);
    if($path===$prefix.'status'&&$method==='GET'&&!$enabled){respond(['enabled'=>false]);return;}
    if(!$enabled){fail('Этот способ входа пока недоступен.',404);return;}
    if(!in_array($method,['GET','POST'],true)||($method==='POST'&&!yandexProbeStartAllowed($_SERVER))){
        fail('Недопустимый источник запроса.',403);return;
    }
    $db=connectDatabase($config);
    if($path===$prefix.'start'&&$method==='POST'){
        try{$b=yandexLiveBody();}catch(DomainException $e){fail('Некорректный запрос.');return;}
        $mode=$b['mode']??null;
        $browser=yandexBrowserAccount($db);
        if(!externalOAuthStartProof($b,$notice)||!is_string($mode)
            ||!externalOAuthModeAllowed($config,$mode,$browser['account']['login']??null,$pilot)
            ||($pilot&&externalRegistrationDocuments($config)===null)
            ||($mode==='login'&&$browser!==null)||($mode==='link'&&($browser===null||!yandexAccountAllowed($browser['account'])))){
            fail('Действие недоступно для текущего аккаунта.',403);return;
        }
        if(yandexProbeRateLimited($db,$_SERVER['REMOTE_ADDR']??'unknown')){fail('Слишком много попыток.',429);return;}
        yandexProbeSession($provider);
        if(!session_regenerate_id(true)){session_write_close();fail('Не удалось начать вход.',503);return;}
        $attempt=$provider==='vk'?vkOAuthAttempt():yandexOAuthAttempt();$attempt['provider']=$provider;$attempt['mode']=$mode;$attempt['noticeRevision']=$notice['revision'];$attempt['pilot']=$pilot;
        if($mode==='link'){
            $attempt['token']=$browser['token'];$attempt['owner']=$browser['account']['login'];
            $attempt['generation']=(int)$browser['account']['generation'];
        }
        $_SESSION=['attempt'=>$attempt];session_write_close();
        respond(['authorizationUrl'=>$provider==='vk'?vkAuthorizationUrl($attempt):yandexAuthorizationUrl(YANDEX_ID_CLIENT,$attempt)]);return;
    }
    if($path===$prefix.'status'&&$method==='GET'){
        $browser=yandexBrowserAccount($db);
        $mode=$browser===null?'login':'link';
        if(!externalOAuthModeAllowed($config,$mode,$browser['account']['login']??null,$pilot)
            ||($pilot&&externalRegistrationDocuments($config)===null)
            ||($browser!==null&&!yandexAccountAllowed($browser['account']))){
            respond(['enabled'=>false]);return;
        }
        $linked=false;
        if($browser&&yandexAccountAllowed($browser['account'])){
            $linked=(bool)query($db,'SELECT 1 FROM external_identities WHERE owner=? AND provider=?',$browser['account']['login'],$provider)->fetchColumn();
        }
        $pending=null;
        if(isset($_COOKIE[$cookie])){
            yandexProbeSession($provider);$p=$_SESSION['pending']??null;
            if(is_array($p)&&($p['identity']['provider']??null)===$provider&&($p['expires']??0)>time()&&yandexBindingMatches($p,$browser)&&(($p['pilot']??false)===true)===$pilot&&externalOAuthAttemptAllowed($config,$p,$notice)){
                $pending=['mode'=>$p['mode'],'ready'=>true];
                if($p['mode']==='login'){
                    try{
                        $pending['linked']=externalAccount($db,$p['identity'])!==null;
                        if(!$pending['linked']){
                            $documents=externalRegistrationDocuments($config);
                            if($documents!==null){
                                $pending['registration']=['version'=>$documents['version'],'revision'=>$documents['revision'],'paths'=>$documents['paths'],'consentMode'=>$documents['consentMode']];
                            }
                        }
                    }catch(DomainException $e){$pending['linked']=false;}
                }
            }
            $error=($_SESSION['failed']??false)===true;unset($_SESSION['failed']);
            session_write_close();
        }
        respond(['enabled'=>true,'linked'=>$linked,'pending'=>$pending,'failed'=>$error??false,'notice'=>$notice]);return;
    }
    if(!isset($_COOKIE[$cookie])){fail('Начни вход заново.',400);return;}
    if($path===$prefix.'callback'&&$method==='GET'){
        // Strict application cookie need not be present on the cross-site callback.
        // Never issue an application session here; the same-origin finish rechecks it.
        yandexProbeSession($provider);$attempt=yandexProbeConsume($_SESSION);
        if(($attempt['provider']??null)!==$provider||!externalOAuthAttemptAllowed($config,$attempt,$notice)){
            session_write_close();header('Location: /',true,303);return;
        }
        $marker=bin2hex(random_bytes(16));$_SESSION=['exchange'=>$marker];session_write_close();
        $pending=null;
        try{
            if(!in_array($attempt['mode']??null,['login','link'],true))throw new RuntimeException('Invalid attempt');
            if($provider==='vk')$identity=vkExchangeIdentity($attempt,$_GET,time());
            else{
                $code=yandexCallbackCode($attempt,$_GET,time());
                $identity=yandexExchangeIdentity(YANDEX_ID_CLIENT,$code,$attempt['verifier']);
            }
            if(($identity['provider']??null)!==$provider)throw new RuntimeException('Provider mismatch');
            $pending=array_intersect_key($attempt,array_flip(['mode','token','owner','generation','noticeRevision','pilot']));
            $pending['identity']=['provider'=>$provider,'subject'=>externalSubject($identity)];
            $pending['expires']=time()+300;
        }catch(Throwable $e){error_log('External login exchange failed: '.$e::class);}
        if(!session_start()){fail('Не удалось завершить вход.',503);return;}
        if(($_SESSION['exchange']??null)===$marker)$_SESSION=$pending===null?['failed'=>true]:['pending'=>$pending];
        session_write_close();
        header('Location: '.(($attempt['pilot']??false)===true?'/test-registration':'/'.(($attempt['mode']??null)==='link'?'#settings-account':'')),true,303);return;
    }
    if(in_array($path,[$prefix.'finish',$prefix.'cancel'],true)&&$method==='POST'){
        try{$b=yandexLiveBody();}catch(DomainException $e){fail('Некорректный запрос.');return;}
        yandexProbeSession($provider);$p=$_SESSION['pending']??null;
        if(is_array($p)&&(($p['pilot']??false)===true)!==$pilot){session_write_close();fail('Начни вход заново на исходной странице.',409);return;}
        $_SESSION=[];session_write_close();
        if($path===$prefix.'cancel'){respond(['ok'=>true]);return;}
        $browser=yandexBrowserAccount($db);
        if(!is_array($p)||($p['identity']['provider']??null)!==$provider||($p['expires']??0)<=time()||!yandexBindingMatches($p,$browser)||!externalOAuthAttemptAllowed($config,$p,$notice)){
            fail('Попытка истекла или сменился аккаунт. Начни заново.',409);return;
        }
        if(yandexProbeRateLimited($db,$_SERVER['REMOTE_ADDR']??'unknown')){fail('Слишком много попыток.',429);return;}
        try{
            if($p['mode']==='login'){
                if($pilot&&externalRegistrationDocuments($config)===null){fail('Тестовая регистрация пока недоступна.',403);return;}
                $account=externalAccount($db,$p['identity']);
                if($account){
                    if($b!==['confirm'=>true])throw new DomainException('Confirmation required');
                    issueSession($db,$account);return;
                }
                $documents=externalRegistrationDocuments($config);
                if($documents===null){fail('Внешний аккаунт ещё не привязан. Войди обычным способом и привяжи его в настройках.',409);return;}
                $proofFields=$b;unset($proofFields['qrToken'],$proofFields['qrAnalyticsConsent']);
                $proof=externalRegistrationProof($proofFields,$documents);
                if(registrationRateLimited($db,$_SERVER['REMOTE_ADDR']??'unknown')){fail('Слишком много попыток регистрации.',429);return;}
                $account=externalCreateAthlete($db,$p['identity'],$b['login'],$b['password'],$b['firstName'],$proof);
                if(($b['qrAnalyticsConsent']??null)===true){require_once __DIR__.'/gym-qr-analytics.php';if(gymQrAnalyticsEnabled($config))gymQrCountRegistration($db,(object)$b,$account);}
                issueSession($db,$account);return;
            }
            if(array_keys($b)!==['password']||!is_string($b['password']))throw new DomainException('Confirmation required');
            externalLinkAccount($db,$p['identity'],$p['owner'],$p['generation'],$b['password']);
            respond(['ok'=>true]);return;
        }catch(DomainException|InvalidArgumentException $e){fail('Не удалось подтвердить вход или привязку. Начни заново.',409);return;}
    }
    fail('Раздел недоступен.',404);
}

function yandexLiveEndpoint(array $config,string $path): void {externalLiveEndpoint($config,$path,'yandex');}
