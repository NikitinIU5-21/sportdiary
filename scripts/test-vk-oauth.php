<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/vk-oauth.php';
function ensure(bool $condition,string $message):void{
    if(!$condition)throw new RuntimeException($message);
}
function rejectVk(callable $fn,string $message):void{
    try{$fn();}catch(RuntimeException|InvalidArgumentException $e){return;}
    throw new RuntimeException($message);
}
$a=vkIdAttempt();$b=vkIdAttempt();
ensure($a['state']!==$b['state']&&$a['verifier']!==$b['verifier'],'random state and verifier');
$url=vkIdAuthorizationUrl($a);
ensure(parse_url($url,PHP_URL_HOST)==='id.vk.ru','fixed authorization host');
parse_str(parse_url($url,PHP_URL_QUERY),$params);
ensure($params['client_id']==='54965517'&&$params['redirect_uri']===VK_ID_CALLBACK,'registered application and callback');
ensure($params['code_challenge']===vkIdBase64Url(hash('sha256',$a['verifier'],true))&&$params['code_challenge_method']==='s256','PKCE S256');
ensure($params['scope']===''&&$params['state']===$a['state'],'minimal permissions and state');
$q=['state'=>$a['state'],'code'=>'fixture-code','device_id'=>'fixture-device'];
$form=vkIdExchangeForm($a,$q,time());
ensure($form['code_verifier']===$a['verifier']&&$form['device_id']==='fixture-device','server exchange params');
ensure(!array_key_exists('client_secret',$form),'no client secret');
rejectVk(fn()=>vkIdExchangeForm($a,array_replace($q,['state'=>$b['state']]),time()),'state mismatch rejected');
rejectVk(fn()=>vkIdExchangeForm($a,$q,$a['expires']),'expired attempt rejected');
rejectVk(fn()=>vkIdExchangeForm($a,array_diff_key($q,['device_id'=>1]),time()),'missing device rejected');
rejectVk(fn()=>vkIdExchangeForm($a,array_replace($q,['code'=>['x']]),time()),'array code rejected');
rejectVk(fn()=>vkIdExchangeForm($a,$q+['error'=>'access_denied'],time()),'cancelled attempt rejected');
$token=vkIdToken(['access_token'=>'fixture-token','state'=>$a['state'],'user_id'=>123],$a['state']);
ensure($token['subject']==='123','numeric identity normalized');
rejectVk(fn()=>vkIdToken(['access_token'=>'fixture','state'=>$b['state'],'user_id'=>123],$a['state']),'token state mismatch rejected');
rejectVk(fn()=>vkIdToken(['access_token'=>'fixture','state'=>$a['state'],'user_id'=>0],$a['state']),'invalid subject rejected');
$profile=['user'=>['user_id'=>'123','first_name'=>'Кирилл','email'=>'ignored@example.invalid','phone'=>'ignored','avatar'=>'ignored']];
ensure(vkIdIdentity($profile,'123')===['provider'=>'vk','subject'=>'123','firstName'=>'Кирилл'],'minimal profile');
rejectVk(fn()=>vkIdIdentity($profile,'124'),'profile subject mismatch rejected');
echo "VK_ID_PKCE_STATE_DEVICE_AND_IDENTITY_OK\n";
