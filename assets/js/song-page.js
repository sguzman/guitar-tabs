import {loadAudit,applyAudit} from "./practice-data.js";
import {secondsPerUnit,transportTempoBounds} from "./timing.js";
import {planSection,describeNote,POSITION_KEYS,FINGERS,PLUCK} from "./hand-guide.js";

const body=document.body;
const slug=body.dataset.song;
const rootPath=body.dataset.root || "../..";
const $=s=>document.querySelector(s);
const STRING_Y={e:19,B:57,G:95,D:133,A:171,E:209};

let handPlans=new Map(), showFingering=true;
let song=null, selectedSection=-1, flat=[], cursor=0, playing=false, loop=false, audio=null, timers=[], nodes=[], runId=0;
let masterBus=null, pendingPlay=false;
let transportUnit=0, transportStartUnit=0, transportAudioStart=0, scheduleIndex=0, schedulerTimer=null, transportFrame=null;
const AUDIO_START_LEAD=.12,SCHEDULER_LOOKAHEAD_SEC=.9,SCHEDULER_INTERVAL_MS=40;

function safe(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[m]));}
function currentTiming(){return song.musical;}
function tempoSecondsPerUnit(){return secondsPerUnit(Number($("#tempo").value),currentTiming().unitsPerQuarter||1);}
function transportSecondsAtUnit(unit){return Math.max(0,Number(unit)||0)*tempoSecondsPerUnit();}
function transportUnitAtSeconds(seconds){return Math.max(0,Number(seconds)||0)/tempoSecondsPerUnit();}
function transportSecondsBetween(a,b){return Math.max(0,(b-a)*tempoSecondsPerUnit());}
function activeSections(){return selectedSection===-1?song.sections:[song.sections[selectedSection]];}
function buildFlat(){
  flat=[];let global=0;
  activeSections().forEach((section,si)=>section.measures.forEach((m,mi)=>{m.events.forEach((e,ei)=>{if(e.type==="note")flat.push({section,si,measure:m,mi,event:e,ei,start:global+e.start});});global+=m.duration;}));
  flat.sort((a,b)=>a.start-b.start);cursor=Math.min(cursor,Math.max(0,flat.length-1));updateStatus();
}

function renderHero(){
  document.documentElement.style.setProperty("--accent",song.presentation.accent);
  document.title=`${song.identity.displayTitle} — Guitar Tabs`;
  $("#eyebrow").textContent=`${song.origin.category} · Guitar tablature`;
  $("#title").textContent=song.identity.displayTitle;
  $("#subtitle").textContent=`${song.identity.composer.name}${song.origin.franchise?` · ${song.origin.franchise}`:""} · ${song.presentation.description}`;
  const badges=[song.arrangement.tuning.name,song.arrangement.difficulty.label,song.musical.meter,`max fret ${song.stats.maxFret}`,`timing ${song.verification.timing.confidence}`,"Guitar practice"];
  $("#badges").innerHTML=badges.map(b=>`<span class="badge">${safe(b)}</span>`).join("");
  $("#jsonLink").href=`${rootPath}/data/songs/${slug}.json`;
  $("#repoLink").href=`https://github.com/sguzman/guitar-tabs/blob/main/data/songs/${slug}.json`;
}

function renderControls(resetTempo=false){
  const timing=currentTiming(),tempo=$("#tempo"),bounds=transportTempoBounds(timing.bpmRange,timing.defaultBpm);
  tempo.min=bounds.min;tempo.max=bounds.max;tempo.step=1;
  if(resetTempo||!tempo.value)tempo.value=timing.defaultBpm;
  $("#tempoOut").textContent=tempo.value+" BPM";
  const gate=$("#gate");gate.value=song.playback.gatePercent||86;$("#gateOut").textContent=gate.value+"%";
  const labels={guitar:"Steel-string guitar",piano:"Piano",both:"Guitar + piano",celesta:"Celesta","guitar-celesta":"Guitar + celesta","guitar-piano":"Guitar + piano"};
  $("#instrument").innerHTML=song.playback.instrumentOptions.map(v=>'<option value="'+safe(v)+'" '+(v===song.playback.defaultInstrument?'selected':'')+'>'+safe(labels[v]||v)+'</option>').join("");
}

function renderSectionButtons(){
  const host=$("#sectionButtons");host.innerHTML="";
  const all=document.createElement("button");all.textContent="All sections";all.className=selectedSection===-1?"active":"";all.onclick=()=>{stop(true);selectedSection=-1;renderAll();};host.appendChild(all);
  song.sections.forEach((s,i)=>{const b=document.createElement("button");b.textContent=s.name;b.className=i===selectedSection?"active":"";b.onclick=()=>{stop(true);selectedSection=i;renderAll();};host.appendChild(b);});
}

