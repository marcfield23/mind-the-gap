import {JAN_PIETER,RHIJNVIS_FEITH,type Stop} from './line';

type Passenger={name:string;x:number;delay:number;coat:string;trim:string;hair:string;head:number};
type Cameo={names:string;sign:readonly [string,string];people:readonly Passenger[]};
export const guestBoardingSeconds=1.85;
export const stationGuests:Readonly<Partial<Record<string,Cameo>>>={
  [JAN_PIETER]:{names:'Noor and Alex',sign:['Jan Pieter','Heijestraat'],people:[
    {name:'Alex',x:4.78,delay:.24,coat:'#537b89',trim:'#a7ced5',hair:'#3f3430',head:1.98},
    {name:'Noor',x:2.44,delay:0,coat:'#ad6267',trim:'#e9ada1',hair:'#302733',head:1.87},
  ]},
  [RHIJNVIS_FEITH]:{names:'Mina and Sam',sign:['Rhijnvis','Feithstraat'],people:[
    {name:'Sam',x:4.78,delay:.24,coat:'#6362a0',trim:'#c6c2ed',hair:'#332a2a',head:1.98},
    {name:'Mina',x:2.44,delay:0,coat:'#54846b',trim:'#bcdfbb',hair:'#53352d',head:1.87},
  ]},
};
export type GuestScene={stop:Stop;cameo:Cameo;elapsed:number};
