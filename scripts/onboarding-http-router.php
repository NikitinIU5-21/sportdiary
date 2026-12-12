<?php
declare(strict_types=1);
// Local CI-only router. Calls the normal public API entry point unchanged.
if(PHP_SAPI!=='cli-server'||getenv('GITHUB_ACTIONS')!=='true'||!in_array($_SERVER['REMOTE_ADDR']??'',['127.0.0.1','::1'],true)){http_response_code(403);return true;}
$root=realpath(__DIR__.'/../www/mysportdairy.ru');
$path=parse_url($_SERVER['REQUEST_URI']??'',PHP_URL_PATH);
if(str_starts_with($path,'/api/')){require $root.'/api.php';return true;}
if($path==='/')return false;
$file=realpath($root.'/'.rawurldecode($path));
if($file===false||!str_starts_with($file,$root.DIRECTORY_SEPARATOR)||!is_file($file)||str_ends_with($file,'.php')||str_starts_with(basename($file),'.')){http_response_code(404);return true;}
return false;