function guideFor(section,mi,ei){return handPlans.get(section.id)?.get(mi+":"+ei);}
function renderGuide(host){
  const a=song.arrangement,t=song.taxonomy||{},card=document.createElement("section");
  card.className="hand-guide";
  const list=(items)=>Array.isArray(items)&&items.length?items.map(x=>'<li>'+safe(x)+'</li>').join(""):'<li>Not specified in source.</li>';
  const bands=POSITION_KEYS.filter(k=>a.handPositions?.[k]).map(k=>{const p=a.handPositions[k];return '<div class="position-chip"><i class="position-swatch '+safe(k)+'"></i><span><b>'+safe(p.label)+'</b><small>'+ (k==="open"?"No fretting finger":"Suggested index at fret "+safe(p.frets?.[0]))+'</small></span></div>';}).join("");
  card.innerHTML='<div class="guide-header"><div><div class="eyebrow">Playing guide</div><h2>How to play this arrangement</h2></div><label class="toggle-control"><input id="showFingering" type="checkbox" '+(showFingering?'checked':'')+'> Show finger labels</label></div>'+
    '<div class="guide-facts"><div><small>Tuning · low to high</small><b>'+safe(a.tuning?.strings?.join(" · "))+'</b></div><div><small>Strings used</small><b>'+safe(a.stringsUsed?.join(" · ")||"Not specified")+'</b></div><div><small>Fret range</small><b>'+safe(a.fretRange?.min??"—")+'–'+safe(a.fretRange?.max??"—")+'</b></div><div><small>Pinky (original arrangement)</small><b>'+(a.pinkyRequired===false?"Not required":a.pinkyRequired===true?"May be required":"Not specified")+'</b></div></div>'+
    '<div class="guide-subhead">Original hand-position colors</div><div class="position-chips">'+bands+'</div>'+
    '<p class="guide-note">Fret number stays inside the colored box. Small labels beneath it are suggested fretting finger (0–4) and plucking finger (p/i/m). A ↔ marks a suggested hand shift. Position colors are recovered from the arrangement; finger assignments are newly generated, not verified original fingerings. Articulation, muting, dynamics and expression are not prescribed when absent from the source.</p>'+
    '<div class="guide-hands"><div><b>Fretting hand (left on a right-handed guitar)</b><p>0 = open · 1 = index · 2 = middle · 3 = ring · 4 = pinky. Move the hand as needed rather than stretching; three-finger suggestions are preferred where the arrangement does not require pinky.</p></div><div><b>Plucking hand (right on a right-handed guitar)</b><p>p = thumb · i = index · m = middle · a = ring. Suggested i/m alternation for treble melodies and thumb on bass strings; use a comfortable alternative if needed.</p></div></div>'+
    '<details class="guide-detail"><summary>Original technique and learning notes</summary><div class="guide-hands"><div><b>Techniques</b><ul>'+list(t.techniques)+'</ul></div><div><b>Learning goals</b><ul>'+list(t.learningGoals)+'</ul></div><div><b>Arrangement goals</b><ul>'+list(a.simplificationGoals)+'</ul></div></div></details>'+
    '<div class="guide-inspector" id="noteGuide"><b>Selected note</b><p>Click a fret box to see its fingering and duration.</p></div>';
  host.appendChild(card);
  card.querySelector("#showFingering").onchange=e=>{showFingering=e.target.checked;host.classList.toggle("hide-fingering",!showFingering);};
  host.classList.toggle("hide-fingering",!showFingering);
}
function showNoteGuide(section,mi,ei){
  const e=section?.measures?.[mi]?.events?.[ei],g=section&&guideFor(section,mi,ei),host=$("#noteGuide");
  if(!host||!g||!e)return;
  const d=describeNote(e,g,song.musical.unitsPerQuarter);
  host.innerHTML='<div class="inspector-title"><b>'+safe(section.name)+' · '+safe(section.measures[mi].label)+'</b><span>'+safe(e.string)+' string · fret '+safe(e.fret)+'</span></div><div class="inspector-grid">'+[["Fretting hand",d.left],["Plucking hand",d.right],["Original position",d.position],["Movement",d.shift],["Attack within group",d.attack],["Notated duration",d.timing],["Melody role",d.anchor]].map(([k,v])=>'<div><small>'+safe(k)+'</small><b>'+safe(v)+'</b></div>').join("")+'</div>';
}
function renderPractice(){
  const host=$("#tabs");host.innerHTML="";host.className="card tab-wrap";renderGuide(host);
  activeSections().forEach(section=>{
    const sec=document.createElement("section");sec.className="section-block";
    const total=section.measures.reduce((a,m)=>a+m.duration,0);
    const plans=handPlans.get(section.id),shifts=[...plans.values()].filter(g=>g.shift).length;
    sec.innerHTML=`<div class="section-head"><h2>${safe(section.name)}</h2><span>${safe(section.description||"")} · ${section.measures.length} groups</span></div>`;
    const summary=document.createElement("p");summary.className="section-guide-summary";summary.textContent=plans.size+" notes · "+shifts+" suggested fretting-hand shifts · practice slowly before increasing tempo";sec.appendChild(summary);
    const scroll=document.createElement("div");scroll.className="tab-scroll";
    const grid=document.createElement("div");grid.className="tab-grid";grid.style.minWidth=`${Math.max(760,total*44)}px`;
    const labels=document.createElement("div");labels.className="string-labels";
    ["e","B","G","D","A","E"].forEach(n=>{const d=document.createElement("div");d.className="string-label";d.textContent=n;labels.appendChild(d);});
    const staff=document.createElement("div");staff.className="staff";
    ["e","B","G","D","A","E"].forEach(n=>{const l=document.createElement("span");l.className="string-line";l.style.top=`${STRING_Y[n]}px`;staff.appendChild(l);});
    let measureStart=0;
    section.measures.forEach((m,mi)=>{
      const left=measureStart/total*100,ml=document.createElement("span");ml.className="measure-line";ml.style.left=`${left}%`;staff.appendChild(ml);
      const lab=document.createElement("span");lab.className="measure-label";lab.style.left=`${left}%`;lab.textContent=m.label;staff.appendChild(lab);
      for(let b=1;b<Math.floor(m.duration);b++){const bl=document.createElement("span");bl.className="beat-line";bl.style.left=`${(measureStart+b)/total*100}%`;staff.appendChild(bl);}
      m.events.forEach((e,ei)=>{
        if(e.type!=="note")return;
        const local=m.duration?(.055*m.duration+e.start*.89):e.start,x=(measureStart+local)/total*100;
        const n=document.createElement("button");n.type="button";n.className=`note ${e.position}${e.anchor?" anchor":""}`;const g=guideFor(section,mi,ei),d=describeNote(e,g,song.musical.unitsPerQuarter);
        n.textContent=e.fret;const fingering=document.createElement("span");fingering.className="finger-label";fingering.textContent=(g.shift?"↔ ":"")+g.finger+"·"+(g.pluck||"–");n.appendChild(fingering);n.style.left=`${x}%`;n.style.top=`${STRING_Y[e.string]}px`;
        n.dataset.section=section.id;n.dataset.measure=mi;n.dataset.event=ei;n.title=e.string+" string · fret "+e.fret+" · "+d.left+" · "+d.right+" · "+d.timing;n.setAttribute("aria-label",n.title);
        n.onclick=()=>auditionPractice(section.id,mi,ei,n);staff.appendChild(n);
      });
      measureStart+=m.duration;
    });
    const end=document.createElement("span");end.className="measure-line";end.style.left="100%";staff.appendChild(end);
    grid.append(labels,staff);scroll.appendChild(grid);sec.appendChild(scroll);host.appendChild(sec);
  });
  const leg=document.createElement("div");leg.className="legend";leg.innerHTML='<span><i class="lopen"></i>open</span><span><i class="llow"></i>frets 1–3</span><span><i class="lmid"></i>frets 3–5</span><span><i class="lupper"></i>frets 6–8</span><span><i class="lhigh"></i>frets 8–10</span><span>outlined = melody anchor</span>';host.appendChild(leg);
}

