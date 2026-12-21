// Recovery MVP: absence of observations is not a physiological score.
export const RECOVERY_AREAS = Object.freeze(['Грудь','Спина','Плечи','Руки','Предплечья и кисти','Корпус','Ягодицы и таз','Бёдра','Голени и стопы','Шея']);
export function createRecoveryState() {
  return {period:7, selectedArea:null, readiness:null, sleep:null, wellbeing:null, history:[], recommendations:[], areas:RECOVERY_AREAS.map(name=>({name,load:null})), status:'unavailable'};
}
export function selectRecoveryPeriod(state, period) {
  if (![7,30].includes(period)) throw new RangeError('Unsupported recovery period');
  return {...state,period};
}
