export const GVB='https://www.gvb.nl/reisinformatie/lijn/GVB/1';
export const JAN_PIETER='Jan Pieter Heijestraat';
export const RHIJNVIS_FEITH='Rhijnvis Feithstraat';
export const GVB_YEAR_PLAN='https://openresearch.amsterdam/image/2025/10/21/jaarplan_vervoer_2026_def-769666235.pdf';
export const lineChoices=[1,2,5,7,17,19,24] as const;
export type LineId=(typeof lineChoices)[number];
type StopSpec=[name:string,leg:number];
export type Stop={name:string,at:number,due:number};
export type Scenery='west'|'street'|'centre'|'east'|'docks';
export type Encounter='cycle'|'bakfiets'|'photo';
export type Crossing={at:number,side:1|-1,kind:Encounter};
export type Line={stops:Stop[], riders:Crossing[], signals:number[], canals:number[], shower:[number,number], zones:{at:number,scene:Scenery}[], terminal:string;reversed?:true};

// Eastbound stop order. Leg lengths, target times and signals are game values.
const west:StopSpec[]=[
  ['Matterhorn',0],['Pilatus',118],['Inaristraat',145],['Ecuplein',174],['Baden Powellweg',182],
  ['Hoekenes',143],['Louis Davidsstraat',152],['Meer en Vaart',168],['Johan Huizingalaan',186],
  ['Station Lelylaan',210],['Derkinderenstraat',154],['Surinameplein',214],
];
const overtoom:StopSpec[]=[[RHIJNVIS_FEITH,209],[JAN_PIETER,174],['1e Constantijn Huygensstraat',209]];
const east:StopSpec[]=[
  ['Leidseplein',211],['Rijksmuseum',186],['Vijzelgracht',201],['Frederiksplein',190],['Weesperplein',231],
  ["Korte 's-Gravesandestr",145],['Alexanderplein',151],['Hoogte Kadijk',155],['Czaar Peterstraat',173],
  ['Rietlandpark',226],['C. van Eesterenlaan',159],['Azartplein',197],
];
function layout(spec:StopSpec[]){
  let at=0,due=0;
  const stops=spec.map(([name,leg])=>({name,at:at+=leg,due:due+=leg?Math.round(leg/8.2+9):0}));
  return {stops,terminal:stops[stops.length-1].name};
}
function makeLine1():Line {
  const {stops,terminal}=layout([...west,...overtoom,...east]);
  const distance=(name:string)=>stops.find(q=>q.name===name)!.at;
  const before=(name:string,m:number)=>distance(name)-m;
  const signals=[before('Meer en Vaart',83),before('Surinameplein',112),before('Rijksmuseum',89),before('Weesperplein',123),before('Rietlandpark',110)];
  // Occasional scripted encounters, clear of platforms, signals and canal bridges.
  const riders:Crossing[]=['Pilatus','Inaristraat','Louis Davidsstraat','Derkinderenstraat',JAN_PIETER,'Vijzelgracht','Hoogte Kadijk','Azartplein']
    .map((name,i)=>({at:before(name,i===0?48:52+(i%3)*5),side:i%2?1:-1,kind:i===0?'bakfiets':'cycle'}));
  riders.push({at:before('Rijksmuseum',47),side:-1,kind:'photo'});
  riders.sort((a,b)=>a.at-b.at);
  return {stops,riders,signals,terminal,shower:[distance('Pilatus')+26,before('Ecuplein',38)],
    canals:[before(RHIJNVIS_FEITH,89),before('Leidseplein',82),before('Weesperplein',92),before('Azartplein',100)],
    zones:[{at:0,scene:'west'},{at:before('Surinameplein',40),scene:'street'},{at:before('Leidseplein',100),scene:'centre'},
      {at:before('Weesperplein',30),scene:'east'},{at:before('Rietlandpark',95),scene:'docks'}]};
}
// West to east on the regular, pre-diversion alignment. Platform pairs use
// the Centraal-bound names, so Hoofdweg and Rozengracht each appear once.
const line17Stops:StopSpec[]=[
  ['Dijkgraafplein',0],['Baden Powellweg',181],['Hoekenes',188],['Osdorpplein West',172],
  ['Osdorpplein Oost',133],['Meer en Vaart',147],['Johan Huizingalaan',186],['Station Lelylaan',210],
  ['Derkinderenstraat',154],['Surinameplein',214],['Corantijnstraat',143],['Hoofdweg',126],
  ['Witte de Withstraat',174],['Nicolaas Beetsstraat',165],['Bilderdijkstraat',151],['Elandsgracht',172],
  ['Rozengracht',136],['Westermarkt',181],['Dam',192],['Nieuwezijds Kolk',161],['Centraal Station',198],
];
function makeLine17():Line {
  const {stops,terminal}=layout(line17Stops);
  const at=(name:string)=>stops.find(stop=>stop.name===name)!.at;
  const before=(name:string,metres:number)=>at(name)-metres;
  const riders:Crossing[]=['Baden Powellweg','Osdorpplein Oost','Derkinderenstraat','Nicolaas Beetsstraat','Elandsgracht','Nieuwezijds Kolk']
    .map((name,i)=>({at:before(name,i===0?48:53+(i%3)*5),side:i%2?1:-1,kind:i===0?'bakfiets':'cycle'}));
  return {stops,terminal,riders,signals:[before('Meer en Vaart',79),before('Surinameplein',105),before('Hoofdweg',83),before('Rozengracht',91),before('Dam',96)],
    canals:[before('Bilderdijkstraat',85),before('Elandsgracht',90),before('Westermarkt',65),before('Dam',110)],
    shower:[at('Baden Powellweg')+31,before('Osdorpplein West',40)],
    zones:[{at:0,scene:'west'},{at:before('Surinameplein',40),scene:'street'},{at:before('Elandsgracht',110),scene:'centre'}]};
}
// A single driving direction per service. Names follow published stop order;
// game distances, traffic and scenery are stylized as on Lines 1 and 17.
const centrum:StopSpec[]=[['Leidseplein',211],['Prinsengracht',128],['Keizersgracht',126],['Koningsplein',161],['Paleisstraat',173],['Dam',143],['Nieuwezijds Kolk',174],['Centraal Station',206]];
const binnenring:StopSpec[]=[['Leidseplein',212],['Rijksmuseum',186],['Vijzelgracht',201],['Frederiksplein',190],['Weesperplein',231],["Korte 's-Gravesandestr",145]];
const line2Stops:StopSpec[]=[
  ['Oudenaardeplantsoen',0],['Centrum Nieuw Sloten',153],['Laan van Vlaanderen',169],['Louwesweg',187],
  ['Johan Huizingalaan',204],['Heemstedestraat',220],['Delflandlaan',169],['Westlandgracht',159],
  ['Hoofddorpplein',201],['Amstelveenseweg',181],['Valeriusplein',189],['Cornelis Schuytstraat',174],['Museumplein',198],...centrum,
];
const line5Stops:StopSpec[]=[
  ['Amstelveen Stadshart',0],['Oranjebaan',224],['Onderuit',151],['Zonnestein',186],['Kronenburg',174],['Uilenstede',178],
  ['Van Boshuizenstraat',209],['A.J. Ernststraat',187],['Station Zuid',243],['Station Zuid WTC-zijde',123],
  ['Prinses Irenestraat',175],['Stadionweg',177],['Gerrit van der Veenstraat',148],['Roelof Hartplein',198],['Concertgebouw',165],
  ['Museumplein',151],['Leidseplein',211],['Elandsgracht',194],['Rozengracht',157],['Bloemgracht',128],['Marnixplein',184],
  ['Nassaukade',170],['De Wittenkade',181],['Van Limburg Stirumstraat',175],['Van Hallstraat',179],
];
const line7Stops:StopSpec[]=[
  ['Sloterpark',0],['Burgemeester Röellstraat',155],["Plein '40-'45",165],['Burgemeester Eliasstraat',159],['Burgemeester Fockstraat',159],
  ['Burgemeester de Vlugtlaan',185],['Bos en Lommerplein',188],['Jan van Galenstraat',204],['Mercatorplein',185],['Willem Schoutenstraat',149],
  ['Hoofdweg',155],['Witte de Withstraat',174],['Nicolaas Beetsstraat',165],['Bilderdijkstraat',151],['Elandsgracht',172],...binnenring,
  ['Beukenweg',169],['Linnaeusstraat',146],['Dapperstraat',167],['Muiderpoortstation',187],['Molukkenstraat',161],['Soembawastraat',152],['Insulindeweg',172],['Flevopark',204],
];
const line19Stops:StopSpec[]=[
  ['Station Sloterdijk',0],['Molenwerf',217],['Wiltzanghlaan',171],['Bos en Lommerweg',183],['De Rijpstraat',155],
  ['Karel Doormanstraat',138],['Jan van Galenstraat',170],['Admiraal de Ruijterweg',165],['Willem de Zwijgerlaan',175],
  ['Bilderdijkstraat',176],['Marnixstraat/Rozengracht',171],['Elandsgracht',136],...binnenring,
  ['Alexanderplein',151],['1e van Swindenstraat',164],['Wijttenbachstraat',163],['Oostpoort',178],['Hogeweg',183],
  ['Hugo de Vrieslaan',208],['Kruislaan',189],['Brinkstraat',229],['Arent Krijtsstraat',228],['Diemerbrug',188],['Diemen Sniep',219],
];
const line24Stops:StopSpec[]=[
  ['De Boelelaan/VU',0],['VU medisch centrum',153],['Amstelveenseweg',185],['IJsbaanpad',179],['Olympisch Stadion',196],
  ['Olympiaweg',149],['Olympiaplein',153],['Minervaplein',169],['Beethovenstraat',172],['Gerrit van der Veenstraat',166],
  ['Roelof Hartplein',198],['Concertgebouw',165],['Museumplein',151],...centrum,
];
function makeLeidseLine(spec:StopSpec[], options:{street:string;east?:string;bridges:string[];signals:string[];photo?:boolean}):Line {
  const {stops,terminal}=layout(spec);
  const before=(name:string,gap:number)=>stops.find(s=>s.name===name)!.at-gap;
  const riders:Crossing[]=stops.filter((stop,i)=>i===1||(i>2&&i%4===2&&!options.signals.includes(stop.name)))
    .map((stop,i)=>({at:stop.at-(53+i%3*5),side:i%2?1:-1,kind:i===0?'bakfiets':'cycle'}));
  if(options.photo)riders.push({at:before('Rijksmuseum',47),side:-1,kind:'photo'});
  riders.sort((a,b)=>a.at-b.at);
  const zones:Line['zones']=[{at:0,scene:'west'},{at:before(options.street,38),scene:'street'},{at:before('Leidseplein',101),scene:'centre'}];
  if(options.east)zones.push({at:before(options.east,30),scene:'east'});
  return {stops,terminal,riders,signals:options.signals.map(n=>before(n,97)),canals:options.bridges.map(n=>before(n,82)),
    shower:[stops[1].at+24,stops[3].at-43],zones};
}
const originalLines:Record<LineId,Line>={
  1:makeLine1(),
  2:makeLeidseLine(line2Stops,{street:'Hoofddorpplein',bridges:['Amstelveenseweg','Leidseplein','Keizersgracht','Koningsplein'],signals:['Heemstedestraat','Hoofddorpplein','Museumplein','Dam']}),
  5:makeLeidseLine(line5Stops,{street:'Prinses Irenestraat',bridges:['Uilenstede','Leidseplein','Rozengracht','De Wittenkade'],signals:['Oranjebaan','Station Zuid','Roelof Hartplein','Elandsgracht','Marnixplein']}),
  7:makeLeidseLine(line7Stops,{street:'Mercatorplein',east:'Weesperplein',bridges:['Willem Schoutenstraat','Elandsgracht','Leidseplein','Weesperplein','Flevopark'],signals:['Burgemeester de Vlugtlaan','Hoofdweg','Bilderdijkstraat','Vijzelgracht','Beukenweg','Muiderpoortstation'],photo:true}),
  17:makeLine17(),
  19:makeLeidseLine(line19Stops,{street:'Jan van Galenstraat',east:'Weesperplein',bridges:['Willem de Zwijgerlaan','Elandsgracht','Leidseplein','Weesperplein','Diemerbrug'],signals:['Bos en Lommerweg','Bilderdijkstraat','Vijzelgracht','Alexanderplein','Oostpoort','Brinkstraat'],photo:true}),
  24:makeLeidseLine(line24Stops,{street:'Olympiaplein',bridges:['Olympisch Stadion','Leidseplein','Keizersgracht','Koningsplein'],signals:['IJsbaanpad','Beethovenstraat','Museumplein','Dam']}),
};
// Keep the speed-run course on its original alignment, independent of regular service.
export const rankedCourseSource=originalLines[1];
function reverseLine(line:Line):Line {
  const end=line.stops[line.stops.length-1];
  const mirror=(at:number)=>end.at-at;
  const points=(locations:number[])=>locations.map(mirror).sort((a,b)=>a-b);
  return {
    reversed:true,
    stops:line.stops.slice().reverse().map(stop=>({name:stop.name,at:mirror(stop.at),due:end.due-stop.due})),
    terminal:line.stops[0].name,
    riders:line.riders.slice().reverse().map(rider=>({...rider,at:mirror(rider.at),side:rider.side===1?-1:1})),
    signals:points(line.signals),
    canals:points(line.canals),
    shower:[mirror(line.shower[1]),mirror(line.shower[0])],
    zones:line.zones.map((zone,index)=>({scene:zone.scene,at:index===line.zones.length-1?0:mirror(line.zones[index+1].at)})).reverse(),
  };
}
export const lines=Object.fromEntries(lineChoices.map(id=>[id,reverseLine(originalLines[id])])) as Record<LineId,Line>;
export const lineInfo:Record<LineId,{via:string;direction:string}>={
  1:{via:'Overtoom',direction:'Westbound'},
  2:{via:'Museumplein and Leidseplein',direction:'To Nieuw Sloten'},
  5:{via:'Station Zuid and Leidseplein',direction:'Southbound'},
  7:{via:'Leidseplein and Oosterpark',direction:'Westbound'},
  17:{via:'Westermarkt',direction:'Westbound'},
  19:{via:'Leidseplein and Watergraafsmeer',direction:'Westbound'},
  24:{via:'Olympiaplein and Leidseplein',direction:'To the VU'},
};
export const nextSignal=(line:Line,s:number)=>line.signals.find(z=>z>s);
export const zoneAt=(line:Line,s:number)=>{let zone:Scenery='west';for(const q of line.zones)if(s>=q.at)zone=q.scene;return zone;};
export const limitAt=(line:Line,s:number)=>line.signals.some(z=>s>=z-59&&s<z+42)?25:35;
export const redAt=(t:number,z:number)=>((t+12+Math.floor(z/120)*3)%24)<8;