function renderMetadata(){
  const timing=currentTiming(),meta=[["Composer",song.identity.composer.name],["Category",song.origin.category],["Era",song.origin.era],["Year",song.origin.year??"—"],["Original key",song.origin.originalKey??"—"],["Arranged key",song.arrangement.arrangedKey??"—"],["Meter",timing.meter],["Tempo unit",timing.tempoUnit],["Difficulty",`${song.arrangement.difficulty.label} (${song.arrangement.difficulty.rating}/5)`],["Max fret",song.stats.maxFret],["Practice notes",song.stats.notes],["Note confidence",song.verification.notes.confidence],["Timing confidence",song.verification.timing.confidence],["Timing method",song.verification.timing.method],["Pinky required",song.arrangement.pinkyRequired?"yes":"no"]];
  $("#metaGrid").innerHTML=meta.map(([a,b])=>`<div class="meta-item"><small>${safe(a)}</small><b>${safe(b)}</b></div>`).join("");
  $("#sourceList").innerHTML=song.sources.map(src=>`<li><a href="${safe(src.url)}" target="_blank" rel="noreferrer">${safe(src.label)}</a> — ${safe(src.kind)}</li>`).join("");
  $("#qualityNote").textContent=(song.verification.notesAboutQuality||[]).join(" ");
}
function renderHelp(){$("#helpText").innerHTML='<b>Practice controls:</b> <kbd>Space</kbd> play/pause · <kbd>←</kbd>/<kbd>→</kbd> step note-by-note · click any fret box to audition it · click a section name to isolate it. Box color is hand position; box number is fret; horizontal spacing carries attack timing.';}
function renderAll(){stop(false);renderSectionButtons();renderPractice();buildFlat();highlight();renderMetadata();renderHelp();}

