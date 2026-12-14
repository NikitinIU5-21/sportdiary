<?php
declare(strict_types=1);
require_once __DIR__.'/yandex-oauth.php';

// The OAuth application ID is public; no client secret is needed for PKCE.
// The probe is deliberately disabled in the private production configuration.
const YANDEX_ID_CLIENT = '3db5e1ab19a44192870ea4c780b63f0f';
const YANDEX_ID_ORIGIN = 'https://mysportdiary.ru';
const YANDEX_PROBE_COOKIE = 'LIFTYANDEXPROBE';

function yandexProbeEnabled(array $config,array $server): bool {
    return ($config['yandex_oauth_probe_enabled']??false)===true
        && ($server['HTTP_HOST']??'')==='mysportdiary.ru'
        && ($server['HTTPS']??'')==='on';
}

function yandexProbeStartAllowed(array $server): bool {
    return ($server['REQUEST_METHOD']??'')==='POST'
        && ($server['HTTP_ORIGIN']??'')===YANDEX_ID_ORIGIN;
}

function yandexProbeRateLimited(PDO $db,string $ip): bool {
    $now=nowMs();
    $key='ydp:'.hash('sha256',registrationBucket($ip));
    return transaction($db,function()use($db,$now,$key){
        $sql='INSERT INTO login_attempts(bucket,expires,attempts) VALUES (?,?,1)
            ON DUPLICATE KEY UPDATE attempts=IF(expires<=?,1,attempts+1), expires=IF(expires<=?,?,expires)';
        $until=$now+900000;
        query($db,$sql,$key,$until,$now,$now,$until);
        if((int)query($db,'SELECT attempts FROM login_attempts WHERE bucket=?',$key)->fetchColumn()>5)return true;
        query($db,$sql,'yandex-probe:global',$until,$now,$now,$until);
        return (int)query($db,'SELECT attempts FROM login_attempts WHERE bucket=?','yandex-probe:global')->fetchColumn()>30;
    });
}

function externalOAuthCookie(string $provider): string {
    return match($provider){'yandex'=>YANDEX_PROBE_COOKIE,'vk'=>'LIFTVKLOGIN',default=>throw new InvalidArgumentException('Invalid provider')};
}

function yandexProbeSession(string $provider='yandex'): void {
    if(!in_array($provider,['yandex','vk'],true))throw new InvalidArgumentException('Invalid provider');
    if(session_status()!==PHP_SESSION_NONE) throw new RuntimeException('Unexpected active PHP session');
    session_name(externalOAuthCookie($provider));
    ini_set('session.use_strict_mode','1');
    ini_set('session.use_only_cookies','1');
    ini_set('session.use_trans_sid','0');
    session_set_cookie_params(['lifetime'=>600,'path'=>'/api/auth/'.$provider.'/','domain'=>'','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
    if(!session_start()) throw new RuntimeException('OAuth session unavailable');
}

function yandexProbeConsume(array &$session): array {
    $attempt=$session['attempt']??null;
    unset($session['attempt']);
    return is_array($attempt)?$attempt:[];
}

function yandexProbeResult(bool $success): void {
    header('Location: /api/auth/yandex/result',true,303);
    // Persist only a boolean; never the identity, OAuth token or confirmation code.
    $_SESSION=['result'=>$success,'resultExpires'=>time()+60];
    session_write_close();
}

function yandexProbeEndpoint(array $config,string $path): void {
    header('Cache-Control: no-store');
    header('Referrer-Policy: no-referrer');
    if(!yandexProbeEnabled($config,$_SERVER)){
        fail('Проверка Яндекс ID пока недоступна.',404);return;
    }
    $method=$_SERVER['REQUEST_METHOD']??'';
    if($path==='/api/auth/yandex/start'){
        if(!yandexProbeStartAllowed($_SERVER)){fail('Недопустимый источник запроса.',403);return;}
        $db=connectDatabase($config);
        if(yandexProbeRateLimited($db,$_SERVER['REMOTE_ADDR']??'unknown')){
            fail('Слишком много попыток. Попробуй позже.',429);return;
        }
        yandexProbeSession();
        if(!session_regenerate_id(true)){session_write_close();fail('Не удалось начать проверку.',503);return;}
        $attempt=yandexOAuthAttempt();
        $_SESSION=['attempt'=>$attempt];
        session_write_close();
        respond(['authorizationUrl'=>yandexAuthorizationUrl(YANDEX_ID_CLIENT,$attempt)]);
        return;
    }
    if($method!=='GET'){fail('Метод недоступен.',405);return;}
    if(!isset($_COOKIE[YANDEX_PROBE_COOKIE])){fail('Нет активной попытки.',400);return;}
    yandexProbeSession();
    if($path==='/api/auth/yandex/callback'){
        $attempt=yandexProbeConsume($_SESSION);
        // Persist consumption and release the lock before the outbound request.
        session_write_close();
        $success=false;
        try{
            $code=yandexCallbackCode($attempt,$_GET,time());
            yandexExchangeIdentity(YANDEX_ID_CLIENT,$code,$attempt['verifier']);
            $success=true;
        }catch(Throwable $error){
            // Deliberately omit URL, query string, token, identity and provider details.
            error_log('Yandex OAuth probe failed: '.$error::class);
        }
        if(!session_start()){fail('Не удалось сохранить результат проверки.',503);return;}
        // Do not overwrite another tab's newer attempt.
        if(isset($_SESSION['attempt'])){session_write_close();fail('Начата новая проверка.',409);return;}
        yandexProbeResult($success);return;
    }
    if($path==='/api/auth/yandex/result'){
        $valid=is_int($_SESSION['resultExpires']??null)&&$_SESSION['resultExpires']>time()
            &&is_bool($_SESSION['result']??null);
        $success=$valid&&$_SESSION['result'];
        unset($_SESSION['result'],$_SESSION['resultExpires']);
        session_write_close();
        if(!$valid){fail('Результат проверки отсутствует или истёк.',404);return;}
        respond(['ok'=>$success,'message'=>$success?'Обмен с Яндекс ID выполнен. Аккаунт не создан.':'Проверка не пройдена.']);
        return;
    }
    session_write_close();
    fail('Раздел недоступен.',404);
}
