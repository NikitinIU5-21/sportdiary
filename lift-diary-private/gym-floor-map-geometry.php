<?php
declare(strict_types=1);
function gymFloorMapGeometry(array $layout): array {
    // Versioned server contract; editor adapter must convert its own representation.
    if(array_diff(array_keys($layout),['version','walls','objects'])||($layout['version']??null)!==1)throw new DomainException('Invalid geometry version',422);
    $walls=$layout['walls']??null;$objects=$layout['objects']??null;
    if(!is_array($walls)||!array_is_list($walls)||count($walls)>2000||!is_array($objects)||!array_is_list($objects)||count($objects)>2000)throw new DomainException('Invalid geometry collection',422);
    $number=static function($v): float {
        if((!is_int($v)&&!is_float($v))||!is_finite((float)$v)||abs($v)>100000)throw new DomainException('Invalid geometry coordinate',422);
        return round((float)$v,3);
    };
    $out=['version'=>1,'walls'=>[],'objects'=>[]];
    foreach($walls as $w){
        if(!is_array($w)||array_diff(array_keys($w),['x1','y1','x2','y2']))throw new DomainException('Invalid wall',422);
        $a=[];foreach(['x1','y1','x2','y2'] as $k)$a[$k]=$number($w[$k]??null);
        if(hypot($a['x2']-$a['x1'],$a['y2']-$a['y1'])<0.001)throw new DomainException('Zero length wall',422);
        $out['walls'][]=$a;
    }
    foreach($objects as $o){
        if(!is_array($o)||array_diff(array_keys($o),['type','x','y','width','depth','rotation'])||!in_array($o['type']??null,['window','door','stairs','emergency_exit'],true))throw new DomainException('Invalid object',422);
        $a=['type'=>$o['type']];foreach(['x','y','width','depth','rotation'] as $k)$a[$k]=$number($o[$k]??null);
        if($a['width']<=0||$a['depth']<=0)throw new DomainException('Invalid object dimensions',422);
        $a['rotation']=fmod(fmod($a['rotation'],360.0)+360.0,360.0);
        $out['objects'][]=$a;
    }
    return $out;
}
