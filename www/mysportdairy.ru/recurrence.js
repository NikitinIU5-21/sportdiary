const recurrenceDayMs = 86400000;
const recurrenceMaxDays = 366;
const recurrenceWeekday = date => (new Date(date).getUTCDay()+6)%7;
function occurrenceDates(start, rule) {
 if (!rule) return [start];
 const startTime = Date.parse(start);
 const endTime = Date.parse(rule.until);
 const days = (endTime-startTime)/recurrenceDayMs;
 if (!Number.isInteger(days) || days<0 || days>recurrenceMaxDays || !Number.isInteger(rule.interval) || rule.interval<1) return [];
 const startDay = recurrenceWeekday(start);
 const weekdays = rule.weekdays?.length ? rule.weekdays : [startDay];
 const dates = [];
 for (let day=0;day<=days;day++) {
  const match = rule.frequency==="daily" ? day%rule.interval===0 :
   rule.frequency==="weekly" && Math.floor((day+startDay)/7)%rule.interval===0 && weekdays.includes((day+startDay)%7);
  if (match) dates.push(new Date(startTime+day*recurrenceDayMs).toISOString().slice(0,10));
 }
 return dates;
}

export { occurrenceDates, recurrenceMaxDays, recurrenceWeekday };
