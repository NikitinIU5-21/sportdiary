// Standalone helper for Three.js GLTFLoader. Does not modify Lift Diary.
// A global name-indexed object is required; omitted local targets are identically zero.
export function applyMorphs(root, values, {reset = false} = {}) {
  root.traverse(o => {
    if (!o.morphTargetDictionary || !o.morphTargetInfluences) return;
    for (const [name, i] of Object.entries(o.morphTargetDictionary)) {
      if (Object.hasOwn(values, name)) {
        const v = Number(values[name]);
        if (!Number.isFinite(v)) throw new TypeError(`Invalid weight: ${name}`);
        o.morphTargetInfluences[i] = v;
      } else if (reset) o.morphTargetInfluences[i] = 0;
    }
  });
}
export function byGlobalIndex(names, weights) {
  if (names.length !== weights.length) throw new RangeError('Wrong global weight count');
  return Object.fromEntries(names.map((name,i)=>[name,weights[i]]));
}