function ensureAudio(){
  if(!audio){
    // iOS otherwise treats Web Audio as ambient/ringer audio and can mute it in Silent Mode.
    try{if(navigator.audioSession&&"type" in navigator.audioSession)navigator.audioSession.type="playback";}
    catch(error){console.warn("Could not select playback audio session",error);}
    audio=new (window.AudioContext||window.webkitAudioContext)();
    const comp=audio.createDynamicsCompressor();
    comp.threshold.value=-12;comp.knee.value=18;comp.ratio.value=3;comp.attack.value=.008;comp.release.value=.18;
    const gain=audio.createGain();gain.gain.value=.9;comp.connect(gain).connect(audio.destination);masterBus={input:comp,gain};
    audio.addEventListener("statechange",()=>{
      if(playing&&audio.state!=="running"){
        pause();
        $("#status").textContent="Audio interrupted. Tap Play to resume.";
      }
    });
  }
  return audio;
}
function hz(midi){return 440*Math.pow(2,(midi-69)/12);}
function trackNode(n){
  nodes.push(n);
  if(n.addEventListener)n.addEventListener("ended",()=>{const i=nodes.indexOf(n);if(i>=0)nodes.splice(i,1);},{once:true});
  return n;
}
function envelope(start,hold,peak=.18,attack=.006,release=.24,destination=null){
  const g=audio.createGain(),dest=destination||audio.destination,end=start+Math.max(attack+.02,hold),tail=end+release;
  g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(peak,start+attack);
  g.gain.linearRampToValueAtTime(Math.max(.0002,peak*.72),end);
  g.gain.exponentialRampToValueAtTime(.0001,tail);g.connect(dest);return {gain:g,stop:tail+.04};
}
function pianoRegisterGain(midi){
  const m=Number(midi);
  if(!Number.isFinite(m)||m>=60)return 1;
  if(m<=36)return 2;
  return 1+(60-m)/24;
}
function piano(midi,start,seconds,level=1,destination=null){
  const low=Math.max(0,Math.min(1,(60-Number(midi))/24)),registerGain=pianoRegisterGain(midi);
  const env=envelope(start,seconds,.17*level*registerGain,.006,.55,destination);
  [[1,"triangle",1],[2,"sine",.30+.28*low],[3,"sine",.11+.10*low],[4,"sine",.05*low]].forEach(([mult,type,amt])=>{
    if(amt<=0)return;
    const o=trackNode(audio.createOscillator()),g=audio.createGain();
    o.type=type;o.frequency.setValueAtTime(hz(midi)*mult,start);g.gain.value=amt;
    o.connect(g).connect(env.gain);o.start(start);o.stop(env.stop);
  });
}
function guitar(midi,start,seconds,level=1,destination=null){const env=envelope(start,seconds,.21*level,.004,.34,destination),body=audio.createBiquadFilter(),o=trackNode(audio.createOscillator()),h=trackNode(audio.createOscillator()),hg=audio.createGain();body.type="lowpass";body.frequency.setValueAtTime(4200,start);body.frequency.exponentialRampToValueAtTime(900,start+Math.max(.12,seconds));o.type="triangle";o.frequency.setValueAtTime(hz(midi),start);h.type="sine";h.frequency.setValueAtTime(hz(midi)*2,start);hg.gain.setValueAtTime(.12,start);hg.gain.exponentialRampToValueAtTime(.0001,start+Math.max(.07,seconds*.62));o.connect(body);h.connect(hg).connect(body);body.connect(env.gain);o.start(start);h.start(start);o.stop(env.stop);h.stop(env.stop);}
function celesta(midi,start,seconds,level=1,destination=null){const env=envelope(start,seconds,.15*level,.003,.38,destination);[[1,1],[2,.48],[3,.22],[4,.1],[6,.05]].forEach(([mult,amt])=>{const o=trackNode(audio.createOscillator()),g=audio.createGain();o.type="sine";o.frequency.setValueAtTime(hz(midi)*mult,start);g.gain.setValueAtTime(amt,start);g.gain.exponentialRampToValueAtTime(.0001,start+Math.max(.07,seconds*(mult===1?1:.62)));o.connect(g).connect(env.gain);o.start(start);o.stop(env.stop);});}
function bowed(midi,start,seconds,level=1,kind="violin",destination=null){
  const cello=kind==="cello",registerGain=cello?orchestralRegisterGain(midi,55,1.7):1,env=envelope(start,seconds,(cello?.18:.085)*level*registerGain,.035,cello?.34:.26,destination),f=audio.createBiquadFilter(),o=trackNode(audio.createOscillator());
  o.type=cello?"triangle":"sawtooth";o.frequency.setValueAtTime(hz(midi),start);f.type="lowpass";f.frequency.value=cello?2200:3400;o.connect(f).connect(env.gain);
  if(cello&&midi<48){const h=trackNode(audio.createOscillator()),hg=audio.createGain();h.type="sine";h.frequency.value=hz(midi)*2;hg.gain.value=.24;h.connect(hg).connect(env.gain);h.start(start);h.stop(env.stop);}
  o.start(start);o.stop(env.stop);
}
function voiceTone(midi,start,seconds,level=1,destination=null){
  const env=envelope(start,seconds,.14*level,.02,.36,destination),o=trackNode(audio.createOscillator());o.type="sawtooth";o.frequency.setValueAtTime(hz(midi),start);
  const voiceBody=audio.createBiquadFilter(),bodyGain=audio.createGain();
  voiceBody.type="lowpass";voiceBody.frequency.value=1900;voiceBody.Q.value=.7;bodyGain.gain.value=.68;
  o.connect(voiceBody).connect(bodyGain).connect(env.gain);
  [[650,.40,3.0],[1200,.25,3.4],[2500,.14,4.0]].forEach(([freq,amp,q])=>{const f=audio.createBiquadFilter(),g=audio.createGain();f.type="bandpass";f.frequency.value=freq;f.Q.value=q;g.gain.value=amp;o.connect(f).connect(g).connect(env.gain);});
  o.start(start);o.stop(env.stop);
}
function orchestralRegisterGain(midi,knee=55,maxGain=1.7){
  const m=Number(midi);if(!Number.isFinite(m)||m>=knee)return 1;
  return Math.min(maxGain,1+(knee-m)/24*(maxGain-1));
}
function fluteTone(midi,start,seconds,level=1,destination=null){
  const env=envelope(start,seconds,.12*level,.018,.24,destination),fund=hz(midi);
  [[1,"sine",1],[2,"sine",.16],[3,"sine",.05]].forEach(([mult,type,amt])=>{if(fund*mult>17000)return;const o=trackNode(audio.createOscillator()),g=audio.createGain();o.type=type;o.frequency.value=fund*mult;g.gain.value=amt;o.connect(g).connect(env.gain);o.start(start);o.stop(env.stop);});
}
function oboeTone(midi,start,seconds,level=1,destination=null){
  const env=envelope(start,seconds,.105*level,.022,.28,destination),o=trackNode(audio.createOscillator()),f=audio.createBiquadFilter();
  o.type="sawtooth";o.frequency.value=hz(midi);f.type="bandpass";f.frequency.value=1150;f.Q.value=.7;o.connect(f).connect(env.gain);o.start(start);o.stop(env.stop);
}
function clarinetTone(midi,start,seconds,level=1,destination=null){
  const env=envelope(start,seconds,.12*level*orchestralRegisterGain(midi,52,1.35),.018,.30,destination),o=trackNode(audio.createOscillator()),f=audio.createBiquadFilter();
  o.type="square";o.frequency.value=hz(midi);f.type="lowpass";f.frequency.value=2300;f.Q.value=.5;o.connect(f).connect(env.gain);o.start(start);o.stop(env.stop);
}
function bassoonTone(midi,start,seconds,level=1,destination=null){
  const boost=orchestralRegisterGain(midi,58,1.65),env=envelope(start,seconds,.13*level*boost,.025,.34,destination),o=trackNode(audio.createOscillator()),f=audio.createBiquadFilter();
  o.type="sawtooth";o.frequency.value=hz(midi);f.type="lowpass";f.frequency.value=1450;f.Q.value=.6;o.connect(f).connect(env.gain);o.start(start);o.stop(env.stop);
}
function hornTone(midi,start,seconds,level=1,destination=null){
  const boost=orchestralRegisterGain(midi,55,1.35),env=envelope(start,seconds,.12*level*boost,.035,.38,destination),o=trackNode(audio.createOscillator()),f=audio.createBiquadFilter();
  o.type="sawtooth";o.frequency.value=hz(midi);f.type="lowpass";f.frequency.value=1050;f.Q.value=.45;o.connect(f).connect(env.gain);o.start(start);o.stop(env.stop);
}
function generic(midi,start,seconds,level=1,destination=null){const env=envelope(start,seconds,.10*level*orchestralRegisterGain(midi,50,1.35),.012,.30,destination),o=trackNode(audio.createOscillator());o.type="triangle";o.frequency.value=hz(midi);o.connect(env.gain);o.start(start);o.stop(env.stop);}
function toneFor(mode,midi,start,seconds,level=1,destination=null){if(mode==="guitar")guitar(midi,start,seconds,level,destination);else if(mode==="piano")piano(midi,start,seconds,level,destination);else if(mode==="celesta")celesta(midi,start,seconds,level,destination);else if(mode==="voice")voiceTone(midi,start,seconds,level,destination);else if(mode==="flute")fluteTone(midi,start,seconds,level,destination);else if(mode==="oboe")oboeTone(midi,start,seconds,level,destination);else if(mode==="clarinet")clarinetTone(midi,start,seconds,level,destination);else if(mode==="bassoon")bassoonTone(midi,start,seconds,level,destination);else if(mode==="horn")hornTone(midi,start,seconds,level,destination);else if(mode==="violin"||mode==="strings")bowed(midi,start,seconds,level,"violin",destination);else if(mode==="cello")bowed(midi,start,seconds,level,"cello",destination);else if(mode==="both"||mode==="guitar-piano"){guitar(midi,start,seconds,.68*level,destination);piano(midi,start,seconds,.60*level,destination);}else if(mode==="guitar-celesta"){guitar(midi,start,seconds,.64*level,destination);celesta(midi,start,seconds,.68*level,destination);}else generic(midi,start,seconds,level,destination);}
function toneForEntry(x,start,seconds){toneFor($("#instrument").value,x.event.midi,start,seconds,1);}

