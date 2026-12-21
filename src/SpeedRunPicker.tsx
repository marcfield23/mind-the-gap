import {useEffect, useRef} from 'react';
import {speedRunPath} from './speedRun';

export function SpeedRunPicker({open,onStart,onCancel}:{open:boolean;onStart:()=>void;onCancel:()=>void}) {
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(!open)return;
    heading.current?.focus({preventScroll:true});
    heading.current?.scrollIntoView({block:'nearest'});
  },[open]);
  return <section hidden={!open} id="tram-speed-picker" className="tram-ranked-picker" aria-labelledby="tram-speed-title" onKeyDown={event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onCancel();}
  }}>
    <h2 id="tram-speed-title" tabIndex={-1} ref={heading}>Three-stop speed run</h2>
    <p className="tram-ranked-kicker">{speedRunPath}</p>
    <p>Your best time is saved in this browser.</p>
    <div className="tram-ranked-actions"><button className="tram-main" type="button" onClick={onStart}>Play unranked</button></div>
    <button className="tram-ranked-cancel" type="button" onClick={onCancel}>Cancel</button>
  </section>;
}
