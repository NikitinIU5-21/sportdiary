// Real native checkbox; readable visual state on touch screens and in keyboard navigation.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function setCompletionRow(key,completed,cols,exerciseName,ordinal){
 return '<tr class="set-completion-row"><td colspan="'+cols+'"><label class="set-completion"><input class="sr" type="checkbox" name="done-'+esc(key)+'" '+(completed?"checked":"")+' aria-label="'+esc(exerciseName+", подход "+ordinal+": выполнен")+'"><span class="set-completion-face" aria-hidden="true"><span class="set-completion-icon"></span><span class="set-pending-text">Выполнить подход</span><span class="set-done-text">Подход выполнен</span><span class="set-undo-text">Отменить</span></span></label></td></tr>';
}
export function firstPendingSet(item){return item?.sets?.findIndex(set=>!set.completed)??-1;}
