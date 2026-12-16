<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/yandex-oauth.php';
function ensure(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{
    try{$fn();}catch(RuntimeException|InvalidArgumentException|DomainException $e){return;}
    throw new RuntimeException($label);
}
$a=yandexOAuthAttempt();$b=yandexOAuthAttempt();
ensure($a['state']!==$b['state']&&$a['verifier']!==$b['verifier'],'random attempt');
parse_str(parse_url(yandexAuthorizationUrl('fixture-client',$a),PHP_URL_QUERY),$q);
ensure($q['redirect_uri']===YANDEX_ID_CALLBACK&&$q['response_type']==='code','fixed callback');
ensure($q['state']===$a['state']&&$q['code_challenge_method']==='S256','state and PKCE');
ensure($q['code_challenge']===yandexBase64Url(hash('sha256',$a['verifier'],true)),'challenge');
ensure($q['scope']==='login:info'&&!isset($q['optional_scope']),'minimum scope');
ensure(yandexCallbackCode($a,['state'=>$a['state'],'code'=>'example-code'],time())==='example-code','valid callback');
rejects(fn()=>yandexCallbackCode($a,['state'=>$b['state'],'code'=>'example-code'],time()),'state mismatch');
rejects(fn()=>yandexCallbackCode($a,['state'=>$a['state'],'code'=>'example-code'],$a['expires']),'expired attempt');
rejects(fn()=>yandexCallbackCode($a,['state'=>$a['state'],'error'=>'access_denied'],time()),'cancelled attempt');
rejects(fn()=>yandexCallbackCode($a,['state'=>[$a['state']],'code'=>'example-code'],time()),'array query');
$p=['id'=>'10000042','client_id'=>'fixture-client','first_name'=>'Кирилл','default_email'=>'athlete@example.invalid','login'=>'not-an-account-key','birthday'=>'2000-01-01'];
$i=yandexIdentity($p,'fixture-client');
ensure($i===['provider'=>'yandex','subject'=>'10000042'],'minimal normalized identity');
rejects(fn()=>yandexIdentity($p,'different-client'),'wrong client');
rejects(fn()=>yandexIdentity(array_replace($p,['id'=>'']), 'fixture-client'),'missing subject');
ensure(yandexIdentity(array_diff_key($p,['default_email'=>1]),'fixture-client')===$i,'email never used');
echo "YANDEX_OAUTH_STATE_PKCE_IDENTITY_OK\n";

require_once __DIR__.'/../lift-diary-private/yandex-probe.php';
$host=['HTTP_HOST'=>'mysportdiary.ru','HTTPS'=>'on'];
ensure(!yandexProbeEnabled([],$host),'disabled by default');
ensure(!yandexProbeEnabled(['yandex_oauth_probe_enabled'=>'true'],$host),'strict flag');
ensure(yandexProbeEnabled(['yandex_oauth_probe_enabled'=>true],$host),'canonical HTTPS pilot');
ensure(!yandexProbeEnabled(['yandex_oauth_probe_enabled'=>true],array_replace($host,['HTTP_HOST'=>'mysportdairy.ru'])),'reject other domain');
ensure(!yandexProbeEnabled(['yandex_oauth_probe_enabled'=>true],array_replace($host,['HTTPS'=>'off'])),'reject HTTP');
ensure(yandexProbeStartAllowed(['REQUEST_METHOD'=>'POST','HTTP_ORIGIN'=>YANDEX_ID_ORIGIN]),'same-origin POST');
ensure(!yandexProbeStartAllowed(['REQUEST_METHOD'=>'GET','HTTP_ORIGIN'=>YANDEX_ID_ORIGIN]),'reject GET start');
ensure(!yandexProbeStartAllowed(['REQUEST_METHOD'=>'POST','HTTP_ORIGIN'=>'https://example.invalid']),'reject foreign origin');
$session=['attempt'=>$a];
ensure(yandexProbeConsume($session)===$a&&yandexProbeConsume($session)===[],'one-time consumption');
ensure(yandexValidClientId(YANDEX_ID_CLIENT),'configured client ID');
echo "YANDEX_OAUTH_PROBE_GATES_OK\n";

require_once __DIR__.'/../lift-diary-private/yandex-login.php';
$cfg=['yandex_login_enabled'=>true,'origin'=>YANDEX_ID_ORIGIN];
ensure(!yandexLoginEnabled([],$host),'live disabled by default');
ensure(yandexLoginEnabled($cfg,$host),'live canonical configuration');
ensure(!yandexLoginEnabled(array_replace($cfg,['yandex_oauth_probe_enabled'=>true]),$host),'probe and live mutually exclusive');
ensure(!yandexLoginEnabled(array_replace($cfg,['origin'=>'https://mysportdairy.ru']),$host),'old origin fails closed');
ensure(yandexBindingMatches(['mode'=>'login'],null),'anonymous login finish');
$browser=['token'=>str_repeat('a',64),'account'=>['login'=>'owner','generation'=>2,'active'=>1,'admin'=>0,'temporary'=>0]];
$link=['mode'=>'link','owner'=>'owner','generation'=>2,'token'=>str_repeat('a',64)];
ensure(yandexBindingMatches($link,$browser),'same linking session');
ensure(!yandexBindingMatches(['mode'=>'login'],$browser),'cannot replace active session');
ensure(!yandexBindingMatches($link,null),'must be logged in to link');
ensure(!yandexBindingMatches(array_replace($link,['token'=>str_repeat('b',64)]),$browser),'different session rejected');
ensure(!yandexBindingMatches(array_replace($link,['generation'=>1]),$browser),'stale generation rejected');
ensure(!yandexBindingMatches(array_replace($link,['owner'=>'other']),$browser),'different owner rejected');
echo "YANDEX_LIVE_SESSION_BINDING_OK\n";

require_once __DIR__.'/../lift-diary-private/vk-oauth.php';
$v=vkOAuthAttempt();parse_str(parse_url(vkAuthorizationUrl($v),PHP_URL_QUERY),$vq);
ensure($vq['client_id']===VK_ID_CLIENT&&$vq['redirect_uri']===VK_ID_CALLBACK,'VK fixed client and callback');
ensure($vq['state']===$v['state']&&$vq['code_challenge']===yandexBase64Url(hash('sha256',$v['verifier'],true)),'VK PKCE');
$cb=['code'=>'test-code','device_id'=>'fixture-device','state'=>$v['state']];
ensure(vkCallbackFields($v,$cb,time())===['code'=>'test-code','device_id'=>'fixture-device'],'VK callback');
rejects(fn()=>vkCallbackFields($v,array_diff_key($cb,['device_id'=>1]),time()),'VK device required');
rejects(fn()=>vkCallbackFields($v,array_replace($cb,['state'=>$a['state']]),time()),'VK state mismatch');
rejects(fn()=>vkAuthorizationUrl($a),'VK cannot use Yandex attempt');
$tk=vkVerifiedToken(['state'=>$v['state'],'access_token'=>'fixture-token','user_id'=>123],$v['state']);
ensure($tk['subject']==='123','VK token subject');
rejects(fn()=>vkVerifiedToken(['state'=>'other','access_token'=>'fixture-token','user_id'=>123],$v['state']),'VK token response state mismatch');
ensure(vkIdentity(['user'=>['user_id'=>'123','first_name'=>'Анна','email'=>'ignored@example.invalid']],$tk['subject'])===['provider'=>'vk','subject'=>'123'],'VK minimal identity');
rejects(fn()=>vkIdentity(['user'=>['user_id'=>'456']],$tk['subject']),'VK profile identity mismatch');
echo "VK_OAUTH_PKCE_DEVICE_STATE_SUBJECT_OK\n";

ensure(externalLoginEnabled(['vk_login_enabled'=>true,'origin'=>YANDEX_ID_ORIGIN],$host,'vk'),'VK independent enable flag');
ensure(!externalLoginEnabled($cfg,$host,'vk'),'Yandex flag does not enable VK');
ensure(!externalLoginEnabled(['vk_login_enabled'=>'true','origin'=>YANDEX_ID_ORIGIN],$host,'vk'),'VK strict flag');
ensure(!externalLoginEnabled(['vk_login_enabled'=>true,'origin'=>YANDEX_ID_ORIGIN],$host,'unknown'),'unknown provider disabled');
ensure(externalOAuthCookie('vk')!==externalOAuthCookie('yandex'),'independent OAuth cookies');
echo "DUAL_PROVIDER_FLAGS_AND_SESSION_NAMES_OK\n";

require_once __DIR__.'/../lift-diary-private/external-registration.php';
$dir=sys_get_temp_dir().'/lift-legal-'.bin2hex(random_bytes(6));
mkdir($dir);mkdir($dir.'/legal');
try{
    $approval=['external_registration_enabled'=>true,'external_registration_version'=>'fixture-v1','external_registration_hashes'=>[]];
    ensure(externalRegistrationDocuments($approval,$dir)===null,'missing documents fail closed');
    foreach(['terms','privacy','consent'] as $name){
        $path=$dir.'/legal/'.$name.'.html';file_put_contents($path,'synthetic fixture '.$name);
        $approval['external_registration_hashes'][$name]=hash_file('sha256',$path);
    }
    $docs=externalRegistrationDocuments($approval,$dir);
    ensure(is_array($docs),'approved fixture docs');
    ensure(externalRegistrationDocuments(array_replace($approval,['external_registration_enabled'=>'true']),$dir)===null,'strict signup flag');
    $form=['firstName'=>'Анна','login'=>'fixture-athlete','password'=>'fixture-password','confirm'=>'fixture-password','version'=>$docs['version'],'revision'=>$docs['revision'],'terms'=>true,'privacy'=>true,'consent'=>true];
    $proof=externalRegistrationProof($form,$docs);
    ensure($proof['hashes']===$docs['hashes']&&$proof['revision']===$docs['revision'],'exact consent evidence');
    foreach(['terms','privacy','consent'] as $key)rejects(fn()=>externalRegistrationProof(array_replace($form,[$key=>false]),$docs),'unchecked document rejected');
    rejects(fn()=>externalRegistrationProof(array_replace($form,['version'=>'obsolete']),$docs),'obsolete version rejected');
    rejects(fn()=>externalRegistrationProof(array_replace($form,['revision'=>str_repeat('0',64)]),$docs),'obsolete hash revision rejected');
    rejects(fn()=>externalRegistrationProof(array_replace($form,['confirm'=>'mismatch']),$docs),'password mismatch');
    rejects(fn()=>externalRegistrationProof($form+['admin'=>true],$docs),'role injection rejected');
    ensure($proof['photoConsent']===false,'ordinary consent does not grant photo upload');
    $photoApproval=array_replace($approval,['registration_photo_consent_mode'=>true,'photo_consent_document_version'=>'fixture-photo-v1']);
    ensure(externalRegistrationDocuments($photoApproval,$dir)===null,'dedicated approved photo document required');
    $photoFile=$dir.'/legal/photo-consent.html';
    copy($dir.'/legal/consent.html',$photoFile);
    $generalHash=$approval['external_registration_hashes']['consent'];
    $photoApproval['photo_consent_document_hash']=$generalHash;
    $photoApproval['registration_photo_consent_hash']=$generalHash;
    ensure(externalRegistrationDocuments($photoApproval,$dir)===null,'copy of general consent cannot authorize photo storage');
    file_put_contents($photoFile,'synthetic dedicated server photo consent');
    $photoHash=hash_file('sha256',$photoFile);
    $photoApproval['photo_consent_document_hash']=$photoHash;
    $photoApproval['registration_photo_consent_hash']=$photoHash;
    $photoDocs=externalRegistrationDocuments($photoApproval,$dir);
    ensure($photoDocs['consentMode']==='optional-photo'&&$photoDocs['revision']!==$docs['revision']&&$photoDocs['paths']['consent']==='/legal/photo-consent.html','photo mode bound to dedicated document and distinct revision');
    rejects(fn()=>externalRegistrationProof($form,$photoDocs),'old general consent cannot be replayed as photo consent');
    $photoForm=array_replace($form,['revision'=>$photoDocs['revision']]);
    ensure(externalRegistrationProof($photoForm,$photoDocs)['photoConsent']===true,'explicit photo grant');
    ensure(externalRegistrationProof(array_replace($photoForm,['consent'=>false]),$photoDocs)['photoConsent']===false,'photo refusal still allows registration');
    rejects(fn()=>externalRegistrationProof(array_replace($photoForm,['consent'=>'true']),$photoDocs),'nonboolean photo consent rejected');
    file_put_contents($dir.'/legal/privacy.html','changed');
    ensure(externalRegistrationDocuments($approval,$dir)===null,'changed document fails closed');
}finally{
    foreach(glob($dir.'/legal/*') as $file)unlink($file);
    rmdir($dir.'/legal');rmdir($dir);
}
echo "EXTERNAL_SIGNUP_DOCUMENT_APPROVAL_OK\n";


require_once __DIR__.'/../lift-diary-private/oauth-notice.php';
$dir=sys_get_temp_dir().'/lift-oauth-notice-'.bin2hex(random_bytes(6));
mkdir($dir.'/legal',0700,true);
try{
    $file=$dir.'/legal/oauth.html';file_put_contents($file,'Synthetic notice, not approved for production');
    $cfg=['external_oauth_notice_enabled'=>true,'external_oauth_notice_version'=>'fixture-v1','external_oauth_notice_hash'=>hash_file('sha256',$file),'external_login_pilot_owners'=>['owner-fixture']];
    $notice=externalOAuthNotice($cfg,$dir);
    ensure($notice!==null&&$notice['path']==='/legal/oauth.html','approved OAuth notice');
    ensure(externalOAuthNotice([],$dir)===null,'notice disabled by default');
    ensure(!externalOAuthModeAllowed($cfg,'login',null),'anonymous social login blocked in pilot');
    $unlisted=array_replace($cfg,['test_registration_enabled'=>true]);
    ensure(externalOAuthModeAllowed($unlisted,'login',null,true),'unlisted OAuth without allowlist');
    ensure(!externalOAuthModeAllowed($unlisted,'login',null),'unlisted flag does not enable public OAuth');
    ensure(!externalOAuthModeAllowed($unlisted,'link','owner-fixture',true),'unlisted route cannot link');
    ensure(!externalOAuthModeAllowed($unlisted,'login','owner-fixture',true),'unlisted OAuth cannot replace session');
    ensure(!externalOAuthModeAllowed(['test_registration_enabled'=>'true'],'login',null,true),'unlisted flag strictly boolean');
    $unlistedAttempt=['mode'=>'login','noticeRevision'=>$notice['revision'],'pilot'=>true];
    ensure(externalOAuthAttemptAllowed($unlisted,$unlistedAttempt,$notice),'unlisted context persists through callback');
    ensure(!externalOAuthAttemptAllowed($cfg,$unlistedAttempt,$notice),'disabling test signup stops pending OAuth');
    ensure(!externalOAuthAttemptAllowed($unlisted,array_replace($unlistedAttempt,['pilot'=>false]),$notice),'no implicit public OAuth');
    ensure(!externalOAuthModeAllowed($cfg,'link','other'),'non-pilot account blocked');
    ensure(externalOAuthModeAllowed($cfg,'link','owner-fixture'),'approved owner can link');
    ensure(!externalOAuthModeAllowed([], 'link','owner-fixture'),'no implicit pilot');
    ensure(externalOAuthModeAllowed(['external_login_public_enabled'=>true],'login',null),'explicit public mode');
    $body=['mode'=>'link','noticeAccepted'=>true,'noticeRevision'=>$notice['revision']];
    ensure(externalOAuthStartProof($body,$notice),'exact notice acknowledgement');
    ensure(!externalOAuthStartProof(['mode'=>'link'],$notice),'no silent redirect');
    ensure(!externalOAuthStartProof($body+['owner'=>'other'],$notice),'no injected owner');
    ensure(!externalOAuthStartProof(array_replace($body,['noticeAccepted'=>false]),$notice),'unchecked notice blocked');
    $attempt=['mode'=>'link','owner'=>'owner-fixture','noticeRevision'=>$notice['revision']];
    ensure(externalOAuthAttemptAllowed($cfg,$attempt,$notice),'pilot callback allowed');
    ensure(!externalOAuthAttemptAllowed(array_replace($cfg,['external_login_pilot_owners'=>[]]),$attempt,$notice),'revoked pilot stops callback');
    file_put_contents($file,'Changed notice');
    ensure(externalOAuthNotice($cfg,$dir)===null,'changed notice stops OAuth before exchange');
    ensure(!externalOAuthAttemptAllowed($cfg,$attempt,null),'no callback exchange without approved notice');
}finally{unlink($file);rmdir($dir.'/legal');rmdir($dir);}
echo "OAUTH_NOTICE_AND_CLOSED_PILOT_GATES_OK\n";
