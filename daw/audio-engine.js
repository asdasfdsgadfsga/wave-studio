// Shared voice generation for AudioContext and OfflineAudioContext.
const voiceMaps=new WeakMap(),noiseBuffers=new WeakMap();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function voice(ctx,dest,{pan=0,volume=1,register}={}) {
  const nodes=[],sources=[];
  const node=(type)=>{const n=ctx[type]();nodes.push(n);return n;};
  const output=node('createGain');output.gain.value=volume;
  const p=node('createStereoPanner');p.pan.value=clamp(pan/100,-1,1);output.connect(p);p.connect(dest);
  function source(type){const n=node(type);sources.push(n);register?.(n,true);n.onended=()=>{register?.(n,false);n._ended=true;if(sources.every(s=>s._ended))nodes.forEach(x=>x.disconnect());};return n;}
  return {node,source,output,sources};
}
function noise(ctx){if(noiseBuffers.has(ctx))return noiseBuffers.get(ctx);const b=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.2),ctx.sampleRate),d=b.getChannelData(0);let seed=137;for(let i=0;i<d.length;i++){seed=(1664525*seed+1013904223)>>>0;d[i]=seed/2147483648-1;}noiseBuffers.set(ctx,b);return b;}
export function renderDrum(ctx,dest,ch,t,options={}) {
  const v=voice(ctx,dest,{...options,pan:clamp((ch.pan||0)+(options.pan||0),-100,100)}),level=ch.volume*(options.velocity??1);
  let map=voiceMaps.get(ctx);if(!map){map=new Map();voiceMaps.set(ctx,map);}
  const key=options.voiceKey||ch.id;
  if(ch.cutItself){for(const src of map.get(key)||[])try{src.stop(t);}catch{}map.set(key,v.sources);}
  if(ch.sampleBuf){const s=v.source('createBufferSource');s.buffer=ch.sampleBuf;s.playbackRate.value=2**(ch.pitch/12)*(options.halftime ? .5 : 1);const g=v.node('createGain');g.gain.value=level*.78;s.connect(g);g.connect(v.output);s.start(t);return;}
  const osc=()=>v.source('createOscillator'),gain=()=>v.node('createGain');
  if(ch.synthType==='kick'||ch.synthType==='bass808'){
    const bass=ch.synthType==='bass808',o=osc(),g=gain(),base=(bass?50:145)*2**(ch.pitch/12);o.type='sine';o.frequency.setValueAtTime(base,t);o.frequency.exponentialRampToValueAtTime(Math.max(base*(bass ? .55 : .28),bass?1:28),t+(bass ? .28 : .08));g.gain.setValueAtTime(Math.max(.00001,level*(bass ? .65 : .72)),t);g.gain.exponentialRampToValueAtTime(.00001,t+(bass?1.35:.45));o.connect(g);g.connect(v.output);o.start(t);o.stop(t+(bass?1.4:.5));return;
  }
  if(ch.synthType==='hihat'||ch.synthType==='openhat'){
    const duration=ch.synthType==='openhat'?.35:.055,f=v.node('createBiquadFilter'),g=gain();f.type='highpass';f.frequency.value=7500;f.connect(g);g.connect(v.output);g.gain.setValueAtTime(Math.max(.00001,level*.16),t);g.gain.exponentialRampToValueAtTime(.00001,t+duration);
    [210,340,570,780].forEach(fr=>{const o=osc();o.type='square';o.frequency.value=fr*8;o.connect(f);o.start(t);o.stop(t+duration);});return;
  }
  const s=v.source('createBufferSource'),f=v.node('createBiquadFilter'),g=gain();s.buffer=noise(ctx);f.type='bandpass';f.frequency.value=2800;f.Q.value=1;g.gain.setValueAtTime(Math.max(.00001,level*.62),t);g.gain.exponentialRampToValueAtTime(.00001,t+.2);s.connect(f);f.connect(g);g.connect(v.output);s.start(t);s.stop(t+.25);
  const o=osc(),og=gain();o.frequency.setValueAtTime(185,t);o.frequency.exponentialRampToValueAtTime(80,t+.08);og.gain.setValueAtTime(Math.max(.00001,level*.38),t);og.gain.exponentialRampToValueAtTime(.00001,t+.12);o.connect(og);og.connect(v.output);o.start(t);o.stop(t+.13);
}
const pitches={C:0,Db:1,D:2,Eb:3,E:4,F:5,Gb:6,G:7,Ab:8,A:9,Bb:10,B:11};
export function renderNote(ctx,dest,n,instrument,t,stepSeconds,options={}) {
  const m=n.fullNote.match(/^([A-G]b?)(\d)$/);if(!m)return;
  const midi=(Number(m[2])+1)*12+pitches[m[1]],freq=440*2**((midi-69)/12)*(options.halftime ? .5 : 1);
  if(!Number.isFinite(freq))return;
  if(instrument.preset==='custom'&&instrument.buffer&&(n.offsetSteps||0)*stepSeconds*2**((midi-60)/12)*(options.halftime ? .5 : 1)>=instrument.buffer.duration)return;
  const v=voice(ctx,dest,{...options,volume:(options.volume??1)*(n.velocity??1)}),duration=Math.max(.06,n.duration*stepSeconds*.95);
  if(instrument.preset==='custom'&&instrument.buffer){const s=v.source('createBufferSource'),g=v.node('createGain');s.buffer=instrument.buffer;s.playbackRate.value=2**((midi-60)/12)*(options.halftime ? .5 : 1);const hold=Math.max(.08,n.duration*stepSeconds);g.gain.setValueAtTime(.68,t);g.gain.exponentialRampToValueAtTime(.00001,t+hold+.1);s.connect(g);g.connect(v.output);s.start(t,(n.offsetSteps||0)*stepSeconds*s.playbackRate.value);s.stop(t+hold+.15);return;}
  const o=v.source('createOscillator'),f=v.node('createBiquadFilter'),g=v.node('createGain');o.connect(f);f.connect(g);g.connect(v.output);g.gain.setValueAtTime(.001,t);
  switch(instrument.preset){
    case 'synth_lead':o.type='sawtooth';o.frequency.value=freq;f.type='lowpass';f.frequency.value=2800;f.Q.value=1.2;g.gain.linearRampToValueAtTime(.25,t+.015);g.gain.setValueAtTime(.22,t+duration*.7);g.gain.exponentialRampToValueAtTime(.00001,t+duration+.05);break;
    case 'synth_808':o.type='sine';o.frequency.setValueAtTime(Math.min(freq,220),t);o.frequency.exponentialRampToValueAtTime(Math.max(freq*.4,25),t+.1);f.type='lowpass';f.frequency.value=800;g.gain.linearRampToValueAtTime(.35,t+.01);g.gain.exponentialRampToValueAtTime(.00001,t+duration+.2);break;
    case 'synth_bell':o.type='sine';o.frequency.value=freq;f.type='highpass';f.frequency.value=350;g.gain.setValueAtTime(.28,t);g.gain.exponentialRampToValueAtTime(.00001,t+duration+.35);break;
    default:o.type='sawtooth';o.frequency.value=freq;f.type='lowpass';f.frequency.setValueAtTime(3200,t);f.frequency.exponentialRampToValueAtTime(300,t+Math.min(.25,duration));f.Q.value=1.5;g.gain.linearRampToValueAtTime(.26,t+.01);g.gain.exponentialRampToValueAtTime(.00001,t+duration+.03);
  }
  o.start(t);o.stop(t+duration+.4);
}
export function renderEvent(ctx,buses,event,t,stepSeconds,options={}){
  const opts={...options,volume:event.track.volume,pan:event.track.pan};
  if(event.kind==='drum')renderDrum(ctx,buses.drums,event.channel,t,{...opts,velocity:event.velocity,voiceKey:event.voiceKey});
  else renderNote(ctx,buses.melody,event.note,event.instrument,t,stepSeconds,opts);
}
export function createOfflineGraph(ctx,settings,clipCurve){
  const master=ctx.createGain();master.gain.value=settings.volumes[0];
  function eq(source,offset,dest){let last=source;['lowshelf','peaking','highshelf'].forEach((type,i)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=[100,1000,5000][i];f.Q.value=1;f.gain.value=settings.eq[offset+i];last.connect(f);last=f;});last.connect(dest);}
  const masterInput=ctx.createGain();masterInput.gain.value=.8;eq(masterInput,6,master);
  const buses={};['drums','melody'].forEach((name,i)=>{const g=ctx.createGain();g.gain.value=settings.volumes[i+1];eq(g,i*3,masterInput);buses[name]=g;});
  const clip=ctx.createWaveShaper();clip.curve=settings.softClipOn?clipCurve:null;
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-1.5;limiter.knee.value=8;limiter.ratio.value=16;limiter.attack.value=.006;limiter.release.value=.18;master.connect(clip);clip.connect(limiter);limiter.connect(ctx.destination);return buses;
}
export function encodeWav(buffer){
  const channels=buffer.numberOfChannels,length=buffer.length,size=length*channels*2,result=new ArrayBuffer(44+size),v=new DataView(result);
  const str=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};str(0,'RIFF');v.setUint32(4,36+size,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,size,true);
  const planes=Array.from({length:channels},(_,c)=>buffer.getChannelData(c));let offset=44;for(let i=0;i<length;i++)for(let c=0;c<channels;c++){const s=clamp(planes[c][i],-1,1);v.setInt16(offset,Math.round(s*(s<0?32768:32767)),true);offset+=2;}return result;
}
