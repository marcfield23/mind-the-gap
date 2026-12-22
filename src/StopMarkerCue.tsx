
export function StopMarkerCue({distance,stopped,aligned,windowM,braking,penalty}:{distance:number;stopped:boolean;aligned:boolean;windowM:number;braking:number;penalty?:number}){
  const abs=Math.abs(distance),inWindow=abs<=windowM,past=distance<0;
  const short=stopped&&!inWindow&&!past&&abs<=12;
  const holdingPenalty=(penalty??0)>0;
  const distanceText=abs>=10?String(Math.ceil(abs)):(inWindow?abs:Math.ceil(abs*10)/10).toFixed(1);
  const direction=past?'past marker':short?'short of marker':'to marker';
  const instruction=holdingPenalty?`Penalty ${penalty!.toFixed(1)} s`:aligned?'Open doors':inWindow?'Brake to a stop':past?'Past stop window':short?'Move closer':`Stop within ${windowM}\u00a0m`;
  return <div className="tram-marker-cue" data-aligned={aligned} data-past={past&&!inWindow}>
    <div className="tram-marker-reading"><strong>{distanceText}<span> m</span></strong><small>{direction}</small></div>
    <p><strong>{instruction}</strong>{(aligned||inWindow||short||past)&&<span> · {inWindow?'Within': 'Target:'} {windowM}{'\u00a0'}m</span>}{!inWindow&&!past&&!short&&braking>1&&<span> · Brake {Math.round(braking)} m</span>}</p>
  </div>;
}
