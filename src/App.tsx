import React, {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import cover from './photos/overtoom-cab.png';
import {draw,type BoardingRushScene} from './scene';
import {RouteMap} from './RouteMap';
import {StopMarkerCue} from './StopMarkerCue';
import {trackBand, firstBandHint, type BandHint} from './stopBand';
import {LinePicker} from './LinePicker';
import {stationAudio} from './stationAudio';
import {SpeedRunPicker,type PickerView} from './SpeedRunPicker';
import {guestBoardingSeconds,stationGuests,type GuestScene} from './stationGuests';
import {speedLine,speedRunPath,sprintTime} from './speedRun';
import {GVB,JAN_PIETER,GVB_YEAR_PLAN,lines,lineChoices,limitAt,nextSignal,redAt,type Line,type LineId} from './line';
import {
  LOBBY_COUNTDOWN_MS,
  LiveSpeedRunRoom,
  MIN_RACE_PLAYERS,
  OVERSHOOT_PENALTY_SECONDS,
  activeRaceRemainingMs,
  advanceRivalPosition,
  getSessionPlayerId,
  isPlayerActivelyRacing,
  loadDriverName,
  loadTramColor,
  sanitizeDriverName,
  sanitizeTramColor,
  saveDriverName,
  saveTramColor,
  type ConnectionStatus,
  type RaceStartEvent,
  type RivalRenderState,
  type RivalTrackRecord,
  type RoomPlayer,
} from './multiplayer';

const BEST_SPRINT_KEY='mind-the-gap:best-sprint';
const FIXED_SPRINT_DT=1/60;
const loadBestSprint=():number|null=>{
  try{
    const raw=window.localStorage.getItem(BEST_SPRINT_KEY);
    if(raw===null)return null;
    const parsed=Number(raw);
    return Number.isFinite(parsed)&&parsed>0?parsed:null;
  }catch{return null;}
};
const saveBestSprint=(seconds:number)=>{
  try{window.localStorage.setItem(BEST_SPRINT_KEY,String(seconds));}catch{/* Ignore storage restrictions in private mode. */}
};
const ordinal=(rank:number)=>rank===1?'1st':rank===2?'2nd':rank===3?'3rd':`${rank}th`;
const avgAccuracy=(errors?:number[])=>errors&&errors.length?errors.reduce((sum,val)=>sum+val,0)/errors.length:null;
const getJoinedSorted=(list:RoomPlayer[])=>
  list
    .filter(p=>p.activity==='joined')
    .sort((a,b)=>(a.joinedRaceAt??a.joinedAt)-(b.joinedRaceAt??b.joinedAt)||a.id.localeCompare(b.id));
const laneForParticipant=(id:string,selfId:string,participants?:string[],used?:Set<number>):number=>{
  if(id===selfId)return 0;
  const others=(participants??[]).filter(pid=>pid!==selfId);
  const idx=others.indexOf(id);
  if(idx>=0){
    const lane=Math.min(3,idx+1);
    used?.add(lane);
    return lane;
  }
  for(let lane=1;lane<=3;lane++){
    if(!used?.has(lane)){used?.add(lane);return lane;}
  }
  return 3;
};

type Phase='ready'|'drive'|'pause'|'done';
type Input='power'|'coast'|'brake';
type Rider={index:number;arrived:number;warned:number|null;braking:boolean;hit:boolean;counted:boolean;nearSpeed:number;manualBrake:boolean;poseAt:number|null};
type Row={stop:string;points:number;detail:string;boarded?:number;alighted?:number};
type Sprint={
  startedAt:number;
  finishedAt:number|null;
  missed:string|null;
  raceId?:string;
  raceEndsAt?:number;
  timedOut?:boolean;
  participants?:string[];
  penaltyUntil?:number;
  overshoots:number;
  stopErrors:number[];
};
type Taps={inTotal:number;outTotal:number;inDone:number;outDone:number;next:number;last:'in'|'out'|null;lastAt:number};
const tapPlan=(inTotal:number,outTotal:number,time:number):Taps=>({inTotal,outTotal,inDone:0,outDone:0,next:time+.35,last:null,lastAt:-1});
const pending=(a:Taps)=>a.inDone<a.inTotal||a.outDone<a.outTotal;
const make=(lineId:LineId=1)=>({lineId,sprint:null as Sprint|null,phase:'ready' as Phase, endedEarly:false, practiceFrom:null as number|null, bandHint:null as BandHint|null, s:0,v:0,t:0,index:1,doors:true,taps:tapPlan(6,0,0),onboard:0,boarded:0,alighted:0,retries:0,input:'coast' as Input,rows:[] as Row[],speedPenalty:0,redPenalty:0,bikePenalty:0,cyclistsAvoided:0,needsPowerAfterHit:false,unlimited:false,riderCursor:0,rider:null as Rider|null,doorDrama:false,holdDoorUntil:0,guestDoors:null as {stop:string;at:number}|null,coffee:0,flash:'',until:0});
type Game=ReturnType<typeof make>;
const lineFor=(g:Game)=>g.sprint?speedLine:lines[g.lineId];
const servedAndClosed=(g:Game)=>g.index-(g.doors?1:0);
const clock=(v:number)=>`${Math.floor(v/60)}:${String(Math.floor(v)%60).padStart(2,'0')}`;
const errorText=(d:number)=>`${Math.abs(d).toFixed(1)} m ${d<0?'past':'short'}`;
const stopRange=2, skipRange=12, crawlDistance=22, crawlSpeed=1.15;
const guestsAtStop=(g:Game,line:Line):GuestScene|undefined=>{
  if(g.phase!=='drive'||g.v!==0)return;
  if(g.sprint?.raceId&&g.index===1)return;
  const stop=line.stops.find(stop=>stationGuests[stop.name]&&Math.abs(stop.at-g.s)<=stopRange);
  const cameo=stop&&stationGuests[stop.name];
  if(!stop||!cameo)return;
  const elapsed=g.guestDoors?.stop===stop.name?Math.min(guestBoardingSeconds,g.t-g.guestDoors.at):-1;
  return {stop,cameo,elapsed};
};
const normalTopSpeed=12.8, powerAcceleration=1.42, brakeAcceleration=1.71, coastDeceleration=.19;
const sprintPowerAcceleration=1.85;
const powerFor=(g:Game)=>g.sprint?sprintPowerAcceleration:powerAcceleration;
const missedStopPoints=40,bikeHitPoints=60;
const riderRange=52, safeGap=7, clearTime=1.25, photoGap=15, coffeePoints=20;
const practiceStart=(line:Line,index:number)=>index>0?Math.max(line.stops[index-1].at+4,line.stops[index].at-72):0;
const wetAt=(line:Line,s:number)=>s>=line.shower[0]&&s<line.shower[1];
const wipes=['Off','Not enough','Still not enough'] as const;
type Wipe=0|1|2;
type CoachControl=Input|'doors'|'horn'|'retry';
type Cue={action:string;detail?:string;control?:CoachControl};
const guide=(action:string,detail?:string,control?:CoachControl):Cue=>({action,detail,control});
const riderView=(g:Game)=>{
  if(!g.rider)return undefined;
  const a=g.rider,{at,side,kind}=lines[g.lineId].riders[a.index];
  const rollIn=Math.max(0,Math.min(1,(g.t-a.arrived)/1.3)), entryX=side*5.9*(1-rollIn);
  const clearing=a.warned!==null, elapsed=a.warned===null?0:Math.max(0,g.t-a.warned);
  // Start the turn from the exact point the rider had reached when warned.
  const fromX=side*5.9*(1-Math.min(1,((a.warned??g.t)-a.arrived)/1.3));
  const exitSide=fromX===0?-side:side;
  const fraction=Math.min(1,elapsed/clearTime), ease=fraction*fraction*(3-2*fraction);
  const x=clearing?fromX+(exitSide*6.5-fromX)*ease:entryX;
  return {at:at+Math.max(0,elapsed-clearTime)*2.5,x,side:clearing?exitSide:-side,kind,blocking:elapsed<clearTime,clearing,posing:a.poseAt!==null,photoFlash:a.poseAt!==null&&g.t-a.poseAt<.24};
};
export function step(g:Game, dt:number) {
  // At unlocked speeds, check signals, riders and station boundaries in short slices.
  const slices=Math.max(1,Math.ceil((g.v+powerFor(g)*dt)*dt/2));
  for(let i=0;i<slices&&g.phase==='drive';i++)advance(g,dt/slices);
}
function advance(g:Game, dt:number) {
  const line=lineFor(g), stops=line.stops;
  g.t+=dt;
  if(g.sprint?.penaltyUntil&&g.t<g.sprint.penaltyUntil){g.v=0;g.input='coast';return;}
  if(g.doors){
    const a=g.taps;
    if(g.t>=a.next&&pending(a)){
      if(a.outDone<a.outTotal){a.outDone++;g.onboard--;g.alighted++;a.last='out';}
      else {a.inDone++;g.onboard++;g.boarded++;a.last='in';}
      a.lastAt=g.t;a.next=g.t+(a.outTotal>12?.19:.39);
    }
    return;
  }
  const encounter=line.riders[g.riderCursor];
  if(!g.rider&&encounter&&encounter.at-g.s<=riderRange){g.rider={index:g.riderCursor,arrived:g.t,warned:null,braking:false,hit:false,counted:false,nearSpeed:0,manualBrake:false,poseAt:null};}
  const active=g.rider;
  if(active&&active.warned!==null&&g.t-active.warned>=clearTime){
    if(!active.counted&&!active.hit&&line.riders[active.index].kind!=='photo'){
      active.counted=true;g.cyclistsAvoided++;
    }
    if(g.t-active.warned>=clearTime+2){g.rider=null;g.riderCursor++;}
  }
  const rider=riderView(g);
  const last=g.s, q=stops[g.index], distance=q?q.at-g.s:Infinity;
  const slowApproach=distance<=crawlDistance&&distance>=-stopRange&&g.v<=crawlSpeed+.01;

  const aboveNormalCap=!g.unlimited&&g.v>normalTopSpeed;
  const rate=g.input==='brake'?-brakeAcceleration:aboveNormalCap?-.65:g.input==='coast'?-coastDeceleration:g.unlimited?powerAcceleration:powerFor(g)-.061*g.v;
  const cap=g.unlimited?Infinity:aboveNormalCap?g.v:slowApproach?crawlSpeed:normalTopSpeed;
  let target=Math.max(0,Math.min(cap,g.v+rate*dt));
  if(rider?.blocking&&g.rider&&rider.kind!=='photo'){
    const a=g.rider,next=g.s+(g.v+target)*dt*.5;
    if(a.hit){g.v=0;g.input='coast';}
    else if(next>=rider.at){
      g.s=rider.at;g.v=0;g.input='coast';a.hit=true;a.warned=g.t;
      g.bikePenalty+=bikeHitPoints;g.needsPowerAfterHit=true;g.flash=`Bike hit. −${bikeHitPoints} points.`;g.until=g.t+5;
    }else{g.s=next;g.v=target;}
  }else if(rider?.blocking&&g.rider){
    const a=g.rider, gap=rider.at-g.s;
    if(rider.kind==='photo'&&gap<24){a.nearSpeed=Math.max(a.nearSpeed,g.v);if(g.input==='brake'&&g.v>.08)a.manualBrake=true;}
    const room=Math.max(0,rider.at-g.s-safeGap), stopSpeed=Math.sqrt(2*1.9*room);
    if(target>stopSpeed&&g.rider){
      g.rider.braking=true;
      target=Math.max(0,Math.min(stopSpeed,g.v-2.65*dt));
    }
    g.s=Math.min(rider.at-safeGap,g.s+(g.v+target)*dt*.5);
    g.v=g.s>=rider.at-safeGap-.04?0:target;
    if(rider.kind==='photo'&&a.warned===null&&g.v===0&&rider.at-g.s<=photoGap){
      if(a.poseAt===null){
        a.poseAt=g.t;
        if(a.manualBrake&&!a.braking&&a.nearSpeed<=3.1){g.coffee=coffeePoints;g.flash='Coffee saved! +20 points.';}
        else {g.flash='Coffee spilled. Brake earlier next time.';}
        g.until=g.t+8;
      }
      if(g.t>=a.poseAt+2.6)a.warned=g.t;
    }else if(rider.kind==='photo'&&a.poseAt!==null&&a.warned===null){a.warned=g.t;}
  }else{g.s+=(g.v+target)*dt*.5;g.v=target;}
  if(g.v>0)g.needsPowerAfterHit=false;
  if(!g.sprint&&!g.unlimited&&g.v*3.6>limitAt(line,g.s)+.65)g.speedPenalty+=dt*1.9;
  const crossing=nextSignal(line,last);
  if(crossing!==undefined&&g.s>=crossing&&redAt(g.t,crossing)) {g.redPenalty+=30;g.flash='Red signal passed. −30 points.';g.until=g.t+4;}
  if(g.sprint&&q&&g.s>q.at+stopRange){
    if(g.sprint.raceId){
      g.s=q.at;g.v=0;g.input='coast';
      g.sprint={...g.sprint,overshoots:g.sprint.overshoots+1,penaltyUntil:g.t+OVERSHOOT_PENALTY_SECONDS};
      g.flash=`Overshot ${q.name}! Serving +${OVERSHOOT_PENALTY_SECONDS} s penalty on the stop marker.`;g.until=g.t+OVERSHOOT_PENALTY_SECONDS;
      return;
    }
    g.sprint={...g.sprint,missed:q.name,finishedAt:performance.now()};g.phase='done';g.input='coast';g.v=0;return;
  }
  if(q&&g.s>q.at+skipRange){g.rows.push({stop:q.name,points:-missedStopPoints,detail:'Missed platform'});g.index++;g.retries=0;g.flash=`Missed ${q.name}. −${missedStopPoints} points.`;g.until=g.t+4;}
  if(g.index>=stops.length){g.phase='done';g.input='coast';g.v=0;}
}
// Keep the same controls, canvas, and React subtree when moving between layouts.
function CabFrame({children}:{children:(expanded:boolean,onScreen:(event:React.MouseEvent<HTMLButtonElement>)=>void)=>React.ReactNode}) {
  const [cab]=useState<HTMLDivElement|null>(()=>{if(typeof document==='undefined')return null;const node=document.createElement('div');node.className='tram-cab-mount';return node;}), [expanded,setExpanded]=useState(false);
  const inline=useRef<HTMLDivElement>(null), dialog=useRef<HTMLDialogElement>(null);
  const returnFocus=useRef<HTMLElement|null>(null), native=useRef(false);
  useEffect(()=>{if(cab){inline.current?.append(cab);return()=>cab.remove();}},[cab]);
  const restore=()=>{
    if(cab&&inline.current&&cab.parentNode!==inline.current)inline.current.append(cab);
    setExpanded(false);returnFocus.current?.focus({preventScroll:true});returnFocus.current=null;
  };
  const close=()=>{
    const target=dialog.current;
    if(document.fullscreenElement===cab&&document.exitFullscreen)void document.exitFullscreen().catch(()=>{});
    native.current=false;if(target?.open)target.close();restore();
  };
  const open=(button:HTMLElement)=>{
    const target=dialog.current;if(!cab||!target||target.open)return;
    returnFocus.current=button;
    target.append(cab);
    try{target.showModal();}catch{restore();return;}
    setExpanded(true);
    if(document.fullscreenEnabled&&cab.requestFullscreen){
      void cab.requestFullscreen().then(()=>{if(target.open)native.current=true;}).catch(()=>{});
    }
    requestAnimationFrame(()=>{if(target.open)target.querySelector<HTMLButtonElement>('.tram-screen-toggle')?.focus({preventScroll:true});});
  };
  useEffect(()=>{
    const change=()=>{if(native.current&&document.fullscreenElement!==cab)close();};
    document.addEventListener('fullscreenchange',change);
    return()=>document.removeEventListener('fullscreenchange',change);
  },[cab]);
  const content=children(expanded,e=>expanded?close():open(e.currentTarget));
  return <><div ref={inline}>{!cab?content:null}</div><dialog ref={dialog} className="tram-full" aria-label="Full-screen tram cab" onCancel={e=>{e.preventDefault();close();}} onClose={()=>{if(!dialog.current?.open&&cab?.parentNode===dialog.current)restore();}}/>{cab?createPortal(content,cab):null}</>;
}
const GAME_TITLE='AMS tram driving';
function AppGame() {
  const model=useRef<Game>(make()), scene=useRef<HTMLCanvasElement>(null), surface=useRef<HTMLElement>(null), driveButton=useRef<HTMLButtonElement>(null);
  const [state,setState]=useState({...model.current});
  const [pickerOpen,setPickerOpen]=useState(false);
  const [pickerView,setPickerView]=useState<PickerView>('speedrun');
  const pickerOpener=useRef<HTMLButtonElement|null>(null);
  const playerIdRef=useRef<string>(getSessionPlayerId());
  const [driverName,setDriverName]=useState<string>(()=>loadDriverName()||`Driver ${playerIdRef.current.slice(0,2).toUpperCase()}`);
  const driverNameRef=useRef(driverName);
  driverNameRef.current=driverName;
  const [tramColor,setTramColor]=useState<string>(()=>loadTramColor());
  const tramColorRef=useRef(tramColor);
  tramColorRef.current=tramColor;
  const [connectionStatus,setConnectionStatus]=useState<ConnectionStatus>('idle');
  const [connectionError,setConnectionError]=useState<string|null>(null);
  const [players,setPlayers]=useState<RoomPlayer[]>([]);
  const [lobbyCountdownSec,setLobbyCountdownSec]=useState(0);
  const [raceRemainingSec,setRaceRemainingSec]=useState(0);
  const [,setTelemetryVersion]=useState(0);
  const roomRef=useRef<LiveSpeedRunRoom|null>(null);
  const nameSyncTimer=useRef<number|null>(null);
  const playersRef=useRef<RoomPlayer[]>([]);
  playersRef.current=players;
  const rivalsRef=useRef<Map<string,RivalTrackRecord>>(new Map());
  const sprintAccumRef=useRef(0);
  const lobbyCountdownEndsAtRef=useRef<number|null>(null);
  const lastJoinedCountRef=useRef(0);
  const allReadySinceRef=useRef<number|null>(null);
  const raceLaunchSentRef=useRef(false);
  const activeRaceWindowRef=useRef<{raceId:string;endsAtEpochMs:number}|null>(null);

  const openSpeedRun=(event:React.MouseEvent<HTMLButtonElement>)=>{
    pickerOpener.current=event.currentTarget;
    setPickerView('speedrun');
    setPickerOpen(true);
  };
  const openMultiplayer=(event:React.MouseEvent<HTMLButtonElement>)=>{
    pickerOpener.current=event.currentTarget;
    setPickerView('multiplayer');
    setPickerOpen(true);
  };
  const bestSprint=useRef<number|null|undefined>(undefined), normalUnlimited=useRef(false);
  if(bestSprint.current===undefined)bestSprint.current=loadBestSprint();
  const resultHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(state.phase==='done')resultHeading.current?.focus({preventScroll:true});},[state.phase]);
  const [sound,setSound]=useState(true),[assist,setAssist]=useState(false),[xxl,setXXL]=useState(false),[wipe,setWipe]=useState<Wipe>(0);
  const mapOpen=useRef(false);
  const audioEnabled=useRef(true), wiper=useRef<Wipe>(0), largeCues=useRef(false);
  const audioRef=useRef<{ctx:AudioContext; motor:OscillatorNode; motor2:OscillatorNode; gain:GainNode; output:GainNode}|null>(null);
  const announcement=useRef<{version:number;playing:AudioBufferSourceNode|null;cache:Map<string,AudioBuffer>}>({version:0,playing:null,cache:new Map()});
  const [speedUnlocked,setSpeedUnlocked]=useState(false);
  const beginnerTaps=useRef<number[]>([]);
  const sync=()=>{const g=model.current;setState({...g,sprint:g.sprint?{...g.sprint}:null,rider:g.rider?{...g.rider}:null,rows:[...g.rows]});};
  const useMediaPlayback=(enabled:boolean)=>{
    // Some iOS browsers route Web Audio to the muted ringer unless playback is declared.
    const session=(navigator as Navigator & {audioSession?:{type:string}}).audioSession;
    try{if(session)session.type=enabled?'playback':'auto';}catch{/* Older browsers use their default route. */}
  };
  const activateAudio=()=>{
    if(!audioEnabled.current)return;
    if(!audioRef.current||audioRef.current.ctx.state!=='running')useMediaPlayback(true);
    if(!audioRef.current){
      try{const Context=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
        if(!Context)return;
        const ctx=new Context(),motor=ctx.createOscillator(),motor2=ctx.createOscillator(),gain=ctx.createGain(),tone=ctx.createBiquadFilter(),output=ctx.createGain();
        motor.type='triangle';motor2.type='sine';tone.type='lowpass';tone.frequency.value=210;gain.gain.value=0;
        motor.connect(tone);motor2.connect(tone);tone.connect(gain);gain.connect(output);output.connect(ctx.destination);motor.start();motor2.start();audioRef.current={ctx,motor,motor2,gain,output};
      }catch{return;}
    }
    void audioRef.current.ctx.resume().catch(()=>{});
  };
  const chime=(kind:'horn'|'remote-horn'|'bell'|'tiny-bell'|'door'|'tap-in'|'tap-out')=>{
    if(!audioEnabled.current)return;
    activateAudio();const ctx=audioRef.current?.ctx;if(!ctx)return;
    const pitches=kind==='horn'?[337,447]:kind==='remote-horn'?[365,485]:kind==='bell'?[885,1284,1750]:kind==='tiny-bell'?[1700,2180]:kind==='tap-in'?[1180]:kind==='tap-out'?[866]:[702,936];
    pitches.forEach((hz,i)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime+(kind==='bell'||kind==='horn'||kind==='remote-horn'?0:i*.14);
      osc.type=kind==='horn'||kind==='remote-horn'?'triangle':'sine';osc.frequency.value=hz;
      const peak=kind==='horn'?.053/(1+i):kind==='remote-horn'?.022/(1+i):kind==='bell'?.075/(1+i):kind==='door'?.055:.028;
      const dur=kind==='horn'?.45:kind==='remote-horn'?.34:kind==='bell'?.9:kind==='door'?.26:.13;
      gain.gain.setValueAtTime(.0002,now);gain.gain.exponentialRampToValueAtTime(peak,now+.018);gain.gain.exponentialRampToValueAtTime(.0002,now+dur);
      osc.connect(gain);gain.connect(audioRef.current!.output);osc.start(now);osc.stop(now+1);
    });
  };
  const stopAnnouncement=()=>{const a=announcement.current;a.version++;if(a.playing){a.playing.stop();a.playing=null;}};
  const announce=async (name:string)=>{
    const file=stationAudio[name];
    if(!audioEnabled.current||!file)return;
    activateAudio();const audio=audioRef.current;if(!audio)return;
    stopAnnouncement();const a=announcement.current,version=a.version;
    try{
      let clip=a.cache.get(name);
      if(!clip){
        const response=await fetch(`${import.meta.env.BASE_URL}audio/${file}`);
        if(!response.ok)return;
        clip=await audio.ctx.decodeAudioData(await response.arrayBuffer());
        a.cache.set(name,clip);
      }
      if(version!==a.version||!audioEnabled.current||audio.ctx.state==='closed')return;
      const source=audio.ctx.createBufferSource();source.buffer=clip;source.connect(audio.output);
      source.onended=()=>{if(a.playing===source)a.playing=null;source.disconnect();};
      a.playing=source;source.start(audio.ctx.currentTime+.18);
    }catch{/* The stop name stays visible on the cab display even when audio is unavailable. */}
  };
  const toggleAudio=()=>{
    const enabled=!audioEnabled.current;
    audioEnabled.current=enabled;setSound(enabled);
    if(enabled)activateAudio();else useMediaPlayback(false);
    const a=audioRef.current;if(a)a.output.gain.setTargetAtTime(enabled?1:0,a.ctx.currentTime,.015);
    if(enabled)chime('bell');else stopAnnouncement();
  };
  const publishTelemetry=(g:Game,force=false)=>{
    const sp=g.sprint, room=roomRef.current;
    if(!sp?.raceId||!room)return;
    const now=performance.now();
    const stopsLen=speedLine.stops.length;
    const servedCount=servedAndClosed(g);
    const finished=g.phase==='done'&&!g.endedEarly&&!sp.timedOut&&servedCount===stopsLen;
    const finishTime=finished&&sp.finishedAt!=null?Math.max(0,(sp.finishedAt-sp.startedAt)/1000):null;
    const elapsedSec=Math.max(0,((sp.finishedAt??now)-sp.startedAt)/1000);
    if(g.phase==='done')void room.finishRace();
    room.sendTelemetry({
      raceId:sp.raceId,
      s:g.s,
      v:g.v,
      doors:g.doors,
      braking:g.input==='brake'&&g.v>.05,
      index:g.index,
      served:servedCount,
      elapsed:elapsedSec,
      finished,
      finishTime,
      dnf:sp.timedOut?'Time up (3:00)':g.endedEarly?'Forfeited':null,
      avgError:avgAccuracy(sp.stopErrors),
      overshoots:sp.overshoots,
    },force);
  };
  const reset=(start:boolean,lineId=model.current.lineId,sprint=false)=>{
    if(start){
      pickerOpener.current=null;
      setPickerOpen(false);
      if(roomRef.current){void leaveLiveRoom(false);}
    }
    stopAnnouncement();const old=model.current;
    if(!old.sprint)normalUnlimited.current=old.unlimited;
    sprintAccumRef.current=0;
    const g=make(lineId);model.current=g;g.unlimited=!sprint&&normalUnlimited.current;
    if(start){
      if(sprint){g.sprint={startedAt:performance.now(),finishedAt:null,missed:null,overshoots:0,stopErrors:[]};g.onboard=2;g.taps=tapPlan(6,2,0);if(speedLine.stops[0].name===JAN_PIETER)g.guestDoors={stop:JAN_PIETER,at:g.t};}
      activateAudio();g.phase='drive';try{surface.current?.focus({preventScroll:true});}catch{}
    }
    sync();
  };
  const launchMultiRace=(ev:RaceStartEvent)=>{
    // Ignore duplicate race_start broadcasts if two players trigger launch simultaneously.
    if(model.current.phase==='drive'&&model.current.sprint?.raceId)return;
    stopAnnouncement();
    const old=model.current;
    if(!old.sprint)normalUnlimited.current=old.unlimited;
    sprintAccumRef.current=0;
    rivalsRef.current.clear();
    const now=performance.now();
    const g=make(1);
    g.unlimited=false;
    g.sprint={
      startedAt:now,
      finishedAt:null,
      missed:null,
      raceEndsAt:now+ev.maxDurationMs,
      raceId:ev.raceId,
      participants:ev.participants,
      overshoots:0,
      stopErrors:[],
    };
    g.onboard=2;
    g.taps=tapPlan(6,2,0);
    if(speedLine.stops[0].name===JAN_PIETER)g.guestDoors={stop:JAN_PIETER,at:0};
    g.phase='drive';
    model.current=g;
    pickerOpener.current=null;
    setPickerOpen(false);
    setTelemetryVersion(v=>v+1);
    activateAudio();
    chime('bell');
    chime('door');
    void roomRef.current?.setRacing(ev.raceId,ev.startedAtEpochMs);
    try{surface.current?.focus({preventScroll:true});}catch{}
    publishTelemetry(g,true);
    sync();
  };
  const leaveLiveRoom=async (closePicker=true)=>{
    if(nameSyncTimer.current!==null){window.clearTimeout(nameSyncTimer.current);nameSyncTimer.current=null;}
    lobbyCountdownEndsAtRef.current=null;
    allReadySinceRef.current=null;
    lastJoinedCountRef.current=0;
    raceLaunchSentRef.current=false;
    activeRaceWindowRef.current=null;
    setLobbyCountdownSec(0);
    setRaceRemainingSec(0);
    const active=roomRef.current;
    roomRef.current=null;
    if(active)await active.leave();
    rivalsRef.current.clear();
    setPlayers([]);
    setConnectionStatus('idle');
    setConnectionError(null);
    if(model.current.sprint?.raceId){reset(false);}
    if(closePicker){
      const opener=pickerOpener.current;pickerOpener.current=null;setPickerOpen(false);
      requestAnimationFrame(()=>{opener?.focus({preventScroll:true});opener?.scrollIntoView({block:'nearest',behavior:'instant'});});
    }
  };
  const joinLiveRoom=()=>{
    if(roomRef.current)return;
    const displayName=sanitizeDriverName(driverNameRef.current)||`Driver ${playerIdRef.current.slice(0,2).toUpperCase()}`;
    saveDriverName(displayName);
    setDriverName(displayName);
    setConnectionError(null);
    rivalsRef.current.clear();
    setPlayers([]);
    lobbyCountdownEndsAtRef.current=null;
    allReadySinceRef.current=null;
    lastJoinedCountRef.current=0;
    raceLaunchSentRef.current=false;
    activeRaceWindowRef.current=null;
    setLobbyCountdownSec(0);
    setRaceRemainingSec(0);
    const room=new LiveSpeedRunRoom(playerIdRef.current,displayName,{
      onStatus:(status,error)=>{
        setConnectionStatus(status);
        setConnectionError(error??null);
        if(status==='error'){
          roomRef.current=null;
          setPlayers([]);
          lobbyCountdownEndsAtRef.current=null;
          setLobbyCountdownSec(0);
        }
      },
      onPlayers:(list)=>{
        setPlayers(list);
      },
      onCountdownSync:(ev)=>{
        if(model.current.phase==='drive'&&model.current.sprint?.raceId)return;
        lobbyCountdownEndsAtRef.current=performance.now()+ev.remainingMs;
        setLobbyCountdownSec(Math.max(0,Math.ceil(ev.remainingMs/1000)));
      },
      onRaceStart:(ev)=>{
        lobbyCountdownEndsAtRef.current=null;
        allReadySinceRef.current=null;
        raceLaunchSentRef.current=false;
        setLobbyCountdownSec(0);
        activeRaceWindowRef.current={raceId:ev.raceId,endsAtEpochMs:ev.startedAtEpochMs+ev.maxDurationMs};
        setRaceRemainingSec(Math.ceil(ev.maxDurationMs/1000));
        const amJoined=roomRef.current?.currentActivity==='joined'||ev.participants.includes(playerIdRef.current);
        if(amJoined){
          launchMultiRace(ev);
        }
      },
      onTelemetry:(t)=>{
        const curRace=model.current.sprint?.raceId;
        if(!curRace||t.raceId!==curRace)return;
        const now=performance.now();
        const prev=rivalsRef.current.get(t.id);
        if(prev&&t.seq<prev.telemetry.seq)return;
        rivalsRef.current.set(t.id,{
          telemetry:t,
          receivedAt:now,
          displayS:prev?prev.displayS:t.s,
          lastStepAt:now,
        });
        if(model.current.phase==='done'||t.finished||t.dnf){
          setTelemetryVersion(v=>v+1);
        }
      },
      onHorn:(ev)=>{
        const g=model.current;
        if(g.sprint?.raceId!==ev.raceId||g.phase!=='drive')return;
        if(Math.abs(ev.s-g.s)<=130)chime('remote-horn');
      },
    },tramColorRef.current||undefined);
    roomRef.current=room;
    room.connect();
  };
  useEffect(()=>{
    if(pickerOpen&&pickerView==='multiplayer'&&!roomRef.current){
      joinLiveRoom();
    }
  },[pickerOpen,pickerView]);
  useEffect(()=>()=>{
    if(nameSyncTimer.current!==null)window.clearTimeout(nameSyncTimer.current);
    if(roomRef.current){void roomRef.current.leave(false);roomRef.current=null;}
  },[]);
  useEffect(()=>{
    const nowEpoch=Date.now();
    const anyRacing=players.some(p=>isPlayerActivelyRacing(p,nowEpoch));
    const joined=getJoinedSorted(players);
    const room=roomRef.current;

    if(!anyRacing&&activeRaceWindowRef.current){
      // Clear cached window once presence confirms all racers have returned (after brief grace).
      const windowAge=nowEpoch-(activeRaceWindowRef.current.endsAtEpochMs-3*60*1000);
      if(windowAge>3000)activeRaceWindowRef.current=null;
    }

    if(!room||anyRacing||joined.length<MIN_RACE_PLAYERS){
      lobbyCountdownEndsAtRef.current=null;
      allReadySinceRef.current=null;
      lastJoinedCountRef.current=joined.length;
      raceLaunchSentRef.current=false;
      setLobbyCountdownSec(0);
      const self=players.find(p=>p.isSelf);
      if(self?.activity==='joined'&&self.readyToStart){
        void room?.clearReadyToStart();
      }
      return;
    }

    const isLeader=joined[0].id===playerIdRef.current;
    const allReady=joined.every(p=>p.readyToStart);

    // If all joined drivers clicked Start race, start immediately even if countdown has not completed.
    if(allReady){
      if(allReadySinceRef.current===null)allReadySinceRef.current=performance.now();
      if(isLeader&&!raceLaunchSentRef.current){
        raceLaunchSentRef.current=true;
        room.startRace(joined.map(p=>p.id));
      }
      lastJoinedCountRef.current=joined.length;
      return;
    }
    allReadySinceRef.current=null;

    // 2+ players joined: start 10-second countdown (and re-sync newcomers).
    if(lobbyCountdownEndsAtRef.current===null){
      const endsAt=performance.now()+LOBBY_COUNTDOWN_MS;
      lobbyCountdownEndsAtRef.current=endsAt;
      setLobbyCountdownSec(Math.ceil(LOBBY_COUNTDOWN_MS/1000));
      if(isLeader){
        room.broadcastCountdown(LOBBY_COUNTDOWN_MS);
      }
    }else if(isLeader&&joined.length>lastJoinedCountRef.current){
      const rem=Math.max(0,lobbyCountdownEndsAtRef.current-performance.now());
      room.broadcastCountdown(rem);
    }
    lastJoinedCountRef.current=joined.length;
  },[players]);
  useEffect(()=>{
    if(connectionStatus!=='connected')return;
    const id=window.setInterval(()=>{
      const nowMs=performance.now();
      const nowEpoch=Date.now();
      const presenceRem=activeRaceRemainingMs(playersRef.current,nowEpoch);
      const windowRem=activeRaceWindowRef.current?Math.max(0,activeRaceWindowRef.current.endsAtEpochMs-nowEpoch):0;
      if(windowRem===0)activeRaceWindowRef.current=null;
      const effectiveRaceRem=presenceRem>0?presenceRem:(playersRef.current.some(p=>isPlayerActivelyRacing(p,nowEpoch))?windowRem:0);
      setRaceRemainingSec(effectiveRaceRem>0?Math.ceil(effectiveRaceRem/1000):0);

      // Update done-screen standings if a 3-minute race cutoff expires while waiting on rivals.
      if(model.current.phase==='done'&&model.current.sprint){
        setTelemetryVersion(v=>v+1);
      }

      const joined=getJoinedSorted(playersRef.current);
      const anyRacing=effectiveRaceRem>0;
      if(anyRacing||joined.length<MIN_RACE_PLAYERS){
        if(lobbyCountdownEndsAtRef.current!==null){
          lobbyCountdownEndsAtRef.current=null;
          setLobbyCountdownSec(0);
        }
        return;
      }

      const isLeader=joined[0].id===playerIdRef.current;
      const allReady=joined.every(p=>p.readyToStart);
      if(allReady&&allReadySinceRef.current!==null&&!raceLaunchSentRef.current){
        if(isLeader||nowMs-allReadySinceRef.current>=700){
          raceLaunchSentRef.current=true;
          roomRef.current?.startRace(joined.map(p=>p.id));
          return;
        }
      }

      const endsAt=lobbyCountdownEndsAtRef.current;
      if(endsAt!==null){
        const rem=endsAt-nowMs;
        setLobbyCountdownSec(Math.max(0,Math.ceil(rem/1000)));
        if(rem<=0&&!raceLaunchSentRef.current&&(isLeader||rem<=-700)){
          raceLaunchSentRef.current=true;
          roomRef.current?.startRace(joined.map(p=>p.id));
        }
      }
    },200);
    return()=>window.clearInterval(id);
  },[connectionStatus]);
  const handleDriverNameChange=(name:string)=>{
    setDriverName(name);
    const cleaned=sanitizeDriverName(name);
    if(cleaned)saveDriverName(cleaned);
    if(nameSyncTimer.current!==null)window.clearTimeout(nameSyncTimer.current);
    nameSyncTimer.current=window.setTimeout(()=>{
      nameSyncTimer.current=null;
      const latest=sanitizeDriverName(driverNameRef.current)||`Driver ${playerIdRef.current.slice(0,2).toUpperCase()}`;
      void roomRef.current?.setName(latest);
    },260);
  };
  const handleTramColorChange=(color:string)=>{
    const cleaned=sanitizeTramColor(color);
    if(!cleaned)return;
    setTramColor(cleaned);
    saveTramColor(cleaned);
    void roomRef.current?.setColor(cleaned);
  };
  const joinRace=()=>{
    activateAudio();
    void roomRef.current?.joinRace();
  };
  const leaveRace=()=>{
    void roomRef.current?.leaveRace();
  };
  const voteStartRace=()=>{
    activateAudio();
    void roomRef.current?.markReadyToStart();
  };
  const returnToLiveLobby=()=>{
    reset(false);
    void roomRef.current?.finishRace();
    setPickerView('multiplayer');
    setPickerOpen(true);
  };
  const closeSoloPicker=()=>{
    const opener=pickerOpener.current;pickerOpener.current=null;setPickerOpen(false);
    requestAnimationFrame(()=>{opener?.focus({preventScroll:true});opener?.scrollIntoView({block:'nearest',behavior:'instant'});});
  };
  const startSprint=()=>{pickerOpener.current=null;setPickerOpen(false);reset(true,model.current.lineId,true);};
  const forfeitMultiRace=()=>{
    const g=model.current;
    if(!g.sprint?.raceId||g.phase!=='drive')return;
    g.endedEarly=true;g.sprint={...g.sprint,finishedAt:performance.now()};g.phase='done';g.input='coast';g.v=0;
    stopAnnouncement();publishTelemetry(g,true);sync();
  };
  const returnToModes=()=>{reset(false);requestAnimationFrame(()=>driveButton.current?.focus({preventScroll:true}));};
  const openMap=(open:boolean)=>{mapOpen.current=open;if(open){model.current.input='coast';sync();}};
  const jumpTo=(index:number)=>{
    const lineId=model.current.lineId;
    activateAudio();
    stopAnnouncement();const line=lines[lineId],stop=line.stops[index],g=make(lineId);
    g.unlimited=model.current.unlimited;g.practiceFrom=index;g.phase='drive';
    if(index>0){
      g.index=index;g.s=practiceStart(line,index);g.t=Math.max(0,stop.due-23);
      g.doors=false;g.onboard=6;g.taps=tapPlan(0,0,g.t);
      const nextRider=line.riders.findIndex(rider=>rider.at>=g.s);
      g.riderCursor=nextRider===-1?line.riders.length:nextRider;
    }
    model.current=g;sync();surface.current?.focus({preventScroll:true});
  };
  const toggleUnlimited=()=>{const g=model.current;if(g.sprint)return;g.unlimited=!g.unlimited;if(g.phase==='drive'&&!g.rider?.hit){g.flash=g.unlimited?'Unlimited speed on. Hold Power to accelerate.':'Normal speed limit restored.';g.until=g.t+3;}sync();};
  const toggleBeginner=()=>{
    if(!model.current.sprint&&!speedUnlocked){
      const now=performance.now(), taps=beginnerTaps.current;
      if(taps.length&&now-taps[taps.length-1]>750)taps.length=0;
      while(taps.length&&now-taps[0]>2600)taps.shift();
      taps.push(now);
      if(taps.length===5){taps.length=0;setSpeedUnlocked(true);toggleUnlimited();return;}
    }
    setAssist(value=>!value);
  };
  const input=(value:Input)=>{
    const g=model.current;
    if(g.phase!=='drive')return;
    if(g.sprint?.penaltyUntil&&g.t<g.sprint.penaltyUntil){g.input='coast';return;}
    if(g.doors&&value==='power'){g.flash='Doors are open. Close them before powering up.';g.until=g.t+2.8;}
    g.input=g.doors?'coast':value;
    sync();
  };
  const pause=()=>{
    const g=model.current;
    if(g.sprint?.raceId)return; // Multiplayer races cannot be paused.
    if(g.phase==='drive'){g.phase='pause';g.input='coast';}else if(g.phase==='pause'){activateAudio();g.phase='drive';surface.current?.focus({preventScroll:true});}
    sync();
  };
  const endRun=()=>{
    const g=model.current;if(g.phase!=='pause')return;
    g.endedEarly=true;if(g.sprint)g.sprint={...g.sprint,finishedAt:performance.now()};g.phase='done';g.input='coast';g.v=0;
    stopAnnouncement();sync();
  };
  const doors=()=>{
    const g=model.current,stops=lineFor(g).stops,q=stops[g.index];if(g.phase!=='drive')return;
    if(g.sprint?.penaltyUntil&&g.t<g.sprint.penaltyUntil)return;
    if(g.doors){
      if(pending(g.taps)||g.holdDoorUntil>g.t)return;
      if(!g.sprint&&stops[g.index-1]?.name==='Leidseplein'&&!g.doorDrama){g.doorDrama=true;g.holdDoorUntil=g.t+4.4;chime('door');sync();return;}
      chime('door');g.doors=false;g.input='coast';g.until=0;
      if(g.sprint){
        if(g.index===stops.length){
          const finishedAt=g.sprint.raceEndsAt!=null?Math.min(performance.now(),g.sprint.raceEndsAt):performance.now();
          const seconds=(finishedAt-g.sprint.startedAt)/1000;
          g.sprint={...g.sprint,finishedAt};
          if(!g.sprint.raceId&&(bestSprint.current==null||seconds<bestSprint.current)){bestSprint.current=seconds;saveBestSprint(seconds);}
          g.phase='done';g.v=0;
        }
        publishTelemetry(g,true);
        sync();return;
      }
      if(g.index>=stops.length){g.phase='done';g.v=0;}sync();return;}
    if(g.v>0||!q||Math.abs(q.at-g.s)>stopRange){g.flash=g.v>0?'Come to a full stop before opening doors.':'Doors locked. Stop within 2 m of the marker.';g.until=g.t+2.8;sync();return;}
    const d=q.at-g.s, late=Math.round(g.t-q.due), punctual=Math.abs(late)<=5?'on time':`${Math.abs(late)}s ${late<0?'early':'late'}`;
    const pts=Math.max(0,100-Math.round(Math.abs(d)*17)-Math.max(0,Math.min(20,Math.abs(late)-5))-Math.min(30,g.retries*8));
    const terminal=!g.sprint&&g.index===stops.length-1;
    const alighted=terminal?g.onboard:Math.min(g.onboard,2+(g.index*3)%5);
    const boarded=terminal?0:Math.min(35-g.onboard+alighted,3+(g.index*7)%6);
    g.taps=tapPlan(boarded,alighted,g.t);
    if(g.sprint)g.sprint={...g.sprint,stopErrors:[...g.sprint.stopErrors,Math.abs(d)]};
    if(stationGuests[q.name]&&g.guestDoors?.stop!==q.name)g.guestDoors={stop:q.name,at:g.t};
    g.rows.push({stop:q.name,points:pts,detail:`${errorText(d)} · ${punctual}${g.retries?' · retry used':''}`,boarded,alighted});
    g.index++;g.retries=0;g.doors=true;g.input='coast';g.until=0;chime('door');void announce(q.name);publishTelemetry(g,true);sync();
  };
  const retry=()=>{
    const g=model.current,q=lineFor(g).stops[g.index];
    if(g.sprint||g.phase!=='drive'||g.doors||g.v>0||!q||g.s-q.at<=stopRange||g.s-q.at>skipRange)return;
    g.s=q.at-32;g.retries++;g.input='coast';g.flash='Approach reset. Hold Power to creep near the marker.';g.until=g.t+2.5;sync();
  };
  const horn=()=>{
    const g=model.current;if(g.phase!=='drive')return;
    chime('horn');
    if(g.sprint?.raceId)roomRef.current?.sendHorn(g.sprint.raceId,g.s);
    if(g.rider&&g.rider.warned===null&&lines[g.lineId].riders[g.rider.index].kind!=='photo'){g.rider.warned=g.t;g.until=0;}
    else if(!g.rider){g.flash=audioEnabled.current?'Horn sounded.':'Horn pressed. Sound is off.';g.until=g.t+1.6;}
    sync();
  };
  // A second touch normally does not produce a click while Brake is held.
  const hornTouch=useRef<{id:number;at:number}|null>(null);
  const touchHorn=(e:React.PointerEvent<HTMLButtonElement>)=>{
    if(e.pointerType!=='touch'||e.isPrimary||e.button!==0)return;
    const bounds=e.currentTarget.getBoundingClientRect();
    if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)return;
    hornTouch.current={id:e.pointerId,at:e.timeStamp};
    horn();
  };
  const events=useRef({input,pause,doors,horn,chime,publishTelemetry});events.current={input,pause,doors,horn,chime,publishTelemetry};
  useEffect(()=>{
    let rid=0,prev=0,paintTime=-Infinity,uiTime=0,w=0,h=0,dpr=1,pitch=0;
    let lastLine:Line|undefined,lastS=-1,lastPitch=0,lastRain=false,lastReduced=false,lastRainTime=-1,lastWiper:Wipe=0,lastSignal=false,lastRiderKey='',lastDoorScene='',lastLarge=false,lastBandKey='',lastGuests='',lastRivalsKey='',lastRushKey='',lastTrackCount=2;
    const el=scene.current!,g=el.getContext('2d',{alpha:false})!;
    const motionSetting=window.matchMedia('(prefers-reduced-motion: reduce)');
    const buildRivals=(now:number,raceId?:string,participants?:string[]):RivalRenderState[]=>{
      if(!raceId||rivalsRef.current.size===0)return [];
      const playerMap=new Map(playersRef.current.map(p=>[p.id,p]));
      const usedLanes=new Set<number>();
      const out:RivalRenderState[]=[];
      for(const [id,rec] of rivalsRef.current.entries()){
        if(rec.telemetry.raceId!==raceId)continue;
        const p=playerMap.get(id);
        const displayS=advanceRivalPosition(rec,now);
        const lane=laneForParticipant(id,playerIdRef.current,participants,usedLanes);
        out.push({
          id,
          name:p?.name??'Rival',
          color:p?.color??'#f0b971',
          lane,
          s:displayS,
          v:rec.telemetry.v,
          doors:rec.telemetry.doors,
          braking:rec.telemetry.braking,
          finished:rec.telemetry.finished,
          dnf:Boolean(rec.telemetry.dnf),
        });
      }
      return out;
    };
    const paint=(n:number,force=false)=>{
      if(!w||!h||(!force&&n-paintTime<15))return;
      const m=model.current,line=lineFor(m),r=wetAt(line,m.s),reduced=motionSetting.matches,mode=wiper.current;
      const large=largeCues.current, guests=guestsAtStop(m,line);
      if(reduced&&guests&&guests.elapsed>=0&&guests.elapsed<guestBoardingSeconds)guests.elapsed=.64;
      const guestKey=guests?`${guests.stop.name}/${guests.elapsed}`:'';
      const time=m.phase==='ready'?n/1600:m.t,rainTime=r&&!reduced?time:0;
      const band=trackBand(m,line.stops[m.index]?.at,stopRange), bandKey=band?`${band.center}/${band.aligned}`:'';
      const z=nextSignal(line,m.s);
      const rider=riderView(m), riderKey=rider?`${rider.at}/${rider.x}/${rider.blocking}/${rider.posing}/${rider.photoFlash}`:'';
      const doorScene=m.holdDoorUntil>m.t?Math.max(0,Math.min(1,1-(m.holdDoorUntil-m.t)/4.4)):undefined;
      const doorKey=doorScene===undefined?'':reduced?'static':String(doorScene);
      const cameraPitch=reduced?0:pitch, signal=z!==undefined&&redAt(m.t,z);
      const rivals=buildRivals(n,m.sprint?.raceId,m.sprint?.participants);
      const trackCount=m.sprint?.raceId?Math.max(2,Math.min(4,Math.max(m.sprint.participants?.length??2,1+rivals.length))):2;
      const rivalsKey=rivals.length?rivals.map(rv=>`${rv.id}:${rv.lane}:${rv.color}:${rv.s.toFixed(2)}:${rv.doors?1:0}:${rv.braking?1:0}:${rv.finished?1:0}:${rv.dnf?1:0}`).join('|'):'';
      const rush:BoardingRushScene|undefined=m.sprint?.raceId&&m.phase==='drive'&&m.index===1&&m.doors?{
        stopAt:line.stops[0].at,
        elapsed:m.t,
        inDone:m.taps.inDone,
        inTotal:m.taps.inTotal,
      }:undefined;
      const rushKey=rush?`${rush.elapsed.toFixed(2)}:${rush.inDone}`:'';
      if(!force&&line===lastLine&&m.s===lastS&&cameraPitch===lastPitch&&r===lastRain&&reduced===lastReduced&&rainTime===lastRainTime&&mode===lastWiper&&signal===lastSignal&&riderKey===lastRiderKey&&doorKey===lastDoorScene&&large===lastLarge&&bandKey===lastBandKey&&guestKey===lastGuests&&rivalsKey===lastRivalsKey&&rushKey===lastRushKey&&trackCount===lastTrackCount)return;
      paintTime=n;lastLine=line;lastS=m.s;lastPitch=cameraPitch;lastRain=r;lastReduced=reduced;lastRainTime=rainTime;lastWiper=mode;lastSignal=signal;lastRiderKey=riderKey;lastDoorScene=doorKey;lastLarge=large;lastBandKey=bandKey;lastGuests=guestKey;lastRivalsKey=rivalsKey;lastRushKey=rushKey;lastTrackCount=trackCount;
      draw(g,w,h,m.s,time,r,line,{speed:m.v,pitch:cameraPitch,reduced},rider,mode,doorScene,large,guests,band,rivals,rush,trackCount);
    };
    const size=()=>{const r=el.getBoundingClientRect();w=r.width;h=r.height;dpr=Math.min(2,devicePixelRatio||1);if(w>0&&h>0){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);g.setTransform(el.width/w,0,0,el.height/h,0,0);paint(performance.now(),true);}};
    const ro=new ResizeObserver(size);ro.observe(el);size();
    const tick=(n:number)=>{
      const m=model.current;const dt=prev?Math.min(.05,(n-prev)/1000):0;prev=n;
      if(m.phase==='drive'&&m.sprint?.raceEndsAt!=null&&n>=m.sprint.raceEndsAt){
        m.sprint={...m.sprint,finishedAt:m.sprint.raceEndsAt,timedOut:true};
        m.phase='done';
        m.input='coast';
        m.v=0;
        stopAnnouncement();
        events.current.publishTelemetry(m,true);
        sync();
      }
      if(!mapOpen.current&&m.phase==='drive'&&dt>0){
        const before=m.v,lastTap=m.taps.lastAt, priorWarning=m.rider?.warned, prevOvershoots=m.sprint?.overshoots??0, prevPhase=m.phase;
        if(m.sprint){
          // Fixed 60 Hz timestep for fair, deterministic speed runs across display refresh rates.
          sprintAccumRef.current=Math.min(.15,sprintAccumRef.current+dt);
          while(sprintAccumRef.current>=FIXED_SPRINT_DT&&m.phase==='drive'){
            step(m,FIXED_SPRINT_DT);
            sprintAccumRef.current-=FIXED_SPRINT_DT;
          }
        }else{
          step(m,dt);
        }
        if(!m.bandHint){const target=trackBand(m,lineFor(m).stops[m.index]?.at,stopRange);
          m.bandHint=firstBandHint(m,target);}
        const a=m.rider;
        if(a&&!a.hit&&a.warned!==null&&lines[m.lineId].riders[a.index].kind==='bakfiets'&&m.t-a.warned>=.31&&m.t-dt-(priorWarning??a.warned)<.31){events.current.chime('tiny-bell');}
        if(m.taps.lastAt!==lastTap&&m.taps.last)events.current.chime(m.taps.last==='in'?'tap-in':'tap-out');
        const target=m.v>0?Math.max(-1,Math.min(1,(m.v-before)/(dt*1.71)))*Math.min(1,Math.max(m.v,before)/.65):0;
        pitch+=(target-pitch)*(-Math.expm1(-dt*7.5));
        if(target===0&&Math.abs(pitch)<.001)pitch=0;
        if(m.sprint?.raceId){
          const urgent=m.sprint.overshoots!==prevOvershoots||m.phase!==prevPhase;
          events.current.publishTelemetry(m,urgent);
        }
      }else if(m.phase==='ready'||m.phase==='done'){pitch=0;}
      paint(n);
      if(n-uiTime>92){uiTime=n;if(m.phase==='drive'||(m.phase==='pause'&&m.sprint))sync();else if(m.phase==='done')setState(previous=>previous.phase==='done'?previous:{...m,sprint:m.sprint?{...m.sprint}:null,rider:m.rider?{...m.rider}:null,rows:[...m.rows]});const a=audioRef.current;
        if(a){const time=a.ctx.currentTime;const roll=audioEnabled.current&&!mapOpen.current&&m.phase==='drive'?m.v:0;a.motor.frequency.setTargetAtTime(34+roll*10.2,time,.08);a.motor2.frequency.setTargetAtTime(51+roll*15.2,time,.08);a.gain.gain.setTargetAtTime(Math.min(.044,roll*.0045),time,.09);}}
      rid=requestAnimationFrame(tick);
    };rid=requestAnimationFrame(tick);
    const keys=(e:KeyboardEvent)=>{
      if(mapOpen.current||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLAnchorElement||e.target instanceof HTMLInputElement)return;
      const key=e.key.toLowerCase();
      if(model.current.phase!=='drive'&&model.current.phase!=='pause')return;
      if(key===' '&&e.target instanceof HTMLButtonElement)return;
      if(!['arrowup','arrowdown','w','s','n',' ','p','b','h','escape'].includes(key))return;
      if(key==='escape'&&document.querySelector('.tram-full:modal'))return;
      e.preventDefault();if(e.repeat)return;
      if(key==='p'||key==='escape'){events.current.pause();return;}
      if(key===' '){events.current.doors();return;}
      if(key==='h'||key==='b'){events.current.horn();return;}
      events.current.input(key==='arrowup'||key==='w'?'power':key==='arrowdown'||key==='s'?'brake':'coast');
    };
    const up=(e:KeyboardEvent)=>{const cur=model.current.input,key=e.key.toLowerCase();if((cur==='power'&&['arrowup','w'].includes(key))||(cur==='brake'&&['arrowdown','s'].includes(key)))events.current.input('coast');};
    const lost=()=>{model.current.input='coast';if(model.current.phase==='drive'&&!model.current.sprint?.raceId){model.current.phase='pause';sync();}};
    const visibility=()=>{if(document.hidden)lost();};
    window.addEventListener('keydown',keys);window.addEventListener('keyup',up);document.addEventListener('visibilitychange',visibility);
    return()=>{cancelAnimationFrame(rid);ro.disconnect();window.removeEventListener('keydown',keys);window.removeEventListener('keyup',up);document.removeEventListener('visibilitychange',visibility);if(audioRef.current)void audioRef.current.ctx.close();};
  },[]);
  const line=lineFor(state), stops=line.stops, total=stops.length-1;
  const sprint=state.sprint, activeLine=sprint?1:state.lineId, sprintServed=sprint?servedAndClosed(state):0;
  const isMultiRace=Boolean(sprint?.raceId);
  const nowMs=performance.now();
  const penaltyRemaining=sprint?.penaltyUntil&&state.t<sprint.penaltyUntil?Math.max(0,sprint.penaltyUntil-state.t):0;
  const raceClosedByClock=Boolean(sprint?.raceEndsAt!=null&&nowMs>=sprint.raceEndsAt);
  const raceLeftSec=sprint?.raceEndsAt!=null?Math.max(0,Math.ceil((sprint.raceEndsAt-nowMs)/1000)):0;
  const sprintComplete=!!sprint&&state.phase==='done'&&!state.endedEarly&&!sprint.missed&&!sprint.timedOut&&sprintServed===stops.length;
  const sprintEndNow=sprint?.raceEndsAt!=null?Math.min(nowMs,sprint.raceEndsAt):nowMs;
  const elapsed=sprint?sprintTime(Math.max(0,((sprint.finishedAt??sprintEndNow)-sprint.startedAt)/1000)):null;
  const practice=state.practiceFrom!==null, firstScored=Math.max(1,state.practiceFrom??1);
  const available=stops.length-firstScored, maxScore=available*100;
  const maxCoffee=line.riders.some(rider=>rider.kind==='photo'&&rider.at>=practiceStart(line,state.practiceFrom??0))?coffeePoints:0;
  const rainy=wetAt(line,state.s), doorHeld=state.holdDoorUntil>state.t, lastDoorHold=state.holdDoorUntil>0&&state.t<state.holdDoorUntil+5&&state.doors;
  const q=stops[state.index], d=q?q.at-state.s:0, speed=state.v*3.6, limit=limitAt(line,state.s), braking=state.v*state.v/(2*brakeAcceleration), overLimit=!sprint&&!state.unlimited&&speed>limit+.65;
  const served=state.rows.filter(row=>row.boarded!==undefined).length, boarding=state.doors&&(!!sprint||state.index>1);
  const terminalServed=state.rows.some(row=>row.stop===line.terminal&&row.boarded!==undefined);
  const speedFine=Math.min(50,Math.floor(state.speedPenalty)), score=state.rows.reduce((s,r)=>s+r.points,0)-speedFine-state.redPenalty-state.bikePenalty;
  const crossing=nextSignal(line,state.s), sigDist=(crossing??Infinity)-state.s;
  const guests=guestsAtStop(state,line);
  const guestCaption=!guests?'':guests.elapsed<0?`${guests.cameo.names} wait by the ${guests.stop.name} sign.`:guests.elapsed<guestBoardingSeconds?`${guests.cameo.names} are running to board the tram.`:`${guests.cameo.names} are aboard.`;
  const showSignal=sigDist<105, isRed=crossing!==undefined&&redAt(state.t,crossing);
  const ableOpen=penaltyRemaining===0&&!!q&&!state.doors&&state.v===0&&Math.abs(d)<=stopRange;
  const canRetry=!sprint&&!!q&&!state.doors&&state.v===0&&d<-stopRange&&d>=-skipRange;
  const tapping=pending(state.taps), lastTap=state.t-state.taps.lastAt<.27?state.taps.last:null;
  const multiStartRush=isMultiRace&&state.phase==='drive'&&state.index===1&&state.doors;
  const multiStartReadyToClose=multiStartRush&&!tapping;
  const multiStartReadyToDrive=isMultiRace&&state.phase==='drive'&&state.index===1&&!state.doors&&state.s<2&&state.v<.3;
  const rushTotal=state.taps.inTotal+state.taps.outTotal;
  const rushDone=state.taps.inDone+state.taps.outDone;
  const rushPct=rushTotal?Math.round((rushDone/rushTotal)*100):100;
  const showMarker=state.phase==='drive'&&!state.doors&&!!q;
  const stopBand=trackBand(state,q?.at,stopRange), bandHint=state.bandHint;
  const showBandHint=!!stopBand&&!stopBand.aligned&&!!bandHint&&bandHint.index===state.index&&state.t-bandHint.at<5;
  // Below this distance the windshield clips the road; the same window continues on a small cab gauge.
  const showBandGauge=!!stopBand&&d<=7;
  const bandPointer=showBandGauge?50-Math.max(-1,Math.min(1,d/(2*stopRange)))*50:0;

  const missed=state.rows.filter(row=>row.points===-missedStopPoints).length;
  const rider=riderView(state), riderDistance=rider?Math.max(0,Math.ceil(rider.at-state.s)):0;
  const pipMoment=state.phase==='drive'&&rider?.kind==='photo'&&rider.posing?<>
    <small>PIP · POSTCARD PHOTOGRAPHER</small><p>{rider.clearing?(rider.blocking?'"Got it! I’m stepping off."':'"Thanks! That’s the postcard."'):'"Hold it there! The tram makes the postcard."'}</p><strong>{state.coffee?'Coffee saved! +20 points':'Coffee spilled.'}</strong>
  </>:null;
  const hit=!!rider&&!!state.rider?.hit;
  const obstacle=rider?.kind==='bakfiets'?'Bakfiets':rider?.kind==='photo'?'Pip, photographer':'Cyclist';
  const bell=rider?.kind==='bakfiets'&&rider.clearing&&!hit;
  const riderNotice=rider?(rider.kind==='photo'?(rider.clearing?(rider.blocking?'Wait for Pip to step clear.':'Pip is clear. Check the track and continue.'):rider.posing?'Pip is lining up a postcard shot. Stay stopped.':'Pip is on the tracks. Brake gently and stop for the coffee bonus.'):
    rider.clearing?(bell?'Ding ding! The kid rang back. '+(rider.blocking?'Wait for the bakfiets.':'Track clear.'):(rider.blocking?'Cyclist is moving off. Wait for the tracks to clear.':'Cyclist clear. Check the track and continue.')):
    `${obstacle} on the tracks. Brake, then sound the Horn.`):'';
  const penaltyNotice=state.until>state.t&&(state.flash.startsWith('Bike hit.')||state.flash.startsWith('Missed ')||state.flash.startsWith('Overshot '));
  const hitRecovery=state.needsPowerAfterHit?(rider?.blocking?`Bike hit. −${bikeHitPoints} points. Wait for clear track.`:'Track clear. Hold Power again.'):null;
  const notice=penaltyRemaining>0?`Overshoot penalty (+${OVERSHOOT_PENALTY_SECONDS} s) at ${q?.name??'the stop'} — held on the marker (${penaltyRemaining.toFixed(1)} s) before doors unlock.`:multiStartRush?(tapping?`Passengers rushing aboard (${state.taps.inDone}/${state.taps.inTotal}). Get ready to close the doors!`:`All aboard! Close the doors (Space) and launch toward ${q?.name??'the next stop'}.`):multiStartReadyToDrive?`Doors closed! Hold Power (↑ / W) to accelerate to ${q?.name??'the next stop'}.`:hitRecovery??(penaltyNotice?state.flash:doorHeld?'A tourist is holding the doors for their friend.':lastDoorHold?'Their friend finally made it. Close the doors.':riderNotice|| (state.until>state.t?state.flash:state.doors?(tapping?'Doors open. Wait for the passenger taps.':q?'All taps complete. Close the doors.':sprint?'All taps complete. Close the doors to finish.':'All passengers off. Close the doors to finish.'):
    ableOpen?'At the marker. Open the doors.': showSignal&&isRed&&sigDist<braking+24?'Red signal. Brake before the crossing.':overLimit?'Over the limit. Ease off or brake.':d<-stopRange?'Past the marker. Stop to retry the approach.': d<=crawlDistance&&state.v<=crawlSpeed+.01?'Creep forward. Brake within 2 m of the marker.':d<braking+13&&state.v>1?'Brake for the platform.': !state.unlimited&&limit===35&&sigDist>=59&&sigDist<101?'25 km/h limit ahead.':'Watch your speed and line up at the stop.'));
  const cue=(():Cue=>{
    const v=state.v, buffer=.6+v*.38;
    if(penaltyRemaining>0)return guide('Wait',`Penalty ${penaltyRemaining.toFixed(1)}s · Open doors next`);
    if(state.doors)return doorHeld||tapping?guide('Wait','Passengers boarding'):guide('Close the doors',undefined,'doors');
    if(isRed&&sigDist<Math.max(16,braking+6+buffer)){
      if(v>.05&&sigDist<Math.max(7,braking+3+buffer))return guide('Brake now','Red signal','brake');
      if(v<=.05&&sigDist<=6)return guide('Wait','Red signal');
      return v<.85?guide('Hold Power','Approach slowly','power'):guide('Coast','Red signal ahead','coast');
    }
    if(rider?.blocking){
      if(rider.kind==='photo'){
        if(rider.posing)return guide('Wait','Pip is taking a photo');
        const target=riderDistance-11;
        if(v>.06&&(target<=braking+buffer||(riderDistance<32&&v>2.6)))return guide('Brake now','Save your coffee','brake');
        return v<.9&&target>1?guide('Hold Power','Approach slowly','power'):guide('Coast','Approach gently','coast');
      }
      if(rider.clearing)return v>.05?guide('Brake','Wait for clear track','brake'):guide('Wait','Track not clear');
      return v>.05?guide('Brake','Then sound the Horn','brake'):guide('Sound the Horn',undefined,'horn');
    }
    if(ableOpen)return guide('Open the doors',undefined,'doors');
    if(d < -stopRange)return v>0?guide('Brake to a stop',undefined,'brake'):guide('Retry approach',undefined,'retry');
    if(v>0&&(d<=braking+buffer||(!sprint&&!state.unlimited&&speed>limit+1)))return d<=braking+buffer?guide('Brake now','Stop marker','brake'):guide('Brake','Speed limit','brake');
    if(d<=crawlDistance&&v>crawlSpeed+.05)return guide('Brake','Slow to a crawl','brake');
    if(d<=crawlDistance)return v<crawlSpeed*.82?guide('Hold Power','Creep to marker','power'):guide('Coast','Watch the marker','coast');
    return !sprint&&!state.unlimited&&speed>=limit-2?guide('Coast','Near speed limit','coast'):guide('Hold Power','Accelerate','power');
  })();
  const coaching=assist&&state.phase==='drive';
  const routineNotice=coaching&&(!rider&&((state.doors&&!doorHeld&&!lastDoorHold)||ableOpen||notice==='Watch your speed and line up at the stop.'||notice==='Brake for the platform.')); 
  const coached=(control:CoachControl)=>xxl&&coaching&&cue.control===control?' tram-coached':'';
  const cueSymbol=cue.control==='brake'?'▼':cue.control==='power'?'▲':cue.control==='coast'?'●':cue.control==='doors'?'‹›':cue.control==='retry'?'↻':cue.control==='horn'?'!':'Ⅱ';
  const controlsLocked=state.phase!=='drive'||penaltyRemaining>0;
  const holdButton=(value:'power'|'brake',icon:string,title:string,key:string)=><button type="button" className={`tram-pedal tram-${value}${value==='power'&&multiStartReadyToDrive?' tram-aligned tram-launch-cue':''}${coached(value)}`} aria-label={`${title} (hold)`} aria-pressed={state.input===value} disabled={controlsLocked}
      onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);input(value);}} onPointerUp={()=>input('coast')} onPointerCancel={()=>input('coast')} onLostPointerCapture={()=>{if(model.current.input===value)input('coast');}}
      onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();input(value);}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();input('coast');}}} onBlur={()=>{if(model.current.input===value)input('coast');}}
    ><span aria-hidden="true">{icon}</span><strong>{title}</strong><small>{key}</small></button>;
  const speedContents=<><span className="tram-speed-readout"><strong>{Math.round(speed).toString().padStart(2,'0')}</strong><span>km/h</span></span><small>{isMultiRace?`CLOSES ${clock(raceLeftSec)}`:sprint?'UNRANKED RUN':state.unlimited?'NO LIMIT':<><i>{limit}</i> LIMIT</>}</small></>;
  const speedClass='tram-speed'+(overLimit?' tram-over':'')+(state.unlimited?' tram-no-limit':'');

  type StandingEntry={id:string;name:string;color:string;lane:number;isSelf:boolean;s:number;served:number;doors:boolean;finished:boolean;finishTime:number|null;dnf:string|null;avgError:number|null;overshoots:number};
  const sprintLength=speedLine.stops[speedLine.stops.length-1].at||1;
  const selfPlayer=players.find(p=>p.isSelf);
  const standings:StandingEntry[]=isMultiRace&&sprint?.raceId?(()=>{
    const participantSet=new Set(sprint.participants??[]);
    const usedLanes=new Set<number>();
    const selfFinish=sprintComplete&&sprint.finishedAt!=null?Math.max(0,(sprint.finishedAt-sprint.startedAt)/1000):null;
    const selfEntry:StandingEntry={
      id:playerIdRef.current,
      name:selfPlayer?.name||sanitizeDriverName(driverName)||'You',
      color:selfPlayer?.color||tramColor||'#9bdfcb',
      lane:0,
      isSelf:true,
      s:state.s,
      served:sprintServed,
      doors:state.doors,
      finished:sprintComplete,
      finishTime:selfFinish,
      dnf:sprint.timedOut?'Time up (3:00)':state.endedEarly?'Forfeited':null,
      avgError:avgAccuracy(sprint.stopErrors),
      overshoots:sprint.overshoots,
    };
    const seen=new Set<string>([selfEntry.id]);
    const list:StandingEntry[]=[selfEntry];
    for(const p of players){
      if(seen.has(p.id))continue;
      const rec=rivalsRef.current.get(p.id);
      const t=rec&&rec.telemetry.raceId===sprint.raceId?rec.telemetry:null;
      if(!t&&p.raceId!==sprint.raceId&&!participantSet.has(p.id))continue;
      seen.add(p.id);
      const finished=t?.finished??false;
      const dnf=t?.dnf??(!finished&&raceClosedByClock?'Time up (3:00)':null);
      list.push({
        id:p.id,
        name:p.name,
        color:p.color,
        lane:laneForParticipant(p.id,playerIdRef.current,sprint.participants,usedLanes),
        isSelf:false,
        s:rec&&t?rec.displayS:0,
        served:t?.served??0,
        doors:t?.doors??true,
        finished,
        finishTime:t?.finishTime??null,
        dnf,
        avgError:t?.avgError??null,
        overshoots:t?.overshoots??0,
      });
    }
    for(const [id,rec] of rivalsRef.current.entries()){
      if(seen.has(id)||rec.telemetry.raceId!==sprint.raceId)continue;
      const t=rec.telemetry;
      list.push({
        id,
        name:'Rival',
        color:'#f0b971',
        lane:laneForParticipant(id,playerIdRef.current,sprint.participants,usedLanes),
        isSelf:false,
        s:rec.displayS,
        served:t.served,
        doors:t.doors,
        finished:t.finished,
        finishTime:t.finishTime,
        dnf:t.dnf??(!t.finished&&raceClosedByClock?'Time up (3:00)':null),
        avgError:t.avgError,
        overshoots:t.overshoots,
      });
    }
    list.sort((a,b)=>{
      if(a.finished&&b.finished)return (a.finishTime??Infinity)-(b.finishTime??Infinity);
      if(a.finished!==b.finished)return a.finished?-1:1;
      const aDnf=Boolean(a.dnf), bDnf=Boolean(b.dnf);
      if(aDnf!==bDnf)return aDnf?1:-1;
      if(b.served!==a.served)return b.served-a.served;
      if(Math.abs(b.s-a.s)>.2)return b.s-a.s;
      return a.name.localeCompare(b.name);
    });
    return list;
  })():[];
  const trackRows=[...standings].sort((a,b)=>b.lane-a.lane);
  const myRankIndex=standings.findIndex(e=>e.isSelf);
  const myRank=myRankIndex>=0?myRankIndex+1:1;
  const winnerTime=standings.find(e=>e.finished&&e.finishTime!=null)?.finishTime??null;
  const activeRivals=standings.filter(e=>!e.isSelf&&!e.dnf);
  const nearestAhead=activeRivals.filter(e=>e.s>state.s+.5).sort((a,b)=>a.s-b.s)[0];
  const nearestBehind=activeRivals.filter(e=>e.s<=state.s+.5).sort((a,b)=>b.s-a.s)[0];
  const gapBadge=activeRivals.length===0?'Only active':nearestAhead?`Ahead: ${nearestAhead.name} +${Math.round(nearestAhead.s-state.s)}m`:nearestBehind?`Lead: +${Math.max(0,Math.round(state.s-nearestBehind.s))}m`:'Neck & neck';
  const raceStillActive=!raceClosedByClock&&standings.some(e=>!e.finished&&!e.dnf);

  return <>
    <CabFrame>{(expanded,onScreen)=><section className={xxl?'tram-game tram-xxl':'tram-game'} data-phase={state.phase} data-picker-open={pickerOpen||undefined} ref={surface} tabIndex={-1} aria-label={GAME_TITLE}>
      <div className="tram-head"><div className="tram-sign"><span>{activeLine}</span><strong>{line.terminal.toUpperCase()}</strong></div><div className="tram-head-tools"><button type="button" className="tram-sound-toggle" onClick={toggleAudio} aria-pressed={sound} aria-label={sound?'Sound on, mute sound':'Sound off, enable sound'}><span aria-hidden="true">♪</span><span className="tram-sound-text">{sound?'On':'Off'}</span></button>{!sprint&&<RouteMap lineId={activeLine} current={state.phase==='ready'?stops[0].name:state.phase==='done'?undefined:boarding?stops[state.index-1].name:q?.name} onOpenChange={openMap} onJump={jumpTo}/>}{(state.phase==='drive'||state.phase==='pause')&&(isMultiRace?<button type="button" onClick={forfeitMultiRace}>Forfeit</button>:<button type="button" onClick={pause}>{state.phase==='pause'?'Resume':'Pause'}</button>)}<button type="button" className="tram-screen-toggle" aria-label={expanded?'Exit full screen':'Full screen'} title={expanded?'Exit full screen':'Full screen'} onClick={onScreen}><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={expanded?'M2 7h5V2m11 5h-5V2M2 13h5v5m11-5h-5v5':'M8 3H3v5m9-5h5v5M3 12v5h5m9-5v5h-5'}/></svg><span>{expanded?'Exit':'Full screen'}</span></button></div></div>
      <div className="tram-window" style={{backgroundImage:`url(${cover})`}}>
        <canvas ref={scene} aria-label={guestCaption?`First-person view from the cab. ${guestCaption}`:doorHeld?'First-person view from the cab. A tourist asks: Can I pay cash?':'First-person view from the cab'} />
        {isMultiRace&&state.phase==='drive'&&standings.length>0&&<div className="tram-race-strip" aria-label="Live race standings">
          <span className="tram-race-pos">{ordinal(myRank)}/{standings.length}</span>
          <div className="tram-race-track" aria-hidden="true">
            {speedLine.stops.map(st=><i key={st.name} className="tram-race-stop" style={{left:`${(st.at/sprintLength)*100}%`}}/>)}
            {trackRows.map(r=><div key={r.id} className={'tram-race-lane'+(r.isSelf?' tram-race-lane-self':'')}><b className={'tram-race-dot'+(r.isSelf?' tram-race-self':'')+(r.dnf?' tram-race-dnf':'')} style={{left:`${Math.max(0,Math.min(100,(r.s/sprintLength)*100))}%`,backgroundColor:r.color}} title={`${r.name} · Track ${r.lane+1}`}/></div>)}
          </div>
          <span className="tram-race-gap">{gapBadge}</span>
        </div>}
        {multiStartRush&&<div className={'tram-rush-card'+(multiStartReadyToClose?' tram-rush-ready':'')} role="status" aria-live="polite">
          <div className="tram-rush-head">
            <small>{multiStartReadyToClose?'ALL ABOARD · YOUR MOVE':'DOORS OPEN · RUSH BOARDING'}</small>
            <span className="tram-rush-count">{state.taps.inDone} / {state.taps.inTotal} aboard</span>
          </div>
          <strong>{multiStartReadyToClose?'Close the doors & drive!':'Passengers rushing into the tram!'}</strong>
          <div className="tram-rush-lane" aria-hidden="true">
            <div className="tram-rush-runners">
              {Array.from({length:state.taps.inTotal},(_,idx)=>{
                const boarded=idx<state.taps.inDone;
                const active=!multiStartReadyToClose&&idx===state.taps.inDone;
                return <span key={idx} className={'tram-rush-runner'+(boarded?' tram-rush-in':active?' tram-rush-active':'')}>
                  <svg viewBox="0 0 18 22" width="16" height="20" fill="currentColor" aria-hidden="true">
                    <circle cx="11.5" cy="3.4" r="2.2"/>
                    <path d="M9.6 6.4 6.6 10.6l2.4 2.1-2.8 6.4 2.1.9 3.1-5.9 1.6 1.5.5 4.4 2.2-.2-.6-5.5-2.6-2.5 1.3-2.5 2.4 1.6 1.2-1.8-3.8-2.6a1.9 1.9 0 0 0-2.6.5L7.4 8.3 4.3 7.6 3.8 9.6l4.1.9z"/>
                  </svg>
                </span>;
              })}
            </div>
            <span className={'tram-rush-door-gate'+(multiStartReadyToClose?' tram-rush-gate-ready':'')}>
              {multiStartReadyToClose?'›‹':'‹›'}
            </span>
          </div>
          <div className="tram-rush-bar" aria-hidden="true"><i style={{width:`${rushPct}%`}}/></div>
          <p className="tram-rush-sub">{multiStartReadyToClose?`Press Space or tap Close Doors, then hold Power to ${q?.name??'the next stop'}.`:'Wait for the crowd to tap in — then close your doors to launch!'}</p>
        </div>}
        {showBandHint&&<div className="tram-band-hint" role="status">Stop inside the band to open doors.</div>}
        {showBandGauge&&<div className="tram-band-gauge" data-aligned={ableOpen} data-penalty={penaltyRemaining>0||undefined}>
          {penaltyRemaining>0?<strong role="status">Penalty · {penaltyRemaining.toFixed(1)} s</strong>:ableOpen?<strong role="status">Open doors</strong>:<span>{stopRange} m stop window</span>}
          <div className="tram-band-scale" aria-hidden="true"><i/><b style={{left:`${bandPointer}%`}}/></div>
        </div>}
        <span className="tram-camera">{isMultiRace?<>MULTIPLAYER <i/> {standings.length} DRIVERS</>:<>CAB 01 <i/> {rainy?'SIDEWAYS RAIN':'DUSK'}</>}</span>
        {showSignal&&state.phase==='drive'&&<div className={'tram-signal '+(isRed?'tram-red':'')}><i/>{isRed?'Red signal':'Signal clear'} · {Math.ceil(sigDist)} m</div>}
        {rider?.blocking&&state.phase==='drive'&&<div className="tram-rider-alert"><span aria-hidden="true">!</span>{hit?'Bike hit':rider.clearing?`${obstacle} moving off`:`${obstacle} ahead`} {!hit&&` · ${riderDistance} m`}</div>}
        {state.phase==='drive'&&rainy&&<button className="tram-wiper" type="button" aria-label={`Wipers: ${wipes[wipe]}. Change setting`} onClick={()=>{wiper.current=((wiper.current+1)%3) as Wipe;setWipe(wiper.current);}}><small>WIPERS</small><strong>{wipes[wipe]}</strong></button>}
        {state.doors&&guests?.elapsed===guestBoardingSeconds&&<div role="status" className="tram-moment"><small>{guests.stop.name.toUpperCase()}</small><strong>{guestCaption}</strong></div>}
        {state.phase==='drive'&&doorHeld&&<div className="tram-moment tram-door-moment tram-cash-moment" role="status"><small>LEIDSEPLEIN</small><strong>“Can I pay cash?”</strong><p>No cash on board. Tap your contactless card or phone.</p></div>}
        {state.phase==='drive'&&bell&&<div className="tram-moment tram-bell-moment"><small>BAKFIETS BACKCHAT</small><strong>Ding ding!</strong></div>}
        {pipMoment&&<div className="tram-moment tram-photo-moment">{pipMoment}</div>}
        {state.phase==='ready'&&<div className="tram-overlay tram-start"><div className="tram-start-inner"><p className="tram-kicker tram-route-kicker">{stops[0].name} → {line.terminal}</p><h2>Mind the Gap</h2><p className="tram-start-goal">Stop within {stopRange}m of the station marker</p><div className="tram-settings"><LinePicker selected={state.lineId} onSelect={id=>reset(false,id)}/><div className="tram-start-actions"><button className="tram-main" ref={driveButton} type="button" onClick={()=>reset(true)}>Start driving <span aria-hidden="true">↗</span></button><button className="tram-quiet tram-drive-start" type="button" onClick={openSpeedRun} aria-controls="tram-speed-picker" aria-expanded={pickerOpen&&pickerView==='speedrun'} aria-describedby="tram-sprint-intro">Start speed run</button><button className="tram-quiet tram-drive-start" type="button" onClick={openMultiplayer} aria-controls="tram-speed-picker" aria-expanded={pickerOpen&&pickerView==='multiplayer'}>Multiplayer</button></div></div><p id="tram-sprint-intro" className="tram-sprint-intro">Line 1 challenge · Three stops against the clock or 2–4 player multiplayer.</p></div></div>}
        {state.phase==='pause'&&<div className="tram-overlay tram-centre"><div><h2>Service paused</h2><div className="tram-pause-actions"><button className="tram-main" type="button" onClick={pause}>Resume driving</button><button className="tram-quiet" type="button" onClick={endRun}>End run</button><button className="tram-quiet" type="button" onClick={()=>reset(false)}>Restart</button></div><p>{sprint?'The clock keeps running while paused.':'End run to see your score and stats so far.'}</p></div></div>}
        {state.phase==='done'&&sprint&&isMultiRace&&<section className="tram-results tram-sprint-results tram-mp-results" aria-labelledby="tram-results-title">
          <div className="tram-results-card tram-mp-results-card">
            <p className="tram-results-line">MULTIPLAYER · THREE-STOP RACE</p>
            <h2 id="tram-results-title" tabIndex={-1} ref={resultHeading}>{sprintComplete?`${ordinal(myRank)} place!`:sprint.timedOut?'Race closed (3:00 limit)':'Race forfeited'}</h2>
            <p className="tram-results-route">{speedRunPath}</p>
            <div className="tram-results-score"><strong>{elapsed}</strong><span>{sprintComplete?'finish time':'elapsed'}</span></div>
            <ol className="tram-podium" aria-label="Live race standings">
              {standings.map((entry,idx)=>{
                const gap=entry.finished&&entry.finishTime!=null&&winnerTime!=null&&idx>0?`+${(entry.finishTime-winnerTime).toFixed(1)}s`:null;
                const statusText=entry.finished&&entry.finishTime!=null
                  ?sprintTime(entry.finishTime)
                  :entry.dnf
                    ?entry.dnf.startsWith('Time up')?'Time up':'DNF'
                    :`Racing · ${entry.served}/${stops.length}`;
                return <li key={entry.id} className={entry.isSelf?'tram-podium-self':undefined}>
                  <span className="tram-podium-rank">{ordinal(idx+1)}</span>
                  <span className="tram-mp-swatch" style={{backgroundColor:entry.color}} aria-hidden="true"/>
                  <span className="tram-podium-driver">
                    <strong>{entry.name}</strong>
                    {entry.avgError!=null&&<small>±{entry.avgError.toFixed(2)} m avg</small>}
                  </span>
                  <span className="tram-podium-time">
                    <strong>{statusText}</strong>
                    {gap&&<small>{gap}</small>}
                  </span>
                </li>;
              })}
            </ol>
            <p className="tram-results-hint">
              {raceStillActive
                ?`Standings update live · race closes in ${clock(raceLeftSec)}.`
                :'Race finished. Return to multiplayer to join the next race.'}
            </p>
          </div>
          <div className="tram-pause-actions">
            <button className="tram-main" type="button" onClick={returnToLiveLobby}>Back to multiplayer</button>
            <button className="tram-quiet" type="button" onClick={()=>{void leaveLiveRoom(true);}}>Leave room</button>
          </div>
        </section>}
        {state.phase==='done'&&sprint&&!isMultiRace&&<section className="tram-results tram-sprint-results" aria-labelledby="tram-results-title">
          <div className="tram-results-card">
            <p className="tram-results-line">{GAME_TITLE} · SPEED RUN</p>
            <h2 id="tram-results-title" tabIndex={-1} ref={resultHeading}>{sprintComplete?'Speed run complete':'Speed run unfinished'}</h2>
            <p className="tram-results-route">{speedRunPath}</p>
            <div className="tram-results-score"><strong>{elapsed}</strong><span>{sprintComplete?'finish time':'elapsed'}</span></div>
            <dl className="tram-results-stats">{[
              ['Stops served',`${sprintServed} / ${stops.length}`],['Personal best',bestSprint.current==null?'None yet':sprintTime(bestSprint.current)],
              ['Tapped in',state.boarded],['Tapped out',state.alighted],
            ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            <p className="tram-results-hint">{sprint.missed?`Missed ${sprint.missed}. Restart from ${stops[0].name}.`:sprintComplete?'Unranked run. Your best time is saved in this browser.':'Only completed runs count toward your personal best.'}</p>
          </div>
          <div className="tram-pause-actions"><button className="tram-main" type="button" onClick={openSpeedRun} aria-controls="tram-speed-picker" aria-expanded={pickerOpen&&pickerView==='speedrun'}>{sprint.missed?'Restart speed run':'Run again'} <span aria-hidden="true">↻</span></button><button className="tram-quiet" type="button" onClick={returnToModes}>Back to start</button></div>
        </section>}
        {state.phase==='done'&&!sprint&&<section className="tram-results" aria-labelledby="tram-results-title">
          <div className="tram-results-card">
            <p className="tram-results-line">{GAME_TITLE} · LINE {activeLine}</p>
            <h2 id="tram-results-title" tabIndex={-1} ref={resultHeading}>{state.endedEarly?'Run ended early':terminalServed?'Route complete':'End of service'}</h2>
            <p className="tram-results-route">{practice?'Practice · ':''}Regular route{!state.endedEarly?` · ${terminalServed?line.terminal:`Missed ${line.terminal}`}`:''}</p>
            <div className="tram-results-score"><strong>{score+state.coffee}</strong><span>{state.endedEarly?'points':`/ ${maxScore+maxCoffee} points`}</span></div>
            <dl className="tram-results-stats">
              {[
                ['Stops served',`${served} / ${available}`],['Stops missed',missed],
                ['Cyclists avoided',state.cyclistsAvoided],['Bike hits',state.bikePenalty/bikeHitPoints],
                ['Tapped in',state.boarded],['Tapped out',state.alighted],
              ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {state.coffee>0&&<p className="tram-results-bonus">+{state.coffee} coffee bonus included</p>}
            <p className="tram-results-hint">Take a screenshot to keep your stats.</p>
          </div>
          <button className="tram-main" type="button" onClick={returnToModes}>Drive again <span aria-hidden="true">↻</span></button>
        </section>}
      </div>
      <div className="tram-deck" hidden={state.phase==='done'}>
        <div className="tram-operations">
        <div className="tram-instruments">
          {speedUnlocked&&!sprint?<button type="button" className={speedClass+' tram-speed-switch'} data-fast={speed>=99.5} aria-label={`Unlimited speed. ${Math.round(speed)} kilometers per hour${state.unlimited?'':`, ${limit} limit`}.`} aria-pressed={state.unlimited} title="Toggle unlimited speed" onClick={toggleUnlimited}>{speedContents}</button>:<div className={speedClass}>{speedContents}</div>}
          <div className="tram-next"><small>{sprint?`STOP ${Math.min(stops.length, boarding?state.index:state.index+1)} / ${stops.length}`:state.phase==='done'?'SERVICE ENDED':state.phase==='ready'?'DEPART FROM':practice?(boarding?'PRACTICE · AT PLATFORM':'PRACTICE · APPROACH'):boarding?'AT PLATFORM':`STOP ${state.index} / ${total}`} {!sprint&&<span>· {clock(state.t)}{q&&!state.doors?` / ${clock(q.due)}`:''}</span>}</small><strong>{state.phase==='ready'?stops[0].name:boarding?stops[state.index-1].name:q?.name??line.terminal}</strong>{showMarker?<StopMarkerCue distance={d} stopped={state.v===0} aligned={ableOpen} windowM={stopRange} braking={braking} penalty={penaltyRemaining}/>:<span>{state.phase==='ready'?`Next: ${q?.name}`:boarding?(q?`Next: ${q.name}`:sprint?'Close doors after all taps to finish':'End of the line'):state.phase==='pause'?'Service paused':`${line.terminal} terminus`}</span>}</div>
          <button type="button" className={'tram-bell'+(rider?.blocking&&!rider.clearing&&rider.kind!=='photo'?' tram-horn-alert':'')+coached('horn')} onPointerUp={touchHorn} onClick={e=>{const last=hornTouch.current,tap=e.nativeEvent as PointerEvent;if(!last||tap.pointerId!==last.id||e.timeStamp-last.at>500)horn();}} aria-label="Sound horn" title="Sound horn (H)" disabled={state.phase!=='drive'}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 9h4l7-5v16l-7-5H3zM17 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/></svg><small>Horn</small></button>
        </div>
        <div className="tram-coach-row"><div className="tram-live-score">{sprint?<><small>{isMultiRace?`POS ${ordinal(myRank)}`:'TIME'}</small><strong className="tram-sprint-clock">{elapsed}</strong></>:<><small>SCORE</small><strong>{score+state.coffee} <span>pts</span></strong></>}</div><div className="tram-mode-toggles" role="group" aria-label="Driving modes">
          <button type="button" className="tram-coach-toggle" aria-label="Beginner" aria-pressed={assist} onClick={toggleBeginner}><span>Beginner</span><strong aria-hidden="true">{assist?'ON':'OFF'}</strong></button>
          <button type="button" className="tram-coach-toggle" aria-label="XXL mode" aria-pressed={xxl} onClick={()=>{largeCues.current=!largeCues.current;setXXL(largeCues.current);}}><span>XXL</span><strong aria-hidden="true">{xxl?'ON':'OFF'}</strong></button>
        </div></div>
        {coaching&&<div className="tram-cue" role="status"><span className="tram-cue-icon" aria-hidden="true">{cueSymbol}</span><div className="tram-cue-copy"><strong>{cue.action}</strong>{cue.detail&&<span>{cue.detail}</span>}</div></div>}
        {pipMoment&&<div className="tram-moment tram-photo-caption" role="status">{pipMoment}</div>}
        <div className={'tram-notice'+(rider?.blocking||penaltyNotice||hitRecovery||penaltyRemaining>0?' tram-notice-obstacle':'')} data-routine={routineNotice&&!penaltyNotice} role="status"><i className={state.doors?'tram-open':''}/>{state.phase==='ready'?'Start driving to take control.':state.phase==='pause'?'Paused.':state.phase==='done'?(isMultiRace?'See your multiplayer result.':sprint?'See your speed run result.':'See your stop scores below.'):notice}</div>
        </div>
        <div className="tram-inputs">
        <div className="tram-controls" aria-label="Driving controls">{holdButton('brake','▼','Brake','↓ / S')}<button type="button" className={'tram-pedal tram-coast'+coached('coast')} disabled={controlsLocked} aria-pressed={state.input==='coast'} onClick={()=>input('coast')}><span aria-hidden="true">●</span><strong>Coast</strong><small>N</small></button>{holdButton('power','▲','Power','↑ / W')}<button type="button" className={'tram-pedal tram-doors'+(ableOpen||multiStartReadyToClose?' tram-aligned':'')+(multiStartReadyToClose?' tram-launch-cue':'')+coached('doors')} aria-label={state.doors?'Close doors':'Open doors'} disabled={controlsLocked||(state.doors&&(tapping||doorHeld))} onClick={doors}><span className="tram-door-icon" aria-hidden="true">{state.doors?'›‹':'‹›'}</span><strong>{state.doors?'Close':'Open'}</strong><small>Doors</small></button></div>
        {state.phase==='drive'&&state.doors&&<div className="tram-readers" aria-label="Passenger card readers">
          <div className={lastTap==='out'?'tram-tapped':undefined}><small><i/> TAP OUT</small><strong>{state.taps.outDone} / {state.taps.outTotal}</strong></div>
          <div className={lastTap==='in'?'tram-tapped':undefined}><small><i/> TAP IN</small><strong>{state.taps.inDone} / {state.taps.inTotal}</strong></div>
          <div><small>ON BOARD</small><strong>{state.onboard}</strong></div>
        </div>}
        {state.phase==='drive'&&canRetry&&<button type="button" className={'tram-retry'+coached('retry')} onClick={retry}>Retry approach {!sprint&&<span>−8 points</span>}</button>}
        </div>
      </div>
      <SpeedRunPicker
        open={pickerOpen}
        view={pickerView}
        bestSprint={bestSprint.current??null}
        driverName={driverName}
        onDriverNameChange={handleDriverNameChange}
        tramColor={selfPlayer?.color||tramColor||'#9bdfcb'}
        onTramColorChange={handleTramColorChange}
        connectionStatus={connectionStatus}
        connectionError={connectionError}
        players={players}
        raceRemainingSec={raceRemainingSec}
        lobbyCountdownSec={lobbyCountdownSec}
        onStartSolo={startSprint}
        onCancelSolo={closeSoloPicker}
        onRetryLiveRoom={joinLiveRoom}
        onJoinRace={joinRace}
        onLeaveRace={leaveRace}
        onStartRaceVote={voteStartRace}
        onLeaveLiveRoom={()=>{void leaveLiveRoom(true);}}
      />
    </section>}</CabFrame>
    {sprint?<section className={xxl?'tram-lower tram-xxl-text':'tram-lower'} aria-label={isMultiRace?'Multiplayer route and rules':'Speed run route and rules'}><div className="tram-route"><div className="tram-subhead"><h2>{isMultiRace?'Multiplayer race':'Three-stop speed run'}</h2><span>{isMultiRace?'DEDICATED-TRACK RACE':'STOPPING CHALLENGE'}</span></div><ol className="tram-sprint-stops">{stops.map((stop,i)=><li key={stop.name} aria-current={i===sprintServed&&state.phase!=='done'?'step':undefined}><span>{i<sprintServed?'✓':i+1}</span>{stop.name}</li>)}</ol><p className="tram-route-note">{isMultiRace?`Three-stop multiplayer race across 2–4 drivers, each on their own dedicated parallel track with live brake and door lights, and horn blasts that echo across nearby trams. Pausing is disabled during multiplayer races. Overshooting a stop holds your tram on the station marker for a +${OVERSHOOT_PENALTY_SECONDS} s penalty before doors unlock. The race closes automatically after 3:00.`:'The clock starts when you tap Play unranked. It keeps running if you pause. Wait for passengers to tap out and in at every stop, then close the doors. The last close stops the clock. Pass a stop without serving it and the run ends. Restart from Jan Pieter Heijestraat; there are no checkpoints. No signals or encounters. Your best time is saved in this browser.'}</p></div></section>:<section className={xxl?'tram-lower tram-xxl-text':'tram-lower'} aria-label="Amsterdam tram history">
      <section className="tram-guide" aria-labelledby="tram-facts-title">
        <div className="tram-subhead"><h2 id="tram-facts-title">Amsterdam tram fun facts</h2></div>
        <p><strong>Leidseplein, 1875.</strong> Amsterdam's first tram was pulled by horses. It ran between Leidseplein and Plantage Kerklaan. The first electric tram followed in 1900.</p>
        <p><strong>The little monkeys' line.</strong> Line 15 to Artis zoo was nicknamed <em>Aapjeslijn</em>.</p>
        <p><strong>A frog to the beach.</strong> Green trams with round headlights earned the Amsterdam–Zandvoort route the nickname <em>Kikker</em>, Dutch for frog. The name stuck even after the trams were painted blue in 1924.</p>
        <p className="tram-keys"><a href="https://www.amsterdam.nl/nieuws/achtergrond/150-jaar-tram/" target="_blank" rel="noopener noreferrer">150 years of trams</a> · <a href="https://www.amsterdam.nl/nieuws/achtergrond/geschiedenis-amsterdamse-tram" target="_blank" rel="noopener noreferrer">Stories from the City of Amsterdam</a></p>
      </section>
    </section>}
  </>;
}

export function App(){
  return <main className="game-page">
    <header className="game-heading"><p>Amsterdam tram · {lineChoices.length} playable lines</p><h1>{GAME_TITLE}</h1></header>
    <AppGame/>
    <footer className="game-footer"><a href={GVB_YEAR_PLAN} target="_blank" rel="noopener noreferrer">2026 network plan</a> · <a href={GVB} target="_blank" rel="noopener noreferrer">GVB travel info</a> · Dutch voice: Piper / <a href="https://huggingface.co/rhasspy/piper-voices/blob/main/nl/nl_NL/pim/medium/MODEL_CARD" target="_blank" rel="noopener noreferrer">Pim (CC0 dataset)</a></footer>
  </main>;
}
