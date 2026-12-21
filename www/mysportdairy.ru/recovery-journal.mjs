// Daily self-reported observations; no persistence or physiological scoring.
export function validateRecoveryJournal(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('Invalid journal');
 const result={};
 for(const [key,min,max] of [['sleepMinutes',0,1440],['sleepQuality',1,5],['fatigue',1,5],['soreness',1,5],['stress',1,5],['energy',1,5]]){
  const value=input[key]??null;
  if(value!==null&&(!Number.isInteger(value)||value<min||value>max))throw new RangeError('Invalid '+key);
  result[key]=value;
 }
 return result;
}
