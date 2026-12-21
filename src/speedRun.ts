import {rankedCourseSource,zoneAt,type Line} from './line';

const route=rankedCourseSource;
const first=route.stops.findIndex(stop=>stop.name==='Jan Pieter Heijestraat');
const last=route.stops.findIndex(stop=>stop.name==='Leidseplein');
const start=route.stops[first];
const end=route.stops[last];
const stops=route.stops.slice(first,last+1).map(stop=>({...stop,at:stop.at-start.at,due:stop.due-start.due}));
export const speedLine:Line={
  stops,riders:[],signals:[],
  canals:route.canals.filter(at=>at>start.at&&at<end.at).map(at=>at-start.at),
  shower:[Infinity,Infinity],
  zones:[{at:0,scene:zoneAt(route,start.at)},...route.zones.filter(zone=>zone.at>start.at&&zone.at<=end.at).map(zone=>({...zone,at:zone.at-start.at}))],
  terminal:end.name,
};
export const speedRunPath=stops.map(stop=>stop.name).join(' → ');
export const sprintTime=(seconds:number)=>{
  const tenths=Math.max(0,Math.round(seconds*10));
  return `${Math.floor(tenths/600)}:${String(Math.floor(tenths/10)%60).padStart(2,'0')}.${tenths%10}`;
};
