// A stylised Cuypers facade, drawn as part of the street rather than a HUD badge.
// Reference: Rijksmuseum, The building (official exterior photograph).
type Project=(x:number,y:number,z:number)=>number[];
type Fill=(points:number[][],color:string)=>void;
export function drawRijksmuseum(g:CanvasRenderingContext2D,p:Project,poly:Fill,z:number,side:1|-1=-1){
  const brick='#984f40', warm='#aa5d49', shaded='#713e39', stone='#e4bf90', lime='#f0d2a5';
  const slate='#354551', ridge='#71828a', glass='#324956', dark='#253437', amber='#cda271';
  const q=(x:number,y:number,depth=0)=>p(x+side*26,y,z+.20*x+depth);
  const shape=(points:number[][],color:string)=>poly(points.map(([x,y,d=0])=>q(x,y,d)),color);
  const box=(a:number,b:number,lo:number,hi:number,c:string)=>shape([[a,lo],[b,lo],[b,hi],[a,hi]],c);
  const arch=(x:number,lo:number,spring:number,r:number,c:string)=>{
    const pts=[[x-r,lo],[x+r,lo]];
    for(let i=0;i<=10;i++){const a=Math.PI*i/10;pts.push([x+r*Math.cos(a),spring+r*Math.sin(a)]);}
    shape(pts,c);
  };
  const window=(x:number,y:number,r:number,tall:number)=>{
    arch(x,y,y+tall-r,r,stone);
    arch(x,y+.12,y+tall-r,r*.78,glass);
    box(x-.042,x+.042,y+.12,y+tall-.26,stone);
    box(x-r,x+r,y-.14,y+.05,stone);
  };
  // Pitched wing roofs, recessed side wall and continuous masonry base.
  shape([[18,0],[18,9.5],[18,9.5,7],[18,0,7]],shaded);
  shape([[18,9.5],[18,9.5,7],[16.4,12.1,4.6],[16.4,12.1,2.5]],slate);
  for(const side of [-1,1]){
    const a=side===-1?-18:6.5,b=side===-1?-6.5:18;
    box(a,b,0,9.5,brick);
    shape([[a,9.4],[b,9.4],[b-.8,12.1,2],[a+.8,12.1,2]],slate);
    for(let j=0;j<4;j++){
      const x=a+1.53+j*2.78;
      for(const y of [1.1,3.75,6.25])window(x,y,.61,y>6?2.43:1.8);
      shape([[x-.58,9.35],[x+.58,9.35],[x+.58,10.17],[x,10.84],[x-.58,10.17]],warm);
      window(x,9.51,.28,.93);
    }
    for(const y of [.39,3.25,5.88,9.03,9.35])box(a,b,y,y+.15,stone);
  }
  // Stepped centre gable and the three arches of the passage.
  box(-4.5,4.5,0,10.1,warm);
  shape([[-4.6,10],[-4.6,10.9],[-3.1,10.9],[-3.1,11.65],[-1.7,11.65],[-1.7,12.5],[1.7,12.5],[1.7,11.65],[3.1,11.65],[3.1,10.9],[4.6,10.9],[4.6,10]],stone);
  shape([[-4.17,10.08],[-4.17,10.55],[-2.7,10.55],[-2.7,11.28],[-1.31,11.28],[-1.31,12.10],[1.31,12.10],[1.31,11.28],[2.7,11.28],[2.7,10.55],[4.17,10.55],[4.17,10.08]],brick);
  for(const x of [-2.78,0,2.78]){
    arch(x,0,2.37,1.26,lime);arch(x,0,2.38,1.0,dark);
    arch(x,.08,1.82,.71,'#495255');arch(x,0,1.77,.54,'#737264');
    for(const y of [4.37,6.4,8.36])window(x,y,.71,1.57);
  }
  for(const y of [3.87,6.08,8.03,9.91])box(-4.5,4.5,y,y+.12,stone);
  box(-2.7,2.7,3.91,4.34,'#503734');
  const text=q(0,4.13),left=q(-2.56,4.13),right=q(2.56,4.13),height=q(0,4.56);
  const px=text[1]-height[1];
  if(px>2.1){
    g.save();g.translate(text[0],text[1]);g.rotate(Math.atan2(right[1]-left[1],right[0]-left[0]));
    g.font=`700 ${Math.max(3,px*.95)}px sans-serif`;g.textBaseline='middle';g.textAlign='center';g.fillStyle=lime;
    g.fillText('RIJKSMUSEUM',0,0,Math.max(1,right[0]-left[0]));g.restore();
  }
  // The two slate-roofed towers frame the passage and break the roofline.
  for(const x of [-6.5,6.5]){
    const a=x-2.38,b=x+2.38;
    box(a,b,0,12.6,x<0?warm:brick);
    for(const y of [.39,3.25,5.88,9.03,12.3,12.62])box(a,b,y,y+.20,stone);
    for(const y of [1.02,3.64,6.28,9.25])window(x,y,y>=9?.91:.69,y>=9?2.65:2.0);
    for(const edge of [a,b-.43])for(let i=0;i<11;i++)box(edge,edge+.43,.49+i*1.07,.68+i*1.07,stone);
    shape([[a-.35,12.8],[b+.35,12.8],[b-.55,15.07],[x,17.25],[a+.55,15.07]],slate);
    shape([[x,12.8],[b+.35,12.8],[b-.55,15.07],[x,17.25]],'#475965');
    shape([[a-.35,12.8],[a+.55,15.07],[x,17.25],[a+.76,15.02],[a-.11,12.8]],ridge);
    box(a-.18,b+.18,12.69,12.84,ridge);
    shape([[x-.065,17.12],[x+.07,17.12],[x+.07,18.05],[x-.065,18.05]],amber);
    shape([[x,18.17],[x+.17,17.98],[x,17.83],[x-.17,17.98]],lime);
  }
}
