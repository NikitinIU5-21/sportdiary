<?php
declare(strict_types=1);
function helpCatalog(PDO $db,array $user,bool $admin=false): void {
    $row=query($db,'SELECT revision, content FROM help_catalog WHERE id=1')->fetch();
    $categories=$row?json_decode($row['content'],true):null;
    if(!$admin && is_array($categories)){
        $roles=['all']; if(coachInfo($db,$user)['role']) $roles[]='coach';
        if($user['admin']) $roles[]='admin';
        $categories=array_values(array_filter($categories,fn($c)=>$c['published']&&in_array($c['role'],$roles,true)));
        foreach($categories as &$c) $c['articles']=array_values(array_filter($c['articles'],fn($a)=>$a['published']));
        unset($c);
    }
    respond(['revision'=>(int)($row['revision']??0),'categories'=>$categories]);
}
function helpValid(mixed $v,int $max,bool $required=true): bool {
    return is_string($v)&&strlen($v)<=$max&&(!$required||trim($v)!=='');
}
function helpSave(PDO $db,stdClass $body): void {
    $cs=$body->categories??null; $rev=$body->revision??null;
    if(!is_array($cs)||count($cs)>30||!is_int($rev)||$rev<0){fail('Некорректный справочник.');return;}
    $ids=[]; $total=0; $clean=[];
    foreach($cs as $c){
        if(!is_object($c)||!helpValid($c->id??null,80)||!preg_match('/^[a-z0-9-]+$/D',$c->id)||isset($ids[$c->id])||!helpValid($c->title??null,300)||!helpValid($c->description??null,1000,false)||!in_array($c->role??null,['all','coach','admin'],true)||!is_bool($c->published??null)||!is_array($c->articles??null)){fail('Проверь категорию.');return;}
        $ids[$c->id]=true;$articles=[];
        foreach($c->articles as $a){
            if(++$total>150||!is_object($a)||!helpValid($a->id??null,80)||!preg_match('/^[a-z0-9-]+$/D',$a->id)||isset($ids[$a->id])||!helpValid($a->title??null,300)||!helpValid($a->tip??null,3000,false)||!is_array($a->steps??null)||count($a->steps)<1||count($a->steps)>30||!is_bool($a->published??null)||!in_array($a->target??null,['','overview','plan','templates','achievements','history','progress','catalog','body','anatomy','settings','coach','coach-admin','users','achievement-settings','help-admin'],true)){fail('Проверь статью.');return;}
            foreach($a->steps as $s) if(!helpValid($s,3000)){fail('Проверь шаги статьи.');return;}
            $img=$a->image??'';
            if(!is_string($img)||strlen($img)>140000){fail('Изображение слишком большое.');return;}
            if($img!==''){
                if(!preg_match('~^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$~D',$img,$m)){fail('Недопустимое изображение.');return;}
                $bin=base64_decode($m[2],true);$info=$bin===false?false:@getimagesizefromstring($bin);
                if(!$info||$info['mime']!=='image/'.$m[1]||$info[0]>3000||$info[1]>3000){fail('Некорректное изображение.');return;}
            }
            $ids[$a->id]=true;$articles[]=['id'=>$a->id,'title'=>$a->title,'tip'=>$a->tip,'steps'=>$a->steps,'target'=>$a->target,'published'=>$a->published,'image'=>$img];
        }
        $clean[]=['id'=>$c->id,'title'=>$c->title,'description'=>$c->description,'role'=>$c->role,'published'=>$c->published,'articles'=>$articles];
    }
    $json=json_encode($clean,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    $ok=transaction($db,function()use($db,$rev,$json){
        query($db,"INSERT IGNORE INTO help_catalog (id,revision,content) VALUES (1,0,'[]')");
        $r=query($db,'SELECT revision FROM help_catalog WHERE id=1 FOR UPDATE')->fetch();
        if((int)$r['revision']!==$rev)return false;
        query($db,'UPDATE help_catalog SET revision=revision+1,content=? WHERE id=1',$json);return true;
    });
    if(!$ok){fail('Справочник уже изменён. Обнови страницу.',409);return;}
    respond(['revision'=>$rev+1]);
}
