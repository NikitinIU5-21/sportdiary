<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/yandex-oauth.php';
function ensure(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{
    try{$fn();}catch(RuntimeException|InvalidArgumentException $e){return;}
    throw new RuntimeException($label);
}
$a=yandexOAuthAttempt();$b=yandexOAuthAttempt();
ensure($a['state']!==$b['state']&&$a['verifier']!==$b['verifier'],'random attempt');
parse_str(parse_url(yandexAuthorizationUrl('fixture-client',$a),PHP_URL_QUERY),$q);
ensure($q['redirect_uri']===YANDEX_ID_CALLBACK&&$q['response_type']==='code','fixed callback');
ensure($q['state']===$a['state']&&$q['code_challenge_method']==='S256','state and PKCE');
ensure($q['code_challenge']===yandexBase64Url(hash('sha256',$a['verifier'],true)),'challenge');
ensure($q['scope']==='login:info'&&$q['optional_scope']==='login:email','minimum scope');
ensure(yandexCallbackCode($a,['state'=>$a['state'],'code'=>'example-code'],time())==='example-code','valid callback');
rejects(fn()=>yandexCallbackCode($a,['state'=>$b['state'],'code'=>'example-code'],time()),'state mismatch');
rejects(fn()=>yandexCallbackCode($a,['state'=>$a['state'],'code'=>'example-code'],$a['expires']),'expired attempt');
rejects(fn()=>yandexCallbackCode($a,['state'=>$a['state'],'error'=>'access_denied'],time()),'cancelled attempt');
rejects(fn()=>yandexCallbackCode($a,['state'=>[$a['state']],'code'=>'example-code'],time()),'array query');
$p=['id'=>'10000042','client_id'=>'fixture-client','first_name'=>'Кирилл','default_email'=>'athlete@example.invalid','login'=>'not-an-account-key','birthday'=>'2000-01-01'];
$i=yandexIdentity($p,'fixture-client');
ensure($i===['provider'=>'yandex','subject'=>'10000042','firstName'=>'Кирилл','email'=>'athlete@example.invalid'],'minimal normalized identity');
rejects(fn()=>yandexIdentity($p,'different-client'),'wrong client');
rejects(fn()=>yandexIdentity(array_replace($p,['id'=>'']), 'fixture-client'),'missing subject');
ensure(yandexIdentity(array_diff_key($p,['default_email'=>1]),'fixture-client')['email']===null,'optional email');
echo "YANDEX_OAUTH_STATE_PKCE_IDENTITY_OK\n";
