export function recoveryRecommendations({areas={},journal=null,historyAvailable=false}={}){
 const result=[];
 if(!historyAvailable)result.push({id:'history',text:'История нагрузки недоступна. Оценить недавние тренировки невозможно.'});
 else {
  const recent=Object.entries(areas).filter(([,a])=>a.daysSinceLoad===0||a.daysSinceLoad===1).map(([name])=>name);
  if(recent.length)result.push({id:'recent',text:'Недавняя нагрузка: '+recent.join(', ')+'. Перед повторной нагрузкой оцени самочувствие.'});
  else result.push({id:'no-recent',text:'За сегодня и вчера нагрузка не зарегистрирована. Это не подтверждает полное восстановление.'});
 }
 if(!journal||Object.values(journal).every(v=>v==null))result.push({id:'journal',text:'Заполни дневник сна и самочувствия для дополнительного контекста.'});
 else {
  if(journal.fatigue>=4||journal.soreness>=4||journal.stress>=4||journal.energy===1||journal.energy===2)result.push({id:'wellbeing',text:'Самочувствие указывает на повышенную усталость, дискомфорт, стресс или низкую энергию. Рассмотри снижение нагрузки или отдых.'});
  if(journal.sleepQuality===1||journal.sleepQuality===2)result.push({id:'sleep',text:'Отмечено низкое качество сна. Учитывай это при выборе интенсивности.'});
 }
 return result;
}
