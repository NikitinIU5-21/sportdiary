<?php
declare(strict_types=1);
function anatomyExtra(PDO $db,array $user,string $path,bool $post,stdClass $body):void {
    header('Cache-Control: private, no-store');
    if($path==='/api/anatomy-extra/admin'){
        if(!$user['admin']){fail('Нет доступа.',403);return;}
        if(!$post){respond(['users'=>query($db,"SELECT a.login AS id,a.display_login AS name,COALESCE(x.allowed,0) AS allowed FROM accounts a LEFT JOIN anatomy_extra_access x ON x.owner=a.login ORDER BY a.display_login")->fetchAll()]);return;}
        if(!is_string($body->id??null)||!is_bool($body->allowed??null)){fail('Некорректные параметры.');return;}
        $id=query($db,'SELECT login FROM accounts WHERE login=?',$body->id)->fetchColumn();
        if($id===false){fail('Пользователь не найден.',404);return;}
        if($body->allowed)query($db,'INSERT INTO anatomy_extra_access(owner,allowed) VALUES(?,1) ON DUPLICATE KEY UPDATE allowed=1',$id);
        else query($db,'DELETE FROM anatomy_extra_access WHERE owner=?',$id);
        respond(['ok'=>true]);return;
    }
    if($path!=='/api/anatomy-extra/settings'){fail('Не найдено.',404);return;}
    $row=query($db,'SELECT allowed,enabled FROM anatomy_extra_access WHERE owner=?',$user['login'])->fetch();
    if(!$post){respond(['allowed'=>(bool)($row['allowed']??false),'enabled'=>(bool)($row['allowed']??false)&&(bool)($row['enabled']??false)]);return;}
    if(!is_bool($body->enabled??null)){fail('Некорректный режим.');return;}
    if(empty($row['allowed'])){fail('Нет доступа.',403);return;}
    query($db,'UPDATE anatomy_extra_access SET enabled=? WHERE owner=? AND allowed=1',(int)$body->enabled,$user['login']);
    $fresh=query($db,'SELECT allowed,enabled FROM anatomy_extra_access WHERE owner=?',$user['login'])->fetch();
    respond(['allowed'=>(bool)($fresh['allowed']??false),'enabled'=>(bool)($fresh['allowed']??false)&&(bool)($fresh['enabled']??false)]);
}
