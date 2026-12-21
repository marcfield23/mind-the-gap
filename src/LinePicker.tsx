import {useRef} from 'react';
import {lineChoices, lineInfo, lines, type LineId} from './line';

export function LinePicker({selected,onSelect}:{selected:LineId;onSelect:(id:LineId)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null), opener=useRef<HTMLButtonElement>(null);
  const close=()=>{
    dialog.current?.close();
    opener.current?.focus({preventScroll:true});
  };
  return <>
    <button ref={opener} type="button" className="tram-line-toggle" aria-haspopup="dialog" onClick={()=>{dialog.current?.showModal();dialog.current?.querySelector('h2')?.focus({preventScroll:true});}}>Lijn <span aria-hidden="true">⌄</span></button>
    <dialog ref={dialog} className="tram-line-picker" aria-labelledby="tram-line-picker-title" onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}}}>
      <div className="tram-line-sheet">
        <header className="tram-line-heading"><h2 id="tram-line-picker-title" tabIndex={-1}>Choose a tram line</h2>
        <button className="tram-line-close" type="button" aria-label="Close line picker" onClick={close}>×</button>
        <p>Regular routes · Select a line, then start driving.</p></header>
        <div className="tram-line-choices" role="group" aria-label="Playable lines">
          {lineChoices.map(id=>{
            const line=lines[id];
            return <button key={id} type="button" className="tram-line-choice" aria-pressed={id===selected} onClick={()=>{onSelect(id);close();}}>
              <span className="tram-line-badge" aria-hidden="true">{id}</span>
              <span className="tram-line-copy"><strong>Line {id} <span>· {line.stops.length} stops</span></strong><span>{line.stops[0].name} → {line.terminal}</span><small>Via {lineInfo[id].via}</small></span>
              {id===selected&&<span className="tram-line-tick" aria-hidden="true">✓</span>}
            </button>;
          })}
        </div>
      </div>
    </dialog>
  </>;
}
