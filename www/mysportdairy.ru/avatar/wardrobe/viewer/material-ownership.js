// Per-mesh material ownership. Shared GLTF textures stay read-only during tinting.
export function isolateMaterials(root){
 const replaced=new Set();
 root.traverse(o=>{
  if(!o.isMesh||!o.material)return;
  const clone=m=>{if(!m)return m;replaced.add(m);return m.clone();};
  o.material=Array.isArray(o.material)?o.material.map(clone):clone(o.material);
 });
 for(const m of replaced)m.dispose();
}
export function tintOwned(root,color,baseColors,owner=root,protectedRoots=[]){
 if(!root)return;
 const protectedMeshes=new Set();
 for(const node of protectedRoots)node?.traverse(o=>{if(o.isMesh)protectedMeshes.add(o);});
 root.traverse(o=>{
  if(!o.isMesh||protectedMeshes.has(o))return;
  for(const m of(Array.isArray(o.material)?o.material:[o.material])){
   if(!m?.color)continue;
   if(!baseColors.has(m))baseColors.set(m,m.color.clone());
   m.color.copy(baseColors.get(m)).multiply(color);
  }
 });
}
