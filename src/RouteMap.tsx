import {useRef, useState} from 'react';
import {lines,lineInfo, type LineId} from './line';

export function RouteMap({lineId, current, onOpenChange, onJump}: {
  lineId: LineId; current?: string; onOpenChange: (open: boolean) => void;
  onJump: (index: number) => void;
}) {
  const dialog=useRef<HTMLDialogElement>(null), mapList=useRef<HTMLOListElement>(null), opener=useRef<HTMLButtonElement>(null);
  const [selected,setSelected]=useState<number|null>(null);
  const {stops,terminal}=lines[lineId];
  const open=()=>{
    const sheet=dialog.current; if(!sheet||sheet.open)return;
    setSelected(null);sheet.showModal();onOpenChange(true);
    if(mapList.current)mapList.current.scrollTop=0;
  };
  const close=()=>{dialog.current?.close();onOpenChange(false);opener.current?.focus({preventScroll:true});};
  const jump=()=>{if(selected===null)return;close();onJump(selected);};
  return <>
    <button className="tram-map-toggle" type="button" aria-haspopup="dialog" aria-label="Open route map" onClick={open} ref={opener}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2.5 5.5 7 3.5l6 2 4.5-2v11l-4.5 2-6-2-4.5 2zM7 3.5v11m6-9v11" strokeLinejoin="round"/></svg><span>Map</span>
    </button>
    <dialog className="tram-map" ref={dialog} aria-labelledby="tram-map-title" onCancel={e=>{e.preventDefault();close();}} onClose={()=>{if(!dialog.current?.open)onOpenChange(false);}}>
      <div className="tram-map-grid">
        <header className="tram-map-head">
          <div className="tram-map-line"><b>{lineId}</b> {lineInfo[lineId].direction.toUpperCase()} · {stops.length} STOPS</div>
          <h2 id="tram-map-title">Line {lineId} route map</h2>
          <button className="tram-map-close" type="button" aria-label="Close route map" onClick={close}>×</button>
        </header>
        <ol className="tram-map-list" aria-label={`Stops from ${stops[0].name} to ${terminal}`} ref={mapList}>
          {stops.map((stop,index)=>{
            const isCurrent=current===stop.name;
            return <li key={stop.name}><button type="button" aria-pressed={selected===index} aria-current={isCurrent?'location':undefined} onClick={()=>setSelected(index)}>
              <span className="tram-map-dot" aria-hidden="true">{selected===index?'✓':''}</span>
              <span className="tram-map-stop"><strong>{stop.name}</strong>{(index===0||index===stops.length-1||isCurrent)&&<small>{[index===0?'Departure':index===stops.length-1?'Terminus':'',isCurrent?'Current target':''].filter(Boolean).join(' · ')}</small>}</span>
              <span className="tram-map-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
            </button></li>;
          })}
        </ol>
        <footer className="tram-map-foot">
          <p>{selected===null?'Pick a stop to practice its approach.':<>Jump to <strong>{stops[selected].name}</strong></>}</p>
          <small>Starts a new practice run at 0 points. Your current run is replaced.</small>
          <button type="button" className="tram-map-jump" disabled={selected===null} onClick={jump}>Start practice <span aria-hidden="true">↗</span></button>
        </footer>
      </div>
    </dialog>
  </>;
}
