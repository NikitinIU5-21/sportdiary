<?php
declare(strict_types=1);
function exerciseMedia(PDO $db,array $user,stdClass $body,bool $readOnly=false): void {
    $id=$body->id??null;
    $scope=$body->scope??null;
    $action=$body->action??'read';
    if(!exerciseId($id)||!in_array($scope,['common','personal'],true)||!in_array($action,['read','save'],true)){
        fail('Некорректное упражнение.');return;
    }
    $owner=$scope==='common'?'':$user['login'];
    $row=query($db,'SELECT id FROM exercises WHERE owner=? AND id=? AND archived<2',$owner,$id)->fetch();
    if(!$row){fail('Упражнение недоступно.',404);return;}
    if($action==='read'){
        $rows=query($db,'SELECT l.caption,b.bytes FROM exercise_media_links l JOIN exercise_media_blobs b ON b.hash=l.hash WHERE l.owner=? AND l.exercise_id=? ORDER BY l.position',$owner,$id)->fetchAll();
        respond(['images'=>array_map(fn($r)=>['caption'=>$r['caption'],'src'=>'data:image/webp;base64,'.base64_encode($r['bytes'])],$rows)]);return;
    }
    if($readOnly||($scope==='common'&&!$user['admin'])){fail('Недостаточно прав.',403);return;}
    $images=$body->images??null;
    if(!is_array($images)||count($images)>3){fail('Допустимо до трёх изображений.');return;}
    $clean=[];$seen=[];
    foreach($images as $img){
        if(!is_object($img)||!is_string($img->src??null)||strlen($img->src)>80030||!preg_match('~^data:image/webp;base64,([A-Za-z0-9+/=]+)$~D',$img->src,$m)||!textWithin($img->caption??null,120)){
            fail('Ожидается WebP до 60 КБ и подпись до 120 символов.');return;
        }
        $bin=base64_decode($m[1],true);
        $info=$bin===false?false:@getimagesizefromstring($bin);
        if(!$info||$info['mime']!=='image/webp'||$info[0]>800||$info[1]>800||strlen($bin)>60000){fail('Изображение не соответствует ограничениям.');return;}
        $hash=hash('sha256',$bin);
        if(isset($seen[$hash]))continue;
        $seen[$hash]=true;$clean[]=[$hash,$bin,trim($img->caption)];
    }
    catalogTransaction($db,function()use($db,$owner,$id,$clean){
        query($db,'DELETE FROM exercise_media_links WHERE owner=? AND exercise_id=?',$owner,$id);
        foreach($clean as $i=>[$hash,$bin,$caption]){
            query($db,'INSERT INTO exercise_media_blobs(hash,bytes) VALUES(?,?) ON DUPLICATE KEY UPDATE hash=hash',$hash,$bin);
            query($db,'INSERT INTO exercise_media_links(owner,exercise_id,position,hash,caption) VALUES(?,?,?,?,?)',$owner,$id,$i,$hash,$caption);
        }
        query($db,'DELETE b FROM exercise_media_blobs b LEFT JOIN exercise_media_links l ON l.hash=b.hash WHERE l.hash IS NULL');
    });
    respond(['ok'=>true,'count'=>count($clean)]);
}
