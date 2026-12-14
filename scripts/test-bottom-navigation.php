<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/rest-settings.php';
function checkNav(bool $ok):void{if(!$ok)throw new RuntimeException('Navigation validation failed');}
checkNav(cleanBottomNavigation(defaultBottomNavigation())===defaultBottomNavigation());
checkNav(cleanBottomNavigation(['gym'])===['gym']);
foreach([[],['start'],['more'],['admin'],['body','body'],['body','gym','plan','history'],['gym',1],(object)['0'=>'gym']] as $v)checkNav(cleanBottomNavigation($v)===null);
echo "BOTTOM_NAVIGATION_VALIDATION_OK\n";
