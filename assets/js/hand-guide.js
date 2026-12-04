// Original position cues are preserved; finger assignments are teaching suggestions, not source transcription.
export const FINGERS=["Open string","Index","Middle","Ring","Pinky"];
export const PLUCK={p:"Thumb",i:"Index",m:"Middle",a:"Ring"};
export const POSITION_KEYS=["open","low","mid","upper","high"];
export function planSection(section,arrangement){
  const out=new Map();let previousBase=null,alternate=0,lastOnset=null,offset=0;
  const fingerLimit=arrangement.pinkyRequired===true?4:3;
  section.measures.forEach((measure,mi)=>{
    measure.events.forEach((e,ei)=>{
      if(e.type!=="note")return;
      const original=arrangement.handPositions?.[e.position];
      const range=original?.frets;
      let base=null,finger=0,shift=false,adjusted=false;
      if(e.fret>0){
        const preferred=Number(range?.[0]);
        base=Number.isInteger(preferred)&&preferred>0?preferred:e.fret;
        if(e.fret<base||e.fret>=base+fingerLimit){
          base=previousBase!==null&&e.fret>=previousBase&&e.fret<previousBase+fingerLimit?previousBase:e.fret;
          adjusted=true;
        }
        finger=e.fret-base+1;
        shift=previousBase!==null&&base!==previousBase;
        previousBase=base;
      }
      const onset=offset+e.start;
      // For monophonic melody practice: alternate i/m on treble strings; thumb on bass strings.
      // Concurrent notes require an individual fingering decision, not a false automatic assignment.
      const concurrent=measure.events.some((other,j)=>j!==ei&&other.type==="note"&&Math.abs(other.start-e.start)<1e-8);
      let pluck=null;
      if(!concurrent){if(["E","A","D"].includes(e.string))pluck="p";else{pluck=alternate%2?"m":"i";alternate++;}}
      out.set(mi+":"+ei,{finger,base,shift,adjusted,pluck,position:e.position,positionLabel:original?.label||e.position,anchor:Boolean(e.anchor),onset,duration:e.duration,concurrent});
      lastOnset=onset;
    });offset+=measure.duration;
  });
  return out;
}
export function describeNote(e,g,unitsPerQuarter=1){
  const left=g.finger===0?"Open string — no fretting finger":FINGERS[g.finger]+" ("+g.finger+"), index at fret "+g.base;
  const right=g.pluck?PLUCK[g.pluck]+" ("+g.pluck+")":"Choose plucking fingers for simultaneous notes";
  return {left,right,position:g.positionLabel,shift:g.shift?"Shift index to fret "+g.base:g.adjusted?"Adjusted suggested position":"No fretting-hand shift marked",timing:(e.duration/(unitsPerQuarter||1)).toFixed(3).replace(/\.?0+$/,"")+" quarter-note units",anchor:g.anchor?"Melody anchor":"Passing / other note"};
}
