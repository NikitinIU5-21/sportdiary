import {adaptedWorkout} from './gym-workout-fit.js?v=1';
export function previewWorkout(record,fit,variant){
 if(variant==='adapted'&&fit?.status==='adapt')return adaptedWorkout(record,fit);
 return record;
}
