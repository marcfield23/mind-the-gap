import {type Line,type Encounter,nextSignal,redAt,zoneAt} from './line';
import {drawRijksmuseum} from './rijksmuseum';
import type {TrackBand} from './stopBand';
import {guestBoardingSeconds,stationGuests,type GuestScene} from './stationGuests';
import type {RivalRenderState} from './multiplayer';
export type BoardingRushScene={stopAt:number;elapsed:number;inDone:number;inTotal:number};
const TRACK_SPACING=2.92;
export function draw(g:CanvasRenderingContext2D,w:number,h:number,s:number,t:number,rain:boolean,line:Line,ride={speed:0,pitch:0,reduced:false},rider?:{at:number;x:number;side:number;kind:Encounter;blocking:boolean;clearing:boolean;posing:boolean;photoFlash:boolean},wiper=0,doorScene?:number,xxl=false,guests?:GuestScene,band?:TrackBand,rivals?:RivalRenderState[],rush?:BoardingRushScene,trackCount=2) {
  const lanes=Math.max(2,Math.min(4,trackCount));
  const extraLeft=(lanes-2)*TRACK_SPACING;
  const trackCenters=Array.from({length:lanes},(_,i)=>-i*TRACK_SPACING);
  const motion=ride.reduced?0:Math.min(1,ride.speed/8.5), f=h*.92;
  // Movement is attached to track position, not to time. A stopped cab never rolls.
  const horizon=h*(.442+ride.pitch*.017+Math.sin(s*2.35)*motion*.0028);
  const eye=2.9+Math.sin(s*1.2)*motion*.026;
  const curve=(q:number)=>3.8*Math.sin(q*.015)+2.7*Math.sin(q*.007);
  const length=line.stops[line.stops.length-1].at;
  const track=(q:number)=>line.reversed?-curve(length-q):curve(q), x0=track(s), yaw=(track(s+2)-x0)/2;
  const p=(x:number,y:number,z:number)=>{const d=Math.max(1.7,z-s), m=f/d;return [w/2+(x+track(z)-x0-yaw*d)*m,horizon+(eye-y)*m]};
  const poly=(pts:number[][],color:string)=>{g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(const q of pts.slice(1))g.lineTo(q[0],q[1]);g.closePath();g.fillStyle=color;g.fill()};
  const seg=(pts:number[][],color:string,width:number)=>{g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(const q of pts.slice(1))g.lineTo(q[0],q[1]);g.strokeStyle=color;g.lineWidth=width;g.stroke()};
  const rect=(x:number,y:number,a:number,b:number,c:string)=>{g.fillStyle=c;g.fillRect(x,y,a,b)};
  const grad=(y1:number,y2:number,a:string,b:string)=>{const o=g.createLinearGradient(0,y1,0,y2);o.addColorStop(0,a);o.addColorStop(1,b);return o};
  let sky=grad(0,horizon,rain?'#5c7485':'#476e87',rain?'#a8b7ba':'#f3c99d');g.fillStyle=sky;g.fillRect(0,0,w,horizon+1);
  const sunX=w*.75, sunY=h*.195, sunR=h*.074;
  if(!rain){const sun=g.createRadialGradient(sunX,sunY,0,sunX,sunY,sunR*2.9); sun.addColorStop(0,'#fff2bf99');sun.addColorStop(1,'#ffe6a300');g.fillStyle=sun;g.fillRect(0,0,w,horizon);g.beginPath();g.arc(sunX,sunY,sunR,0,Math.PI*2);g.fillStyle='#fce8b6';g.fill();}
  for(let i=0;i<11;i++){const x=((i*1.37%1)*w+Math.sin(i)*13),y=h*(.075+(i*1.113%1)*.305),l=w*(.075+(i*.057%1)*.19);poly([[x-l*.75,y+2],[x-l*.38,y-3],[x+l*.2,y-6],[x+l*.78,y-1],[x+l,y+1],[x-l*.35,y+5]],rain?'#cdd5d43e':'#fbe0c347')}
  rect(0,horizon,w,h-horizon,rain?'#5e6665':'#756f65');
  const ground=(xa:number,xb:number,zn:number,zf:number,c:string,yy=0)=>poly([p(xa,yy,zn),p(xb,yy,zn),p(xb,yy,zf),p(xa,yy,zf)],c);
  const wall=(x:number,zn:number,zf:number,lo:number,hi:number,c:string)=>poly([p(x,lo,zn),p(x,lo,zf),p(x,hi,zf),p(x,hi,zn)],c);
  const face=(xa:number,xb:number,z:number,lo:number,hi:number,c:string)=>poly([p(xa,lo,z),p(xb,lo,z),p(xb,hi,z),p(xa,hi,z)],c);
  const crossing=nextSignal(line,s)??Infinity;
  const platforms=line.stops.filter(q=>q.at>=s-12&&q.at<s+201);
  const museumStop=line.stops.find(q=>q.name==='Rijksmuseum')?.at??Infinity;
  const museumSide=line.reversed?1:-1;
  const museumFront=museumStop+(line.reversed?-32:32);
  const museumStart=museumStop-(line.reversed?85:48), museumEnd=museumStop+(line.reversed?48:85);
  const museumX=(x:number)=>line.reversed?-x:x;
  const museumGround=(a:number,b:number,z:number,far:number,col:string,h:number)=>ground(museumX(a),museumX(b),z,far,col,h);
  const palette=['#865d56','#a07964','#b68e73','#724e52','#d3a078','#986d52','#785952','#cb9f7e'];
  for(let k=Math.floor((s+160)/8)*8;k+8>s+1.7;k-=8){const z=Math.max(s+1.7,k), far=k+8.05;
    const canal=line.canals.some(c=>Math.abs(k+4-c)<18);
    const zone=zoneAt(line,k), broad=zone==='west'||zone==='docks';
    ground(-9.5-extraLeft,9.5,z,far,rain?'#465358':k%16===0?'#716966':'#736d69');
    ground(-7.8-extraLeft,-6.4-extraLeft,z,far,'#905f52');ground(6.4,7.8,z,far,'#905f52');
    ground(-10-extraLeft,-7.9-extraLeft,z,far,'#a29888',.13);ground(7.9,10,z,far,'#a29888',.13);
    if(broad){const verge=zone==='west'?'#788776':'#8f8580';ground(-18-extraLeft,-10-extraLeft,z,far,verge,.1);ground(10,18,z,far,verge,.1);}
    for(const side of [-1,1]){
      const shift=side===-1?-extraLeft:0;
      if(canal){
        ground(side*9+shift,side*41+shift,z,far,rain?'#425d63':'#537e7e',-1.15);
        for(let j=0;j<4;j++){const a=side*(11+j*5+(k%3))+shift;seg([p(a,-1.11,z+.7),p(a+side*(1+(j%3)),-1.11,z+.7)],rain?'#a2b7ad25':'#d9c09960',1)}
        wall(side*9.4+shift,z,far,.2,.33,'#253d3e');wall(side*9.4+shift,z,far,1,1.11,'#314749');
        for(let a=0;a<8;a+=2){if(k+a>=s+2)seg([p(side*9.4+shift,.13,k+a),p(side*9.4+shift,1.09,k+a)],'#384543',Math.min(5,f/(k+a-s)*.048));}
      }else if(side===museumSide&&k+4>=museumStart&&k+4<museumEnd){
        // A brick forecourt opens where the row houses would otherwise hide the museum.
        museumGround(-64,-9.75,z,far,k%16===0?'#a77c68':'#ac806c',.13);
        museumGround(-64,-43,z,far,'#727d60',.14);
        for(const edge of [-42.9,-13.2])museumGround(edge-.14,edge+.14,z,far,'#d1ad8b',.145);
        if(k+4>museumFront-47&&k+4<museumFront-9){
          museumGround(-40,-31,z,far,'#697957',.15);museumGround(-16.4,-12.4,z,far,'#6e7e58',.15);
          museumGround(-35.7,-35.3,z,far,'#c6a786',.16);
        }
        if(k%16===0&&k+4-s>3&&k+4<museumFront-12){
          const zz=k+4,a=p(museumX(-44),.15,zz),b=p(museumX(-44),4.1,zz),r=a[1]-b[1];
          seg([a,b],'#574b40',Math.max(1,r*.065));
          for(let j=0;j<4;j++){
            g.beginPath();g.ellipse(b[0]+Math.sin(j*2)*r*.22,b[1]-j*r*.1,r*.29,r*.30,0,0,Math.PI*2);
            g.fillStyle=['#536650','#627654','#6d7c54','#7f875c'][j];g.fill();
          }
        }
        if(k===Math.floor(museumFront/8)*8 && museumFront-s>9)drawRijksmuseum(g,p,poly,museumFront,museumSide);
      }else{
        const ix=(Math.round(k/8)*7+(side===-1?3:0))%8;
        const bh=(zone==='west'?5.7:zone==='docks'?10.6:8.3)+(ix%5)*1.4+(zone==='centre'&&ix===6?3.1:0);
        const xb=side*((broad?14.2:10.5)+(ix%2)*.45)+shift, xe=xb+side*(5.3+ix%3);
        const col=zone==='docks'?['#8c7772','#8e8183','#a19287','#766c71'][ix%4]:zone==='west'?['#92776b','#9e8579','#b59b81','#817e72'][ix%4]:palette[ix];
        const zn=Math.max(s+1.7,k+.25), zf=k+7.77;
        wall(xb,zn,zf,.09,bh,col);
        if(k+.25>=s+1.7)face(xb,xe,zn,.09,bh,side<0?'#604d4b':'#755a52');
        const za=k+4, peak=bh+1.8+ix%3*.5;
        poly([p(xb,bh,zn),p(xb,bh,zf),p(xb,peak,za)],ix%3===0?'#765655':col);
        if(broad||ix%3===0){wall(xb,Math.max(zn,k+1.25),k+6.75,bh,bh+.22,'#e8caa5');}
        else poly([p(xb,peak,za),p(xb,bh,zf),p(xe,bh,zf),p(xe,peak,za)],'#534f54');
        const xx=xb-side*.008;
        for(let y=1.1;y<bh-1;y+=2.13)for(let o=0;o<3;o++){
          const a=k+1.1+o*2.06,b=a+.98;
          if(b<s+1.81)continue;
          wall(xx,Math.max(a,s+1.7),b,y,y+1.41,ix%2===0?'#ebcba7':'#baab9c');
          wall(xx-side*.014,Math.max(a+.11,s+1.7),b-.105,y+.14,y+1.28,(o+ix+Math.round(y))%5===3?'#e4b174':'#384f5a');
          if(k-s<85)wall(xx-side*.024,Math.max(a+.43,s+1.7),Math.max(a+.53,s+1.7),y+.13,y+1.3,'#d3b99f');
        }
        if(ix%2===0){wall(xb-side*.04,zn,zf,.35,.55,'#554744');wall(xb-side*.05,zn,zf,2.8,3,'#e1bb96');}
        if(ix===3||ix===6){const a=k+3.3;if(a-s>3){const base=p(side*8.85+shift,.12,a),top=p(side*8.85+shift,5.35,a),rr=(base[1]-top[1]);seg([base,top],'#514a42',Math.max(1,rr*.054));for(let j=0;j<6;j++){g.beginPath();g.ellipse(top[0]+Math.sin(j*1.42)*rr*.19,top[1]+Math.cos(j*1.8)*rr*.19,rr*.22,rr*.28,0,0,7);g.fillStyle=['#57685a','#647659','#758161','#5e7558'][j%4];g.fill()}}}
        if(ix===5&&k-s>5&&k-s<98){
          const bz=k+3.8,x=side*7.85+shift, a=p(x,.49,bz),b=p(x,.49,bz+2.1),d=p(x,.84,bz+.9),r=Math.max(1,Math.abs(a[1]-p(x,0,bz)[1]));
          for(const q of [a,b]){g.beginPath();g.ellipse(q[0],q[1],r*.65,r,.08,0,7);g.strokeStyle='#293637';g.lineWidth=Math.max(1,r*.14);g.stroke()}
          seg([a,d,b,a,p(x,1.08,bz+.4)],'#b0bd93',Math.max(1,r*.13));
        }
      }
    }
    for(const x of [-4.7-extraLeft,4.7]){const start=Math.max(z,k+2);if(start<k+4.7)ground(x-.05,x+.05,start,k+4.7,'#d8c8a8',.017);}
    // Embedded track and paving joints give a nearby optic-flow cue even at walking speed.
    for(let part=0;part<4;part++){
      const j=k+part*2+.36;
      if(j+.067<=z||j-s>47)continue;
      const a=Math.max(j,z);
      for(const tx of trackCenters)ground(tx-1.23,tx+1.23,a,j+.067,rain?'#354446':'#5c5550',.009);
      ground(-7.8-extraLeft,-6.4-extraLeft,a,j+.062,'#704e43',.018);
      ground(6.4,7.8,a,j+.062,'#704e43',.018);
    }
    for(const tx of trackCenters){
      for(const x of [tx-.73,tx+.73]){ground(x-.073,x+.073,z,far,'#414546',.011);ground(x-.027,x+.027,z,far,rain?'#b2bec0':'#cec3b1',.017);}
      seg([p(tx,5.25,z),p(tx,5.25,far)],tx===0?'#4d565ba5':'#4d565b92',tx===0?1.15:1.02);
    }
    if(k%32===0&&k-s>2){
      const leftPole=-8.56-extraLeft, rightPole=8.56;
      for(const x of [leftPole,rightPole]){const a=p(x,.15,k),b=p(x,5.6,k);seg([a,b],'#455053',Math.max(1,f/(k-s)*.053));}
      const span=[p(leftPole,5.6,k),...trackCenters.slice().reverse().map(tx=>p(tx,5.25,k)),p(rightPole,5.6,k)];
      seg(span,'#495359a8',1);
    }
    for(const q of platforms){ if(k>q.at+8 || far<q.at-32)continue;
      const a=Math.max(z,q.at-33),b=Math.min(far,q.at+10);if(b<=a)continue;
      ground(2.22,6.45,a,b,'#ada89a',.3);wall(2.22,a,b,0,.31,'#635d54');ground(2.25,2.44,a,b,'#eacb76',.325);
      if(k>=q.at-29&&k<=q.at-5){ground(3.3,6.18,a,b,'#476365',3.03);wall(6.17,a,b,.32,3,'#66868785');wall(3.3,a,b,2.7,3.05,'#335052');if(k-s>2)seg([p(3.46,.32,k),p(3.46,3,k)],'#344e50',Math.max(1,f/(k-s)*.072));}
      if(k-s>2 && k<q.at+7 && k%16===0){for(let n=0;n<3;n++){
        const zz=k+1.3+n*.94,xx=4.27+(n%2)*.45, neck=p(xx,1.68,zz), m=f/(zz-s), coat=['#5d4552','#526b67','#bd8755'][n];
        seg([p(xx-.12,.31,zz),p(xx-.095,1,zz)],'#384043',Math.max(1,m*.125));seg([p(xx+.12,.31,zz),p(xx+.085,1,zz)],'#384043',Math.max(1,m*.125));
        seg([p(xx,.81,zz),p(xx,1.49,zz)],coat,Math.max(1,m*.37));g.beginPath();g.arc(neck[0],neck[1],Math.max(.65,m*.115),0,7);g.fillStyle='#ca9a7e';g.fill();
      }}
    }
    if(crossing>=k&&crossing<far&&crossing-s>2){for(let b=0;b<9;b++)ground(-7.2+b*1.58,-6.6+b*1.58,crossing-1,crossing+1.9,'#bfbab0',.024);}
  }
  if(rivals&&rivals.length){
    // Draw subtle stopping-window bands on each rival track at upcoming stations.
    const nearPlane=s+1.7, y=.025;
    for(const stop of platforms){
      if(stop.at<=0)continue;
      const bandFar=stop.at+2, bandNear=Math.max(nearPlane,stop.at-2);
      if(bandFar<=nearPlane||stop.at-s>75)continue;
      for(const tx of trackCenters.slice(1)){
        poly([p(tx-1.22,y,bandNear),p(tx+1.22,y,bandNear),p(tx+1.22,y,bandFar),p(tx-1.22,y,bandFar)],'#c2e4ef2a');
        if(stop.at>=nearPlane){
          seg([p(tx-1.22,y,stop.at),p(tx+1.22,y,stop.at)],'#e7f4f860',1.1);
        }
      }
    }
  }
  if(band&&band.far>s+1.7){
    // Clip to the camera near plane rather than shortening or moving the actual target.
    const nearPlane=s+1.7, near=Math.max(nearPlane,band.near), x=1.37, y=.029;
    const leftNear=p(-x,y,near), rightNear=p(x,y,near), leftFar=p(-x,y,band.far), rightFar=p(x,y,band.far);
    const edge=band.aligned?'#8be4ad':'#c9e3ec', stroke=xxl?1.65:1.05;
    poly([leftNear,rightNear,rightFar,leftFar],band.aligned?'#75dba68f':'#c2e4ef65');
    seg([leftNear,leftFar,rightFar,rightNear],'#142832',stroke+1.8);
    seg([leftNear,leftFar,rightFar,rightNear],edge,stroke);
    if(band.near>=nearPlane){seg([leftNear,rightNear],'#142832',stroke+1.8);seg([leftNear,rightNear],edge,stroke);}
    if(band.center>=nearPlane){
      const a=p(-x,y,band.center),b=p(x,y,band.center),weight=Math.min(4,Math.max(xxl?2.7:1.9,f/(band.center-s)*.18));
      seg([a,b],'#16252e',weight+1.6);seg([a,b],band.aligned?'#b9f8ce':'#f6fbfd',weight);
    }
  }
  const marker=(z:number,x:number,label:string,bg:string,wide:number)=>{if(z-s<2.1||z-s>125)return;const m=f/(z-s), q=p(x,2.62,z), a=p(x,0,z);seg([a,q],'#405157',Math.max(1,m*.11));rect(q[0]-wide*m/2,q[1]-.29*m,wide*m,.58*m,bg);if(m>6){g.save();g.fillStyle='#f5efe0';g.font=`700 ${Math.min(17,Math.max(4,m*.27))}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(label,q[0],q[1],wide*m*.9);g.restore();}};
  // A decorative stop totem on the platform, separate from the braking marker.
  const guestTotem=(at:number,labels:readonly [string,string])=>{
    const z=at+9.5, d=z-s;if(d<3||d>105)return;
    const m=f/d, q=p(3.52,4.1,z), a=p(3.52,.29,z), b=p(3.52,3.31,z);
    const ww=3.36*m, hh=1.45*m, left=q[0]-ww/2, top=q[1]-hh/2;
    seg([a,b],'#213b42',Math.max(1,m*.18));
    rect(left-1,top-1,ww+2,hh+2,'#493d35');
    rect(left,top,ww,hh,'#e4b378');
    rect(left+m*.075,top+m*.075,ww-m*.15,hh-m*.15,'#18414c');
    rect(q[0]-m*.23,top-m*.17,m*.46,m*.18,'#e4b378');
    if(m<5)return;
    g.save();g.fillStyle='#f9f2dc';g.font=`700 ${Math.min(18,m*.36)}px sans-serif`;g.textAlign='center';g.textBaseline='middle';
    g.fillText(labels[0],q[0],q[1]-m*.25,ww*.87);g.fillText(labels[1],q[0],q[1]+m*.25,ww*.87);g.restore();
  };
  for(const stop of platforms){
    const distance=stop.at-s;
    if(xxl&&distance>=2.1&&distance<=48){
      const m=f/distance,q=p(2.58,2.62,stop.at),a=p(2.58,0,stop.at),size=Math.min(26,Math.max(16,m*.42));
      const x=Math.max(size*1.8+8,Math.min(w-size*1.8-8,q[0])), y=q[1]-size*.55, box=size*3.12;
      seg([a,q,[x,y]],'#11191e',3);
      rect(x-box/2-2,y-size*.73-2,box+4,size*1.46+4,'#11191e');
      rect(x-box/2,y-size*.73,box,size*1.46,'#fff');
      g.save();g.fillStyle='#11191e';g.font=`900 ${size}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('STOP',x,y+1,box-7);g.restore();
    }else marker(stop.at,2.58,'STOP','#235e60',1.22);
    const cameo=stationGuests[stop.name];
    if(cameo)guestTotem(stop.at,cameo.sign);else marker(stop.at+7,4.2,stop.name,'#284951',2.9);
  }
  if(crossing-s>2&&crossing-s<130){const q=p(3.7,3.9,crossing),b=p(3.7,0,crossing),m=f/(crossing-s),red=redAt(t,crossing);seg([q,b],'#333e40',Math.max(1,m*.14));rect(q[0]-.31*m,q[1]-.43*m,.62*m,.86*m,'#263337');g.beginPath();g.arc(q[0],q[1],Math.max(1.8,m*.15),0,7);g.fillStyle=red?'#ff5b56':'#91ebad';g.shadowBlur=7;g.shadowColor=g.fillStyle;g.fill();g.shadowBlur=0;}
  // Passengers run along the platform edge and step into the right-side door, below the windshield.
  if(guests&&guests.elapsed<guestBoardingSeconds){
    const {stop,cameo,elapsed:sceneTime}=guests;
    const waiting=sceneTime<0;
    const clamp=(n:number)=>Math.max(0,Math.min(1,n));
    const ease=(n:number)=>n*n*(3-2*n);
    const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
    const nearSign=Math.max(stop.at+9.6,s+9.6);
    const tags:{left:number;top:number;width:number;height:number}[]=[];
    for(const {name,x,delay,coat,trim,hair,head} of cameo.people){
      const elapsed=sceneTime-delay;
      const progress=clamp(elapsed/1.53);
      if(progress>=1)continue;
      const moving=!waiting&&elapsed>0;
      const approach=ease(clamp(progress/.72));
      const step=ease(clamp((progress-.72)/.28));
      const z=mix(mix(nearSign,s+4.95,approach),s+1.15,step);
      const worldX=mix(mix(x,2.33+(delay>0?.94:0),approach),1.48,step);
      const scale=Math.min(f/Math.max(1.7,z-s),h*.185);
      const stride=moving?(ride.reduced?.74:Math.sin(4.4+elapsed*26)):0;
      const lean=moving?mix(-.17,.23,progress):0;
      const bounce=moving&&!ride.reduced?Math.abs(stride)*.085:0;
      const footY=.31+Math.sin(step*Math.PI)*.22;
      const projected=p(worldX,footY,z);
      const cx=Math.min(w-(delay>0?.105:.14)*w,projected[0]);
      const y=projected[1];
      const pos=(offset:number,up:number)=>[cx+(offset+lean*up)*scale,y-(up+(up>.2?bounce:0))*scale];
      const q=pos(0,head-.31), feet=pos(0,.03);
      g.save();g.globalAlpha=1-clamp((step-.70)/.30);
      g.beginPath();g.ellipse(feet[0]+scale*.14,feet[1]+scale*.06,scale*.4,scale*.09,0,0,Math.PI*2);g.fillStyle='#33343161';g.fill();
      for(const side of [-1,1]){
        const kick=side*stride, lift=moving?Math.max(0,-kick)*.27+step*.21:0;
        const heel=side*.12+kick*.37;
        seg([pos(side*.095,.72),pos(side*.12+kick*.27,.37+lift*.6),pos(heel,.08+lift)],'#283441',Math.max(2,scale*.17));
        seg([pos(heel-.075,.05+lift),pos(heel+.10,.05+lift)],'#232930',Math.max(2,scale*.12));
        seg([pos(side*.22,1.17),pos(side*.29-kick*.19,.96),pos(side*.29-kick*.33,.76+Math.abs(kick)*.29)],coat,Math.max(2,scale*.13));
      }
      poly([pos(-.14,1.27),pos(.14,1.27),pos(.25,1.14),pos(.22,.67),pos(-.22,.67),pos(-.25,1.14)],coat);
      seg([pos(-.11,1.23),pos(.085,1.07),pos(.11,1.24)],trim,Math.max(1,scale*.061));
      g.beginPath();g.ellipse(q[0],q[1],scale*.164,scale*.205,0,0,Math.PI*2);g.fillStyle=hair;g.fill();
      g.beginPath();g.ellipse(q[0]-scale*.013,q[1]+scale*.039,scale*.128,scale*.145,0,0,Math.PI*2);g.fillStyle='#d99873';g.fill();
      const font=Math.max(10,Math.min(15,scale*.44)), labelY=q[1]-scale*.205-4;
      g.font=`700 ${font}px sans-serif`;
      const width=Math.ceil(g.measureText(name).width)+10, labelH=font+6;
      let left=Math.min(w-width-12,Math.max(3,q[0]-width/2)), top=labelY-labelH;
      for(const prev of tags){
        if(left+width+4>prev.left&&left<prev.left+prev.width+4&&top+labelH+4>prev.top&&top<prev.top+prev.height+4){
          if(prev.left-width-4>=3)left=prev.left-width-4;
          else top=prev.top-labelH-4;
        }
      }
      tags.push({left,top,width,height:labelH});
      rect(left-1,top-1,width+2,labelH+2,'#cfa574');rect(left,top,width,labelH,'#18333e');
      g.fillStyle='#fff1db';g.textAlign='center';g.textBaseline='middle';g.fillText(name,left+width/2,top+labelH/2+1);g.restore();
    }
  }
  if(rush&&rush.elapsed<3.35){
    const crowd=[
      {x:2.55,startZ:9.6,delay:0,dur:1.13,coat:'#ad6267',trim:'#f2c1b0',hair:'#302733',head:1.87,bag:'#e4b378'},
      {x:4.55,startZ:10.5,delay:.36,dur:1.16,coat:'#537b89',trim:'#a7ced5',hair:'#3f3430',head:1.98,bag:'#2f4550'},
      {x:3.18,startZ:11.8,delay:.75,dur:1.16,coat:'#c98849',trim:'#f5dfb3',hair:'#4a3529',head:1.82,bag:'#3d5857'},
      {x:5.10,startZ:12.8,delay:1.14,dur:1.16,coat:'#52786a',trim:'#b7e6d2',hair:'#2a242c',head:1.93,bag:'#d7846c'},
      {x:2.82,startZ:14.0,delay:1.53,dur:1.16,coat:'#735b8a',trim:'#d7c8ea',hair:'#5a3d2d',head:1.86,bag:'#e8c47a'},
      {x:4.40,startZ:15.2,delay:1.92,dur:1.16,coat:'#3c667a',trim:'#9bdfcb',hair:'#2c292b',head:1.95,bag:'#c96f5b'},
    ];
    const clamp=(n:number)=>Math.max(0,Math.min(1,n));
    const ease=(n:number)=>n*n*(3-2*n);
    const mix=(a:number,b:number,u:number)=>a+(b-a)*u;
    const waiting=rush.elapsed<0;
    const runners=crowd.slice(0,Math.max(1,rush.inTotal)).map((c,idx)=>{
      const localElapsed=waiting?-1:rush.elapsed-c.delay;
      const progress=waiting?0:clamp(localElapsed/c.dur);
      const approach=ease(clamp(progress/.72));
      const step=ease(clamp((progress-.72)/.28));
      const startZ=Math.max(rush.stopAt+c.startZ,s+c.startZ);
      const z=waiting?startZ:mix(mix(startZ,s+4.65,approach),s+1.15,step);
      const worldX=waiting?c.x:mix(mix(c.x,2.30+(idx%2)*.55,approach),1.48,step);
      return {c,idx,localElapsed,progress,step,z,worldX};
    }).filter(r=>r.progress<1).sort((a,b)=>b.z-a.z);
    for(const {c,idx,localElapsed,progress,step,z,worldX} of runners){
      const moving=!waiting&&localElapsed>0;
      const scale=Math.min(f/Math.max(1.7,z-s),h*.185);
      const stride=moving?(ride.reduced?.74:Math.sin(4.2+idx*1.7+localElapsed*29)):0;
      const readyBob=waiting&&!ride.reduced?Math.abs(Math.sin(t*5.4+idx*1.1))*.038:0;
      const lean=moving?mix(-.22,.24,progress):-.06;
      const bounce=moving&&!ride.reduced?Math.abs(stride)*.095:readyBob;
      const footY=.31+Math.sin(step*Math.PI)*.24;
      const projected=p(worldX,footY,z);
      const cx=Math.min(w-(.095+(idx%2)*.035)*w,projected[0]);
      const y=projected[1];
      const pos=(offset:number,up:number)=>[cx+(offset+lean*up)*scale,y-(up+(up>.2?bounce:0))*scale];
      const q=pos(0,c.head-.31), feet=pos(0,.03);
      g.save();
      g.globalAlpha=1-clamp((step-.70)/.30);
      // Speed streaks behind sprinting commuters
      if(moving&&!ride.reduced&&step<.45){
        for(const sy of [.82,1.18,1.46]){
          const s0=pos(.28,sy), s1=pos(.64,sy+.03);
          seg([s0,s1],'#f8e5be75',Math.max(1,scale*.045));
        }
      }
      g.beginPath();g.ellipse(feet[0]+scale*.12,feet[1]+scale*.06,scale*.4,scale*.09,0,0,Math.PI*2);g.fillStyle='#33343161';g.fill();
      for(const side of [-1,1]){
        const kick=side*stride, lift=moving?Math.max(0,-kick)*.30+step*.21:0;
        const heel=side*.12+kick*.41;
        seg([pos(side*.095,.72),pos(side*.12+kick*.30,.37+lift*.6),pos(heel,.08+lift)],'#283441',Math.max(2,scale*.17));
        seg([pos(heel-.075,.05+lift),pos(heel+.10,.05+lift)],'#232930',Math.max(2,scale*.12));
        seg([pos(side*.22,1.17),pos(side*.30-kick*.21,.96),pos(side*.30-kick*.36,.75+Math.abs(kick)*.31)],c.coat,Math.max(2,scale*.13));
      }
      poly([pos(-.15,1.27),pos(.15,1.27),pos(.26,1.14),pos(.22,.67),pos(-.22,.67),pos(-.26,1.14)],c.coat);
      // Shoulder bag / commuter tote
      poly([pos(.14,.92),pos(.33,.90),pos(.36,.63),pos(.16,.65)],c.bag);
      // Scarf trim fluttering back while running
      const scarfTail=moving&&!ride.reduced?.36+Math.sin(localElapsed*24+idx)*.08:.14;
      seg([pos(-.11,1.23),pos(.09,1.08),pos(.14+scarfTail,1.20)],c.trim,Math.max(1.2,scale*.065));
      g.beginPath();g.ellipse(q[0],q[1],scale*.164,scale*.205,0,0,Math.PI*2);g.fillStyle=c.hair;g.fill();
      g.beginPath();g.ellipse(q[0]-scale*.013,q[1]+scale*.039,scale*.128,scale*.145,0,0,Math.PI*2);g.fillStyle='#d99873';g.fill();
      g.restore();
    }
  }
  // Road users use the same depth and perspective as the rail and platform.
  const dot=(q:number[],r:number,color:string)=>{g.beginPath();g.arc(q[0],q[1],Math.max(.65,r),0,Math.PI*2);g.fillStyle=color;g.fill();};
  const bike=(at:number,x:number,side:number,cargo:boolean,blocking:boolean,poncho:string)=>{
    const m=f/(at-s), atY=(a:number,y:number)=>p(x+side*a,y,at);
    const rear=atY(cargo?-.99:-.63,.34),front=atY(cargo?1.42:.65,.34),seat=atY(cargo?-.6:-.24,.95),crank=atY(cargo?-.48:-.01,.36),bars=atY(cargo?-.04:.49,1.03);
    const hip=atY(cargo?-.63:-.25,1.02),neck=atY(cargo?-.37:.11,1.53),head=atY(cargo?-.31:.18,1.68);
    for(const q of [rear,front]){g.beginPath();g.arc(q[0],q[1],Math.max(1.25,m*.32),0,Math.PI*2);g.strokeStyle='#202c34';g.lineWidth=Math.max(.8,m*.085);g.stroke();dot(q,m*.058,'#e6c1a1');}
    seg([rear,seat,crank,front,bars,seat],cargo?'#7abbac':'#ecba75',Math.max(.8,m*.08));
    seg([hip,atY(cargo?-.24:.16,.72),crank], '#29313b',Math.max(1.05,m*.15));
    if(rain){
      poly([atY(cargo?-.72:-.28,1.34),head,atY(cargo?-.13:.34,1.39),atY(cargo?.03:.56,1.04),atY(cargo?-.98:-.57,.82)],poncho);
      dot(head,m*.16,poncho);dot(atY(cargo?-.21:.25,1.65),m*.105,'#eec3a2');
    }else{
      seg([hip,neck],blocking?'#f39444':'#dea05f',Math.max(1.6,m*.28));
      seg([neck,atY(cargo?-.22:.24,1.22),bars],'#e8ad72',Math.max(1,m*.105));
      dot(head,m*.14,'#efc6a7');g.beginPath();g.arc(head[0],head[1]-.045*m,Math.max(1.25,m*.16),Math.PI,Math.PI*2);g.fillStyle='#f8d667';g.fill();
    }
    if(cargo){
      const kids=[{x:.30,coat:'#734e7b',hat:'#f1a2a9'},{x:.68,coat:'#356878',hat:'#f1c462'}];
      for(const kid of kids){
        seg([atY(kid.x,.68),atY(kid.x,1.06)],kid.coat,Math.max(1,m*.25));
        dot(atY(kid.x,1.17),m*.13,'#f1bf9b');dot(atY(kid.x-.02,1.28),m*.135,kid.hat);
        if(!blocking&&kid.x<.5){seg([atY(.28,1),atY(.09,1.30)],'#f1bf9b',Math.max(1,m*.07));dot(atY(.09,1.32),m*.08,'#fcd669');}
      }
      poly([atY(.93,.76),atY(1.20,.73),atY(1.15,1.04),atY(.94,1.07)],'#dfb071');
      seg([atY(1.00,1.01),atY(.94,1.31)],'#82aa59',Math.max(.8,m*.08));seg([atY(1.09,1.01),atY(1.15,1.26)],'#b8cd78',Math.max(.8,m*.07));
      poly([atY(.07,.91),atY(1.32,.91),atY(1.12,.48),atY(.22,.48)],'#48a494');
      seg([atY(.07,.91),atY(1.32,.91)],'#b4ded1',Math.max(1,m*.07));
    }
    return head;
  };
  if(doorScene!==undefined){
    const progress=ride.reduced?.55:doorScene;
    const z=s+8.4+(1-progress)*7.6,x=4.85-progress*1.7,m=f/(z-s);
    const q=(a:number,y:number)=>p(x+a,y,z);
    const stride=ride.reduced?.13:Math.sin(doorScene*46)*.35;
    for(const n of [-1,1])seg([q(n*.08,1.00),q(n*stride*.55,.63),q(n*stride,.17)],'#323d51',Math.max(1,m*.16));
    seg([q(0,.93),q(.04,1.54)],'#268a85',Math.max(1,m*.40));
    seg([q(.18,1.48),q(.35,1.22),q(.45,1.32)],'#268a85',Math.max(1,m*.12));
    dot(q(.44,1.32),m*.075,'#ecc3a7');dot(q(.03,1.70),m*.15,'#ecc3a7');
    seg([q(-.16,1.45),q(-.28,1.18),q(-.25,.99)],'#e9bb58',Math.max(1,m*.125));
    poly([q(-.43,1.02),q(-.12,1.03),q(-.14,.66),q(-.39,.65)],'#edbe62');
  }
  if(rain){
    // Passing ponchos stay in the cycle lanes; the crossing rider still blocks the rail.
    for(let i=0;i<3;i++){
      const shift=ride.reduced?0:t*(i===1?2:3.6), d=8+((i*19+shift)%52);
      bike(s+d,i===1?-7.05:7.01,i===1?-1:1,false,false,['#efcb45','#d26d86','#94cdca'][i]);
    }
  }
  if(rider&&rider.at-s>3&&rider.at-s<61){
    const {at,x,side,kind}=rider,m=f/(at-s), photo=kind==='photo';
    let head:number[];
    if(photo){
      const q=(a:number,y:number)=>p(x+side*a,y,at);
      head=q(0,1.67);
      const stance=rider.clearing?.24+Math.sin(t*12)*.13:.18;
      for(const n of [-1,1])seg([q(n*.075,.91),q(n*.14,.48),q(n*stance,.07)],'#333d4c',Math.max(1,m*.17));
      // Pip's teal coat, wool beret and red scarf read even before the camera flash.
      poly([q(-.20,1.48),q(.22,1.50),q(.28,.84),q(-.21,.82)],'#227c77');
      seg([q(-.17,1.44),q(-.24,1.09),q(-.25,1.37)],'#429e92',Math.max(1,m*.12));
      seg([q(.19,1.44),q(.34,1.27),q(rider.posing?.50:.27,rider.posing?1.70:1.43)],'#429e92',Math.max(1,m*.12));
      dot(q(rider.posing?.50:.27,rider.posing?1.70:1.44),m*.072,'#edc5a6');
      dot(head,m*.15,'#edc5a6');
      seg([q(-.16,1.75),q(-.10,1.82),q(.15,1.83),q(.22,1.78)],'#e2ad50',Math.max(.85,m*.13));
      seg([q(.025,1.86),q(.045,1.91)],'#e2ad50',Math.max(.8,m*.045));
      seg([q(-.14,1.52),q(.13,1.49),q(.23,1.38),q(.30,1.23)],'#e07960',Math.max(.9,m*.092));
      seg([q(.10,1.46),q(-.16,1.15)],'#514443',Math.max(.7,m*.035));
      const lens=q(-.22,1.40);rect(lens[0]-.18*m,lens[1]-.105*m,.36*m,.21*m,'#23323b');
      rect(lens[0]-.18*m,lens[1]-.105*m,.36*m,.042*m,'#dfcabb');dot(lens,m*.091,'#a8b7c4');dot(lens,m*.051,'#3a5264');
      if(rider.photoFlash&&!ride.reduced)dot(lens,m*.23,'#fff0ba');
    }else head=bike(at,x,side,kind==='bakfiets',rider.blocking,'#f3d058');
    if(rider.blocking){
      const gap=Math.min(38,Math.max(7,m*(kind==='bakfiets'?1.24:.91))),yy=head[1]-Math.min(18,Math.max(4,m*.28));
      seg([[head[0]-gap,yy+6],[head[0]-gap,yy],[head[0]-gap+5,yy]],'#ffcd7d',1.5);
      seg([[head[0]+gap,yy+6],[head[0]+gap,yy],[head[0]+gap-5,yy]],'#ffcd7d',1.5);
    }
  }
  if(rivals&&rivals.length){
    const nearPlane=s+1.8, maxView=s+175, tramLen=13.5;
    const visible=rivals
      .filter(r=>r.s>nearPlane&&r.s-tramLen<maxView)
      // Draw outermost left tracks first (lane 3 -> 2 -> 1) so nearer tracks naturally occlude farther ones.
      .sort((a,b)=>b.lane-a.lane||b.s-a.s);
    const rivalTags:{left:number;top:number;width:number;height:number}[]=[];
    for(const r of visible){
      const lane=Math.max(1,Math.min(3,r.lane));
      const cx=-lane*TRACK_SPACING, xL=cx-1.08, xR=cx+1.08;
      const zFront=r.s, zRear=r.s-tramLen;
      const zNear=Math.max(nearPlane,zRear), zFar=Math.min(maxView,zFront);
      if(zFar<=zNear+.1)continue;
      g.save();
      if(r.dnf)g.globalAlpha=.46;
      // Undercarriage shadow and roof
      ground(xL-.14,xR+.14,zNear,zFar,'#1521265c',.03);
      ground(xL+.06,xR-.06,zNear,zFar,'#4c626b',3.22);
      // Right side wall facing the player's cab
      wall(xR,zNear,zFar,.28,1.12,'#dce4e2');
      wall(xR,zNear,zFar,1.12,1.48,r.color);
      wall(xR,zNear,zFar,1.48,3.16,'#e8eeec');
      wall(xR,zNear,zFar,3.12,3.24,'#2d4652');
      // Side windows along the tram body
      for(let segIdx=0;segIdx<3;segIdx++){
        const wa=Math.max(zNear,zRear+1.1+segIdx*4.0), wb=Math.min(zFar,zRear+4.3+segIdx*4.0);
        if(wb>wa+.12){
          wall(xR+.015,wa,wb,1.58,2.54,r.doors?'#4a5d54':'#223540');
          if(r.doors)wall(xR+.02,wa,wb,1.62,2.46,'#f4d08c38');
        }
      }
      // Pantograph connecting roof to the parallel overhead wire at y = 5.25
      const zPanto=zRear+tramLen*.55;
      if(zPanto>nearPlane+.4&&zPanto<s+125){
        const mp=f/(zPanto-s), base=p(cx,3.24,zPanto), knee=p(cx,4.28,zPanto-1.1), top=p(cx,5.25,zPanto);
        const shoeL=p(cx-.58,5.25,zPanto), shoeR=p(cx+.58,5.25,zPanto);
        seg([base,knee,top],'#2f3e46',Math.max(1,mp*.07));
        seg([shoeL,shoeR],'#2a3840',Math.max(1.2,mp*.085));
      }
      // Rear face when the rival has pulled fully ahead of the windshield
      if(zRear>=nearPlane){
        const mr=f/(zRear-s);
        face(xL,xR,zRear,.28,1.12,'#cbd6d5');
        face(xL,xR,zRear,1.12,1.48,r.color);
        face(xL,xR,zRear,1.48,3.22,'#dde6e4');
        face(xL+.16,xR-.16,zRear,1.58,2.52,'#1e313b');
        face(xL+.36,xR-.36,zRear,2.66,2.98,'#15252e');
        if(mr>4)face(xL+.48,xR-.48,zRear,2.76,2.88,r.color);
        // Tail / brake / door-open lamps
        const lampColor=r.braking?'#ff4f47':r.doors?'#f5be58':'#a93c3d';
        const lampGlow=r.braking||r.doors;
        for(const lx of [xL+.24,xR-.24]){
          const lp=p(lx,.88,zRear);
          if(lampGlow){g.shadowBlur=Math.min(12,mr*.35);g.shadowColor=lampColor;}
          dot(lp,Math.max(1.4,mr*.105),lampColor);
          g.shadowBlur=0;
        }
      }
      // Floating nameplate + live distance/state badge
      const tagZ=zRear>=nearPlane?zRear:Math.max(nearPlane+1.1,(zNear+zFar)*.5);
      if(tagZ-s>1.8&&tagZ-s<160){
        const anchor=p(cx,3.82,tagZ);
        const font=xxl?13:11;
        const delta=Math.round(r.s-s);
        const suffix=r.finished?'FIN':r.dnf?'DNF':r.doors?'DOORS':delta>0?`+${delta}m`:`${delta}m`;
        const label=`${r.name} · ${suffix}`;
        g.font=`700 ${font}px sans-serif`;
        const textW=Math.ceil(g.measureText(label).width);
        const boxW=textW+20, boxH=font+8;
        let left=Math.max(8,Math.min(w-boxW-8,anchor[0]-boxW/2));
        let top=Math.max(38,Math.min(h*.72,anchor[1]-boxH-4));
        for(const prev of rivalTags){
          if(left+boxW+4>prev.left&&left<prev.left+prev.width+4&&top+boxH+4>prev.top&&top<prev.top+prev.height+4){
            top=Math.max(38,prev.top-boxH-4);
          }
        }
        rivalTags.push({left,top,width:boxW,height:boxH});
        rect(left-1,top-1,boxW+2,boxH+2,r.color);
        rect(left,top,boxW,boxH,'#13242de8');
        dot([left+8,top+boxH/2],3.5,r.color);
        g.fillStyle='#f4f8f7';g.textAlign='left';g.textBaseline='middle';
        g.fillText(label,left+15,top+boxH/2+.5);
      }
      g.restore();
    }
  }
  const pivot=[w*.70,h*.926], reach=Math.min(h*.72,w*.68), stepTime=wiper===2?1.08:2.55;
  const sweep=ride.reduced?.85:Math.min(1,(t%stepTime)/(wiper===2?.85:1.36));
  const bladeAngle=-.56-1.7*Math.sin(Math.PI*sweep), maxArc=wiper===2?-2.26:-2.09;
  const tip=(angle:number,scale:number)=>[pivot[0]+Math.cos(angle)*reach*scale,pivot[1]+Math.sin(angle)*reach*scale];
  if(rain){
    // Wipers clear a real arc on the glass; the fast setting sweeps more often.
    g.save();
    if(wiper){
      const cleaned=ride.reduced||sweep>.5?maxArc:Math.max(maxArc,bladeAngle);
      g.beginPath();g.rect(0,0,w,h);g.moveTo(pivot[0],pivot[1]);g.arc(pivot[0],pivot[1],reach,cleaned,-.56);g.closePath();g.clip('evenodd');
    }
    const time=ride.reduced?0:t;
    for(let i=0;i<78;i++){
      const xx=((i*.618033%1)*(w+38)+time*(73+i%6*11))%(w+38)-19,yy=((i*.414%1)*h+time*(27+i%7*3))%h;
      seg([[xx,yy],[xx+13+i%7,yy+4+i%6]],i%4===0?'#d6e7efaa':'#c4d7df65',.85);
    }
    g.fillStyle='#b7ced036';g.fillRect(0,0,w,h*.92);g.restore();
    if(wiper){seg([pivot,tip(bladeAngle,.82)],'#263238',2.7);seg([tip(bladeAngle,.43),tip(bladeAngle,1)],'#25323b',3.8);}
  }
  // Cab: interior silhouette frames the moving street without obscuring the stop marker.
  const bottom=h*.94;
  poly([[0,0],[w,0],[w,h*.057],[w*.8,h*.027],[w*.2,h*.027],[0,h*.058]],'#1f2f38');
  poly([[0,0],[w*.034,0],[w*.065,bottom],[0,h]],'#2c3f47');poly([[w,0],[w*.966,0],[w*.935,bottom],[w,h]],'#2c3f47');
  poly([[w*.023,h*.031],[w*.035,h*.033],[w*.067,bottom],[w*.056,bottom]],'#4e5e61');poly([[w*.977,h*.031],[w*.965,h*.033],[w*.933,bottom],[w*.944,bottom]],'#4e5e61');
  g.fillStyle=grad(h*.867,h,'#48585d','#182832');g.beginPath();g.moveTo(0,h*.895);g.lineTo(w*.21,h*.922);g.quadraticCurveTo(w*.5,h*.884,w*.79,h*.922);g.lineTo(w,h*.895);g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.fill();
  if(!rain||!wiper){seg([[w*.75,h*.928],[w*.88,h*.65]],'#2b373dcc',2.1);seg([[w*.856,h*.697],[w*.899,h*.578]],'#273238cc',3);}
  for(let i=0;i<5;i++){g.beginPath();g.arc(w*(.13+i*.018),h*.961,Math.max(1.3,w*.0027),0,7);g.fillStyle=i===1?'#cba257':i===0?'#78b9a5':'#31454f';g.fill();}
  rect(w*.438,h*.936,w*.124,h*.045,'#14272e');rect(w*.449,h*.945,w*.1,h*.024,'#527e76');
  g.fillStyle='#25465712';g.fillRect(0,0,w,h*.92);
}
