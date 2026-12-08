// Musical positions are measured in sixteenth-note steps; a bar has 16 steps.
export const uid = () => globalThis.crypto.randomUUID();
export const copyChannel = c => ({...c, steps:[...c.steps], velocity:[...(c.velocity || c.steps.map(()=>1))], lastSrc:null});
export const copyPattern = p => ({...p, channels:p.channels.map(copyChannel), notes:p.notes.map(n=>({...n})), instrument:{...p.instrument}});
export function copyProject(p) {
  return {...p, patterns:p.patterns.map(copyPattern), tracks:p.tracks.map(t=>({...t})), clips:p.clips.map(c=>({...c})), loop:{...p.loop}};
}
export function createProject(legacy) {
  const drums={id:uid(),name:'Бит A',type:'drums',bars:legacy.barsCount,channels:legacy.channels.map(copyChannel),notes:[],instrument:{preset:'synth_pluck',buffer:null,name:''}};
  const melody={id:uid(),name:'Мелодия A',type:'melody',bars:legacy.barsCount,channels:[],notes:legacy.prNotes.map(n=>({...n})),instrument:{preset:legacy.prPresetType,buffer:legacy.custom,name:legacy.customName||''}};
  const tracks=[{id:uid(),name:'Ударные',type:'drums',color:'#b79adf',volume:1,pan:0,muted:false,solo:false},{id:uid(),name:'Мелодия',type:'melody',color:'#80c5b8',volume:1,pan:0,muted:false,solo:false}];
  const sections=legacy.song||Array.from({length:8},()=>({drums:true,melody:true}));
  const clips=[];
  sections.forEach((s,i)=>{if(s.drums)clips.push({id:uid(),trackId:tracks[0].id,patternId:drums.id,start:i*legacy.barsCount,length:legacy.barsCount});if(s.melody)clips.push({id:uid(),trackId:tracks[1].id,patternId:melody.id,start:i*legacy.barsCount,length:legacy.barsCount});});
  const length=sections.length*legacy.barsCount;
  return {patterns:[drums,melody],tracks,clips,length,loop:{enabled:false,start:0,end:length},selectedPatternId:clips[0]?.patternId||drums.id,selectedClipId:clips[0]?.id||null,songMode:legacy.songMode!==false};
}
export function canPlace(project, clip, exceptId=clip.id) {
  const track=project.tracks.find(t=>t.id===clip.trackId),pattern=project.patterns.find(p=>p.id===clip.patternId);
  return !!track && !!pattern && Number.isInteger(clip.start) && clip.start>=0 && Number.isInteger(clip.length) && clip.length>0 && clip.start+clip.length<=128 && !project.clips.some(c=>c.id!==exceptId && c.trackId===clip.trackId && c.start<clip.start+clip.length && c.start+c.length>clip.start);
}
export function placeClip(project, clip, copy=false) {
  const next={...clip,id:copy?uid():clip.id};
  if(!canPlace(project,next,copy?null:next.id))return null;
  if(copy||!project.clips.some(c=>c.id===next.id))project.clips.push(next);
  else Object.assign(project.clips.find(c=>c.id===next.id),next);
  project.length=Math.max(project.length,next.start+next.length);
  return next;
}
export function makeIndependent(project, clipId) {
  const clip=project.clips.find(c=>c.id===clipId);if(!clip)return null;
  const source=project.patterns.find(p=>p.id===clip.patternId),p=copyPattern(source);
  p.id=uid();p.name=source.name.slice(0,60)+' · копия';project.patterns.push(p);clip.patternId=p.id;project.selectedPatternId=p.id;return p;
}
export function trackAudible(project,track) { return !track.muted && (!project.tracks.some(t=>t.solo)||track.solo); }
function patternEvents(p,step,track,remaining=Infinity) {
  const out=[];
  if(p.type==='drums'){
    const solo=p.channels.some(c=>c.solo);
    p.channels.forEach(c=>{if(c.steps[step]&&!c.muted&&(!solo||c.solo))out.push({kind:'drum',offset:0,channel:c,velocity:c.velocity?.[step]??1,track,voiceKey:`${track.id}:${c.id}`});});
  } else {
    p.notes.forEach(n=>{if(n.step>=step&&n.step<step+1&&n.step-step<remaining)out.push({kind:'note',offset:n.step-step,note:{...n,duration:Math.min(n.duration,remaining-(n.step-step))},instrument:p.instrument,track});});
  }
  return out;
}
export function eventsAtStep(project,absoluteStep,{patternId=null}={}) {
  if(patternId){const p=project.patterns.find(p=>p.id===patternId);if(!p)return [];const track=project.tracks.find(t=>t.type===p.type)||{id:'preview',volume:1,pan:0};return patternEvents(p,absoluteStep%(p.bars*16),{...track,volume:1,pan:0},p.bars*16-absoluteStep%(p.bars*16));}
  const out=[];
  for(const clip of project.clips){if(absoluteStep<clip.start*16||absoluteStep>=(clip.start+clip.length)*16)continue;const t=project.tracks.find(t=>t.id===clip.trackId);if(!t||!trackAudible(project,t))continue;const p=project.patterns.find(p=>p.id===clip.patternId);if(!p)continue;const step=(absoluteStep-clip.start*16)%(p.bars*16);out.push(...patternEvents(p,step,t,Math.min(p.bars*16-step,(clip.start+clip.length)*16-absoluteStep)));}
  return out;
}
export function eventPlan(project,start,end,patternId=null) {
  const result=sustainedAtStep(project,start,{patternId}).map(e=>({...e,note:{...e.note,duration:Math.min(e.note.duration,end-start)},step:0}));for(let step=start;step<end;step++)for(const event of eventsAtStep(project,step,{patternId}))result.push({...event,...(event.note?{note:{...event.note,duration:Math.min(event.note.duration,end-step-event.offset)}}:{}),step:step+event.offset-start});return result;
}
export function sustainedAtStep(project,at,{patternId=null}={}) {
  const clips=patternId?[{patternId,start:0,length:project.patterns.find(p=>p.id===patternId)?.bars,trackId:null}]:project.clips;
  const out=[];
  for(const c of clips){const p=project.patterns.find(p=>p.id===c.patternId);if(!p||p.type!=='melody'||at<c.start*16||at>=(c.start+c.length)*16)continue;const track=patternId?{id:'preview',volume:1,pan:0}:project.tracks.find(t=>t.id===c.trackId);if(!track||!patternId&&!trackAudible(project,track))continue;const local=(at-c.start*16)%(p.bars*16);for(const n of p.notes)if(n.step<local&&n.step+n.duration>local)out.push({kind:'note',offset:0,note:{...n,duration:Math.min(n.step+n.duration-local,p.bars*16-local,(c.start+c.length)*16-at),offsetSteps:local-n.step},instrument:p.instrument,track});}
  return out;
}
export function moveTrack(project,id,toIndex) {
  const from=project.tracks.findIndex(t=>t.id===id);
  if(from<0||!Number.isInteger(toIndex)||toIndex<0||toIndex>=project.tracks.length)return false;
  const [track]=project.tracks.splice(from,1);project.tracks.splice(toIndex,0,track);return true;
}
export function removeTrack(project,id) {
  const index=project.tracks.findIndex(t=>t.id===id);if(index<0)return false;
  project.tracks.splice(index,1);project.clips=project.clips.filter(c=>c.trackId!==id);
  if(!project.clips.some(c=>c.id===project.selectedClipId))project.selectedClipId=null;
  if(project.selectedTrackId===id)project.selectedTrackId=project.tracks[Math.min(index,project.tracks.length-1)]?.id||null;
  return true;
}
export function assertProject(p) {
  const fail=()=>{throw Error('Некорректная структура композиции');};
  const num=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
  const text=(v,max=80)=>typeof v==='string'&&v.length>0&&v.length<=max;
  if(!p||!Array.isArray(p.patterns)||p.patterns.length<1||p.patterns.length>128||!Array.isArray(p.tracks)||p.tracks.length>32||!Array.isArray(p.clips)||p.clips.length>1024||!Number.isInteger(p.length)||!num(p.length,1,128)||typeof p.songMode!=='boolean')fail();
  for(const list of [p.patterns,p.tracks,p.clips])if(list.some(o=>!text(o.id,100))||new Set(list.map(o=>o.id)).size!==list.length)fail();
  for(const t of p.tracks)if(!text(t.name)||!['playlist','drums','melody'].includes(t.type)||!/^#[0-9a-f]{6}$/i.test(t.color)||!num(t.volume,0,1.5)||!num(t.pan,-100,100)||typeof t.muted!=='boolean'||typeof t.solo!=='boolean')fail();
  for(const a of p.patterns){
    if(!text(a.name)||!['drums','melody'].includes(a.type)||![1,2,4,8].includes(a.bars)||!Array.isArray(a.channels)||a.channels.length>48||!Array.isArray(a.notes)||a.notes.length>10000||!a.instrument||!['synth_pluck','synth_lead','synth_808','synth_bell','custom'].includes(a.instrument.preset))fail();
    if(a.channels.some(c=>!(Number.isInteger(c.id)&&c.id>=0||text(c.id,100)))||new Set(a.channels.map(c=>c.id)).size!==a.channels.length)fail();
    if(a.channels.some(c=>!text(c.name,160)||!Array.isArray(c.steps)||c.steps.length!==a.bars*16||!c.steps.every(v=>typeof v==='boolean')||!num(c.volume,0,1)||!num(c.pitch,-24,24)||!num(c.pan,-100,100)||!['kick','snare','hihat','openhat','bass808','clap','rim','tom','perc'].includes(c.synthType)||c.velocity&&(!Array.isArray(c.velocity)||c.velocity.length!==a.bars*16||!c.velocity.every(v=>num(v,0,1)))||c.muted!==undefined&&typeof c.muted!=='boolean'||c.solo!==undefined&&typeof c.solo!=='boolean'))fail();
    if(a.notes.some(n=>!/^(C|Db|D|Eb|E|F|Gb|G|Ab|A|Bb|B)[2-6]$/.test(n.fullNote)||!num(n.step,0,a.bars*16-.001)||!num(n.duration,.0625,128)||n.velocity!==undefined&&!num(n.velocity,0,1)))fail();
  }
  if(p.clips.some(c=>!canPlace(p,c)||c.start+c.length>p.length))fail();
  if(!p.loop||typeof p.loop.enabled!=='boolean'||!Number.isInteger(p.loop.start)||!Number.isInteger(p.loop.end)||!num(p.loop.start,0,p.length-1)||!num(p.loop.end,p.loop.start+1,p.length))fail();
  if(!p.patterns.some(a=>a.id===p.selectedPatternId)||p.selectedClipId!==null&&!p.clips.some(c=>c.id===p.selectedClipId))fail();
  if(p.selectedTrackId!=null&&!p.tracks.some(t=>t.id===p.selectedTrackId))fail();
  return p;
}
