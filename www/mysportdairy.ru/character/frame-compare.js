// Compare visible RGBA, independently of PNG encoder bytes. RGB in fully
// transparent pixels is not visible; partially transparent channels must be
// compared in premultiplied space to avoid exaggerating unpremultiply rounding.
export function compareVisibleFrame(actual,expected){
 if(actual.length!==expected.length||actual.length%4!==0||!actual.length)throw Error('Frame dimensions differ');
 let maxAlpha=0,maxColor=0,changed=0,outsideTolerance=0,total=0;
 for(let i=0;i<actual.length;i+=4){
  const a=actual[i+3],b=expected[i+3],alpha=Math.abs(a-b);
  let color=0;
  for(let k=0;k<3;k++)color=Math.max(color,Math.abs(actual[i+k]*a-expected[i+k]*b)/255);
  maxAlpha=Math.max(maxAlpha,alpha);maxColor=Math.max(maxColor,color);
  if(alpha||color)changed++;
  if(alpha>1||color>2)outsideTolerance++;
  total+=Math.max(alpha,color);
 }
 return {maxAlpha,maxColor,changed,outsideTolerance,mean:total/(actual.length/4)};
}
export function equivalentVisibleFrame(metrics){
 return metrics.maxAlpha<=1&&metrics.maxColor<=2&&metrics.outsideTolerance===0;
}
