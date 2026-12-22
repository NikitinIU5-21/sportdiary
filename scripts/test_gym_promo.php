<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/gym-promo.php';
function promoAssert(bool $ok,string $message): void {if(!$ok)throw new RuntimeException($message);}
$defaults=gymPromoDefaults();
promoAssert($defaults['enabled']===false,'Promotion must default off');
$valid=gymPromoValidate($defaults);
promoAssert($valid['title']===$defaults['title'],'Russian title roundtrip');
foreach([['enabled'=>1],['show_qr'=>'true'],['title'=>' '],['body'=>str_repeat('я',1001)],['link'=>'javascript:alert(1)'],['link'=>'http://example.org'],['link'=>'https://user:pass@example.org'],['contact'=>"bad\x00text"]] as $patch){
 $rejected=false;try{gymPromoValidate(array_replace($defaults,$patch));}catch(InvalidArgumentException $e){$rejected=true;}
 promoAssert($rejected,'Invalid settings accepted: '.implode(',',array_keys($patch)));
}
promoAssert(gymPromoValidate(array_replace($defaults,['link'=>'https://example.org/contact']))['link']==='https://example.org/contact','HTTPS link rejected');
echo "Promotion validation tests passed\n";
