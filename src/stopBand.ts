export type TrackBand={near:number;center:number;far:number;aligned:boolean};
export type BandHint={index:number;at:number};
type Approach={s:number;v:number;phase:string;doors:boolean};

export function trackBand(g:Approach,at:number|undefined,range:number):TrackBand|undefined{
  if(g.phase!=='drive'||g.doors||at===undefined)return;
  const d=at-g.s;
  if(d>60||d< -range)return;
  return {near:at-range,center:at,far:at+range,aligned:g.v===0&&Math.abs(d)<=range};
}

export function firstBandHint(g:Approach & {bandHint:BandHint|null;index:number;t:number},band:TrackBand|undefined):BandHint|null{
  if(g.bandHint)return g.bandHint;
  return band&&band.center-g.s<=50&&band.center>=g.s?{index:g.index,at:g.t}:null;
}
