// Display-only evidence: never changes checkpoints, formulas or saved runs.
export function holdLabel(who,data){
  const fixed={'Same day':'Same day','3 days':'3D','1 week':'1W','3 months':'3M','12 trading days':'12 sessions','3 weeks, then learned':'3W · adaptive'};
  if(fixed[who.hold])return {text:fixed[who.hold],note:`Suggested checkpoint: ${who.hold}. It is not a required exit.`};
  const average=Number(data.metrics?.average_actual_sessions);
  if(Number.isFinite(average)&&average>0)return {text:`${average.toFixed(1)} sessions avg`,note:`Saved-run actual average: ${average.toFixed(1)} trading sessions through ${data.asOf}. This is an observed duration, not a predicted checkpoint; it updates when a newer saved result is exported.`};
  return {text:'Duration pending',note:'No verified representative holding duration is saved.'};
}
