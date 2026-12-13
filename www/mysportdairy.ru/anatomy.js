const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const val=(v,k,d)=>Number.isFinite(v[k])&&v[k]>0?v[k]:d;
export const hints={weight:"Взвешивайся в одинаковых условиях, на ровной поверхности.",neck:"Лента вокруг шеи ниже гортани, не сдавливай кожу.",shoulderWidth:"Расстояние по прямой между наружными костными точками плеч.",shoulders:"Обхват вокруг плечевого пояса по выступающим дельтам, руки опущены.",chest:"Лента горизонтально по выступающим точкам груди при обычном выдохе.",waist:"Середина между нижним ребром и верхом тазовой кости, без втягивания живота.",abdomen:"Горизонтально на уровне пупка, живот расслаблен.",hips:"Горизонтально вокруг наиболее выступающих точек ягодиц.",bicepsL:"Левая рука: наиболее широкая часть напряжённого плеча, одинаковая поза при повторении.",bicepsR:"Правая рука: наиболее широкая часть напряжённого плеча, одинаковая поза при повторении.",forearmL:"Левое предплечье: самая широкая часть, кисть расслаблена.",forearmR:"Правое предплечье: самая широкая часть, кисть расслаблена.",thighL:"Левое бедро: широкая часть, стоя, без напряжения; отмечай высоту ленты.",thighR:"Правое бедро: широкая часть, стоя, без напряжения; отмечай высоту ленты.",calfL:"Левая голень: максимальная окружность икры, стоя.",calfR:"Правая голень: максимальная окружность икры, стоя.",fat:"Запиши процент с анализатора состава тела, сравнивай одним методом в одинаковых условиях.",muscle:"Запиши мышечную массу в кг с одного и того же анализатора; это оценка прибора."};
let seq=0;
export function silhouette(v={},sex="",view="front",active=""){
 const female=sex==="female",side=view==="side",back=view==="back",id="an"+(++seq);
 const size=(k,d,m,a,b)=>clamp(val(v,k,d)*m,a,b);
 const sh=size("shoulderWidth",female?37:45,1.04,30,61),ch=size("chest",female?88:100,.39,26,60),wa=size("waist",78,.33,19,58),hip=size("hips",female?100:94,.38,26,64),neck=size("neck",35,.31,8,17);
 const color="#ed4055",cx=120;
 let shapes="",lines="",marks="";
 const path=(d,fill="")=>'<path d="'+d+'" fill="'+(fill||'url(#'+id+')')+'" stroke="#777983" stroke-width="1"/>';
 const contour=d=>'<path d="'+d+'" fill="none" stroke="#a1a2aa" opacity=".55" stroke-width="1.3" stroke-linecap="round"/>';
 const mark=(k,x,y,r)=>{if(active&&active!==k)return;if(active){const width=Math.max(5,r);marks+=k==="shoulderWidth"?'<path d="M'+(x-width)+' '+y+'H'+(x+width)+'" stroke="#fbbf24" stroke-width="4"/><path d="M'+(x-width)+' '+(y-5)+'v10 M'+(x+width)+' '+(y-5)+'v10" stroke="#fbbf24" stroke-width="2"/>':'<ellipse cx="'+x+'" cy="'+y+'" rx="'+width+'" ry="5" fill="#fbbf2433" stroke="#fbbf24" stroke-width="4"/><ellipse cx="'+x+'" cy="'+y+'" rx="'+width+'" ry="5" fill="none" stroke="#27272a" stroke-dasharray="1 5" stroke-width="2"/>';return;}marks+='<g data-anatomy="'+k+'" tabindex="0" role="button" aria-label="'+k+'"><ellipse cx="'+x+'" cy="'+y+'" rx="'+Math.max(5,r)+'" ry="4" fill="none" stroke="'+color+'" stroke-width="'+(active===k?3:1.4)+'" opacity="'+(active===k?1:.48)+'"/><circle cx="'+(x+r)+'" cy="'+y+'" r="5" fill="'+color+'"/><title>'+k+'</title></g>';};
 if(side){
 const front=120+ch*.64,belly=120+wa*.85,seat=120-hip*.68;
 shapes+=path('M108 54 Q94 42 101 23 Q105 9 122 11 Q139 13 140 35 L148 40 L140 45 L139 55 Q133 61 126 59 L126 69 Q145 76 '+front+' 100 Q'+(front+8)+' 110 '+(front-3)+' 124 Q'+belly+' 145 '+belly+' 165 Q139 183 139 199 Q143 231 129 257 Q139 274 129 310 L145 322 Q149 330 129 330 L111 328 Q108 322 114 306 L110 268 Q98 245 101 222 Q'+seat+' 203 '+seat+' 181 Q'+(120-wa*.6)+' 145 '+(120-ch*.57)+' 101 Q95 81 108 69 Z');
 shapes+=path('M111 80 Q127 75 133 91 Q138 112 130 142 Q137 163 127 190 Q125 205 116 199 L112 181 L113 143 Q103 113 105 95 Z');
 lines+=contour('M112 22 Q128 17 134 30 M136 45 L141 45 M104 78 Q91 119 103 156 Q109 170 104 180 M115 215 Q130 233 119 255 M121 270 Q127 288 119 306');
 mark("chest",120,111,ch*.7);mark("waist",120,145,wa*.78);mark("abdomen",120,165,wa*.85);mark("hips",120,190,hip*.72);
 }else{
 shapes+=path('M'+(cx-neck)+' 54 Q101 48 101 29 Q102 10 120 9 Q138 10 139 29 Q139 48 '+(cx+neck)+' 54 L'+(cx+neck)+' 67 Q'+(cx+sh-10)+' 67 '+(cx+sh)+' 82 Q'+(cx+ch)+' 103 '+(cx+ch-5)+' 123 Q'+(cx+wa)+' 146 '+(cx+wa)+' 160 Q'+(cx+hip)+' 180 '+(cx+hip)+' 195 Q'+(cx+hip-9)+' 211 120 219 Q'+(cx-hip+9)+' 211 '+(cx-hip)+' 195 Q'+(cx-hip)+' 180 '+(cx-wa)+' 160 Q'+(cx-wa)+' 146 '+(cx-ch+5)+' 123 Q'+(cx-ch)+' 103 '+(cx-sh)+' 82 Q'+(cx-sh+10)+' 67 '+(cx-neck)+' 67 Z');
 for(const [dir,k] of [[-1,back?"L":"R"],[1,back?"R":"L"]]){
 const x=cx+dir*(sh+5),arm=size("biceps"+k,32,.31,8,17),fa=size("forearm"+k,26,.27,6,13),leg=size("thigh"+k,55,.29,12,24),calf=size("calf"+k,36,.28,8,17),lx=cx+dir*(hip*.48);
 shapes+='<g transform="translate('+x+' 0) scale('+dir+' 1)">'+path('M-10 80 Q3 70 '+arm+' 93 Q'+(arm+8)+' 113 '+(arm+6)+' 134 Q'+(fa+13)+' 160 '+(fa+12)+' 185 L'+(fa+15)+' 201 Q'+(fa+14)+' 209 '+(fa+4)+' 204 L'+(fa-2)+' 187 Q2 164 -2 143 Q-9 122 -10 98 Z')+'</g>';
 shapes+=path('M'+(lx-leg)+' 194 Q'+lx+' 182 '+(lx+leg)+' 195 Q'+(lx+leg)+' 224 '+(lx+calf*.7)+' 254 Q'+(lx+calf)+' 275 '+(lx+7)+' 310 L'+(lx+13)+' 324 Q'+(lx+13)+' 331 '+(lx-12)+' 330 Q'+(lx-16)+' 327 '+(lx-7)+' 312 Q'+(lx-calf)+' 283 '+(lx-calf*.7)+' 254 Q'+(lx-leg)+' 224 '+(lx-leg)+' 194 Z');
 lines+=contour('M'+lx+' 208 Q'+(lx+dir*6)+' 237 '+lx+' 250 M'+lx+' 265 Q'+(lx+dir*7)+' 280 '+lx+' 303');
 mark("biceps"+k,x+dir*5,113,arm);mark("forearm"+k,x+dir*10,162,fa);mark("thigh"+k,lx,225,leg);mark("calf"+k,lx,280,calf);
 }
 if(back)lines+=contour('M120 65 Q117 105 120 164 M120 78 Q99 72 85 96 Q95 116 116 128 M120 78 Q141 72 155 96 Q145 116 124 128 M120 178 V206 M91 186 Q102 205 120 197 Q138 205 149 186');
 else lines+=contour('M109 33 L114 33 M126 33 L131 33 M120 34 L118 42 L122 42 M114 47 Q120 50 126 47 M120 72 V88 M120 88 Q99 79 '+(120-ch+5)+' 101 Q100 '+(female?121:112)+' 120 108 Q140 '+(female?121:112)+' '+(120+ch-5)+' 101 Q141 79 120 88 M120 116 V164 M103 130 Q120 138 137 130 M103 151 Q120 159 137 151 M110 182 L120 197 L130 182');
 mark("neck",120,64,neck);mark("shoulderWidth",120,78,sh);mark("shoulders",120,91,sh);mark("chest",120,108,ch);mark("waist",120,145,wa);mark("abdomen",120,165,wa);mark("hips",120,192,hip);
 }
 return '<svg class="body-figure anatomy" viewBox="0 0 240 345" role="group" aria-label="Схематическая анатомическая модель"><defs><linearGradient id="'+id+'"><stop stop-color="#494b54"/><stop offset=".45" stop-color="#999ba5"/><stop offset=".65" stop-color="#777984"/><stop offset="1" stop-color="#41434d"/></linearGradient></defs>'+shapes+lines+marks+'</svg>';
}
export function clinicalZones(p,v,c){
 if(!(p.age>=18))return [];
 const zone=(label,value,bounds,labels)=>({label,value,bounds,labels,index:bounds.findIndex(b=>value<b)===-1?bounds.length:bounds.findIndex(b=>value<b)});
 const out=[];
 if(c.bmi!=null)out.push(zone("ИМТ",c.bmi,[18.5,25,30],["Ниже диапазона","Референсный диапазон","Повышен","Высокий"]));
 if(c.waistHeight!=null&&c.bmi!=null&&c.bmi<35)out.push(zone("Талия / рост",c.waistHeight,[.4,.5,.6],["Ниже диапазона","Референсный диапазон","Повышен","Высокий"]));
 return out;
}
