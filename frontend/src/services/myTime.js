// Stored instants use UTC. Bare dates and local report timestamps already use MYT.
function local(value){
  if(typeof value==='string' && /^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(value)) return value;
  const date=new Date(value);
  return Number.isFinite(+date)?new Date(+date+28800000).toISOString().slice(0,16):'';
}
export function myDate(value){
  return value?local(value).slice(0,10).split('-').reverse().join('/') || '—':'—';
}
export function myTime(value){
  const stamp=local(value);
  if(!value || stamp.length<16) return myDate(value);
  const hour=Number(stamp.slice(11,13));
  return myDate(stamp)+', '+String(hour%12 || 12).padStart(2,'0')+stamp.slice(13,16)+(hour>=12?' PM':' AM');
}