function clearTimers(){timers.forEach(clearTimeout);timers=[];}
function later(fn,ms){const id=setTimeout(fn,Math.max(0,ms));timers.push(id);}
function stopNodes(){nodes.slice().forEach(n=>{try{n.stop();}catch(_){}});nodes=[];}
function clearScheduler(){if(schedulerTimer){clearTimeout(schedulerTimer);schedulerTimer=null;}if(transportFrame){cancelAnimationFrame(transportFrame);transportFrame=null;}}
function clearHighlights(){document.querySelectorAll(".note.live,.note.next,.note.dimmed").forEach(n=>n.classList.remove("live","next","dimmed"));}
function playbackEndUnit(){
  return flat.reduce((m,x)=>Math.max(m,x.start+x.event.duration),0);
}
function transportUnitForAudioTime(contextTime){
  if(!playing||!audio)return transportUnit;
  const elapsed=Math.max(0,Number(contextTime)-transportAudioStart);
  const secPerUnit=tempoSecondsPerUnit();
  return Math.min(playbackEndUnit(),transportStartUnit+elapsed/secPerUnit);
}
function audibleContextTime(){
  if(!audio)return 0;
  if(typeof audio.getOutputTimestamp==="function"){
    try{
      const stamp=audio.getOutputTimestamp();
      if(Number.isFinite(stamp?.contextTime)&&stamp.contextTime>=0)return stamp.contextTime;
    }catch(_){}
  }
  const outputLag=Math.max(Number(audio.outputLatency)||0,Number(audio.baseLatency)||0);
  return Math.max(0,audio.currentTime-outputLag);
}
function currentTransportUnit(){return transportUnitForAudioTime(audibleContextTime());}
function schedulerTransportUnit(){return transportUnitForAudioTime(audio?.currentTime??0);}
function lowerBoundStart(unit){
  let lo=0,hi=flat.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(flat[mid].start<unit)lo=mid+1;else hi=mid;}
  return lo;
}
function lastOnsetIndex(unit){
  const i=lowerBoundStart(unit+1e-7)-1;return Math.max(0,Math.min(flat.length-1,i));
}
function stop(reset=true){
  const pos=currentTransportUnit();runId++;playing=false;pendingPlay=false;clearScheduler();clearTimers();stopNodes();
  transportUnit=reset?0:pos;if(reset)cursor=0;else if(flat.length)cursor=lastOnsetIndex(transportUnit);
  clearHighlights();updateButtons();highlight();updateStatus();
}
function pause(){
  if(!playing&&!pendingPlay)return;
  const pos=currentTransportUnit();runId++;playing=false;pendingPlay=false;clearScheduler();stopNodes();transportUnit=pos;if(flat.length)cursor=lastOnsetIndex(pos);updateButtons();highlight();updateStatus();
}
function activePlayEvents(){const anchorsOnly=$("#salvage").checked;return flat.map((x,i)=>({...x,flatIndex:i})).filter(x=>!anchorsOnly||x.event.anchor);}
function scheduleEntry(x,unitNow,horizonUnit,gate){
  const endUnit=x.start+x.event.duration;if(endUnit<=unitNow+1e-8)return;
  const overlap=Math.max(0,unitNow-x.start),effectiveStart=Math.max(unitNow,x.start);
  const when=overlap>0?audio.currentTime+.018:transportAudioStart+transportSecondsBetween(transportStartUnit,x.start);
  if(when>audio.currentTime+SCHEDULER_LOOKAHEAD_SEC+.05)return;
  const seconds=Math.max(.001,endUnit-effectiveStart)*tempoSecondsPerUnit();
  toneForEntry(x,Math.max(audio.currentTime+.012,when),Math.max(.045,seconds*gate));
}
function schedulerStep(myRun){
  if(!playing||myRun!==runId)return;
  const unitNow=schedulerTransportUnit(),nowSec=transportSecondsAtUnit(unitNow),horizonUnit=transportUnitAtSeconds(nowSec+SCHEDULER_LOOKAHEAD_SEC),gate=Number($("#gate").value)/100,candidates=activePlayEvents();
  while(scheduleIndex<candidates.length&&candidates[scheduleIndex].start<horizonUnit){
    scheduleEntry(candidates[scheduleIndex],unitNow,horizonUnit,gate);scheduleIndex++;
  }
  schedulerTimer=setTimeout(()=>schedulerStep(myRun),SCHEDULER_INTERVAL_MS);
}
function visualStep(myRun){
  if(!playing||myRun!==runId)return;
  const unit=currentTransportUnit(),end=playbackEndUnit();
  if(flat.length){const idx=lastOnsetIndex(unit);if(idx!==cursor){cursor=idx;highlight();}}
  updateStatus(unit);
  if(unit>=end-.002){
    if(loop){transportUnit=0;playing=false;clearScheduler();stopNodes();cursor=0;play();return;}
    playing=false;transportUnit=end;clearScheduler();stopNodes();updateButtons();highlight();updateStatus(end);return;
  }
  transportFrame=requestAnimationFrame(()=>visualStep(myRun));
}
function beginPlayback(myRun){
  if(myRun!==runId||audio.state!=="running")return;
  pendingPlay=false;
  const end=playbackEndUnit();if(transportUnit>=end-.002)transportUnit=0;
  if(transportUnit===0&&cursor>0)transportUnit=flat[cursor]?.start??0;
  playing=true;
  transportStartUnit=transportUnit;transportAudioStart=audio.currentTime+AUDIO_START_LEAD;
  const candidates=activePlayEvents();scheduleIndex=0;
  while(scheduleIndex<candidates.length&&candidates[scheduleIndex].start+candidates[scheduleIndex].event.duration<=transportStartUnit+1e-8)scheduleIndex++;
  if($("#salvage").checked)document.querySelectorAll(".note:not(.anchor)").forEach(n=>n.classList.add("dimmed"));
  updateButtons();schedulerStep(myRun);visualStep(myRun);
}
function play(){
  if(!flat.length)return;
  clearScheduler();stopNodes();
  const myRun=++runId;
  try{ensureAudio();}
  catch(error){console.error("Audio initialization failed",error);$("#status").textContent="Audio unavailable in this browser.";return;}
  if(audio.state==="running"){beginPlayback(myRun);return;}
  pendingPlay=true;updateButtons();updateStatus();
  // resume() must be called directly from the user's tap, not from a deferred callback.
  // Await its state transition before scheduling audio or advancing the score.
  const onReady=()=>{
    if(myRun!==runId)return;
    if(audio.state==="running"){beginPlayback(myRun);return;}
    pendingPlay=false;updateButtons();updateStatus();$("#status").textContent="Audio blocked. Tap Play to retry.";
  };
  const onError=error=>{
    if(myRun!==runId)return;
    console.warn("Audio could not resume",error);
    pendingPlay=false;updateButtons();updateStatus();$("#status").textContent="Audio blocked. Tap Play to retry.";
  };
  try{Promise.resolve(audio.resume()).then(onReady,onError);}catch(error){onError(error);}
}
function findNoteEl(x){return document.querySelector(`.note[data-section="${CSS.escape(x.section.id)}"][data-measure="${x.mi}"][data-event="${x.ei}"]`);}
function highlight(){document.querySelectorAll(".note.live,.note.next").forEach(n=>n.classList.remove("live","next"));if(!flat.length){return;}const selected=flat[cursor];showNoteGuide(selected.section,selected.mi,selected.ei);const start=selected.start;flat.forEach(x=>{if(Math.abs(x.start-start)<1e-8)findNoteEl(x)?.classList.add("live");});const next=flat.find(x=>x.start>start+1e-8);if(next){const ns=next.start;flat.forEach(x=>{if(Math.abs(x.start-ns)<1e-8)findNoteEl(x)?.classList.add("next");});}}
function updateButtons(){$("#play").textContent=pendingPlay?"… Starting audio":playing?"▶ Playing":"▶ Play";$("#loop").classList.toggle("active",loop);}
function updateStatus(unit=currentTransportUnit()){const total=flat.length,pos=total?cursor+1:0;$("#counter").textContent=`${pos} / ${total}`;const end=playbackEndUnit(),p=end?Math.max(0,Math.min(1,unit/end)):0;$("#progress").style.width=`${p*100}%`;$("#status").textContent=playing?"Playing":pendingPlay?"Starting audio…":(transportUnit>0?"Paused / positioned":"Ready");}
function auditionPractice(sectionId,mi,ei,el){
  pause();showNoteGuide(song.sections.find(s=>s.id===sectionId),mi,ei);const myRun=++runId;
  try{ensureAudio();}
  catch(error){console.error("Audio initialization failed",error);$("#status").textContent="Audio unavailable in this browser.";return;}
  const sound=()=>{
    if(myRun!==runId||audio.state!=="running")return;
    const section=song.sections.find(s=>s.id===sectionId),e=section.measures[mi].events[ei];
    toneFor($("#instrument").value,e.midi,audio.currentTime+.02,Math.max(.18,e.duration*tempoSecondsPerUnit()*Number($("#gate").value)/100));
    document.querySelectorAll(".note.live").forEach(n=>n.classList.remove("live"));el.classList.add("live");later(()=>el.classList.remove("live"),500);
    updateStatus();
  };
  if(audio.state==="running"){sound();return;}
  $("#status").textContent="Starting audio…";
  const onError=error=>{if(myRun!==runId)return;console.warn("Note audition audio could not resume",error);$("#status").textContent="Audio blocked. Tap a note or Play to retry.";};
  try{Promise.resolve(audio.resume()).then(()=>{if(myRun!==runId)return;if(audio.state==="running")sound();else onError(new Error(audio.state));},onError);}catch(error){onError(error);}
}
function bind(){
  $("#play").onclick=()=>playing?pause():play();$("#pause").onclick=pause;$("#stop").onclick=()=>stop(true);$("#loop").onclick=()=>{loop=!loop;updateButtons();};

  $("#tempo").oninput=e=>{const wasPlaying=playing;if(wasPlaying)pause();$("#tempoOut").textContent=`${e.target.value} BPM`;if(wasPlaying)play();};$("#gate").oninput=e=>{$("#gateOut").textContent=`${e.target.value}%`;};
  document.addEventListener("keydown",e=>{if(["INPUT","SELECT","TEXTAREA"].includes(e.target.tagName))return;if(e.code==="Space"){e.preventDefault();playing?pause():play();}if(e.code==="ArrowRight"||e.code==="ArrowLeft"){e.preventDefault();pause();cursor=e.code==="ArrowRight"?Math.min(flat.length-1,cursor+1):Math.max(0,cursor-1);highlight();const x=flat[cursor],el=x?findNoteEl(x):null;if(x&&el){auditionPractice(x.section.id,x.mi,x.ei,el);}}});
}
async function init(){
  song=await fetch(`${rootPath}/data/songs/${slug}.json`).then(r=>{if(!r.ok)throw new Error(r.status);return r.json();});
  applyAudit(song,(await loadAudit(rootPath))[slug]);
  handPlans=new Map(song.sections.map(section=>[section.id,planSection(section,song.arrangement)]));
  renderHero();renderControls(true);bind();renderAll();
}
init().catch(err=>{console.error(err);$("#status").textContent="Could not load song JSON.";});
