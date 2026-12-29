/**
 * Le titre « Les Gaulois », case par case : de l'acier froid que le métal en fusion conquiert depuis les deux bords.
 * Maquette « grandes scènes » validée par le pilote le 29 décembre 2026 (docs/design/50 et 51).
 */
export const creerTitre=(c)=>{
const x=c.getContext('2d'),rn=i=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s)},bo=(v,a=0,b=1)=>v<a?a:v>b?b:v,li=(a,b,v)=>{const t=bo((v-a)/(b-a));return t*t*(3-2*t)};
const D=7,MH=30;let W=0,HT=0,im,d,px=[],L=[],t=0,parts=[],pret=false,deux=null;
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)],CH=['#fffbe6','#fff1a8','#ffd23f','#ff9a2e','#f0522a','#b3202a'].map(rgb),mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const chaud=h=>{const q=bo(1-h)*(CH.length-1),i=Math.min(CH.length-2,q|0);return mix(CH[i],CH[i+1],q-i)};
const batir=()=>{const d2=innerWidth<760;if(pret&&d2===deux)return;deux=d2;const li1=d2?['Les','Gaulois']:['Les Gaulois'],FS=80,o=document.createElement('canvas'),g=o.getContext('2d',{willReadFrequently:true}),F=`700 ${FS}px "GAL Pixels"`;g.font=F;const lw=li1.map(s=>g.measureText(s).width),ES=20;W=Math.ceil(Math.max(...lw))+2*ES;HT=MH+li1.length*62+D+18;o.width=W;o.height=HT;g.font=F;g.textBaseline='alphabetic';
 const cle=new Int32Array(W*HT).fill(-1),let_=new Int16Array(W*HT).fill(-1);L=[];let n=0;li1.forEach((s,r)=>{let X=(W-lw[r])/2;const y=MH+56+r*62;for(const ch of s){const w=g.measureText(ch).width;if(ch!=' '){g.clearRect(0,0,W,HT);g.fillStyle='#fff';g.fillText(ch,X,y);const im=g.getImageData(0,0,W,HT).data;let a=1e9,b=0,h=1e9,q=0;for(let i=0;i<W*HT;i++)if(im[i*4+3]>127){let_[i]=n;const cx=i%W,cy=i/W|0;a=Math.min(a,cx);b=Math.max(b,cx);h=Math.min(h,cy);q=Math.max(q,cy)}L.push({x0:a,x1:b,y0:h,y1:q,cx:(a+b)/2,cy:(h+q)/2});n++}X+=w}});
 px=[];for(let i=0;i<W*HT;i++){const l=let_[i],X=i%W,Y=i/W|0;if(l>=0){cle[i]=px.length;const bord=let_[i-W]<0?1:let_[i-1]<0?2:let_[i+W]<0?3:0;px.push({X,Y,l,f:0,b:bord,r:rn(i),src:-1})}}
 const nb=px.length;for(let k=0;k<nb;k++)px[k].src=k;for(let k=0;k<nb;k++){const p=px[k];for(let e=1;e<=D;e++){const j=(p.Y+e)*W+p.X;if(let_[j]>=0||cle[j]>=0)break;cle[j]=px.length;px.push({X:p.X,Y:p.Y+e,l:p.l,f:e,b:0,r:p.r,src:k})}}
 const pleins=px.length;for(let k=0;k<pleins;k++){const p=px[k];for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0],[0,2],[0,-2],[1,1],[-1,1],[1,-1],[-1,-1]]){const j=(p.Y+b)*W+p.X+a;if(cle[j]===-1){cle[j]=-2;px.push({X:p.X+a,Y:p.Y+b,l:p.l,f:99,b:0,r:p.r,src:k<nb?k:p.src})}}}
 // La conquête part de deux points et contourne les vides
 const cx=[W*.12,W*.9],cy=HT*.6;for(let k=0;k<px.length;k++){const p=px[k];if(p.f)continue;const dist=Math.min(Math.hypot(p.X-cx[0],p.Y-cy),Math.hypot(p.X-cx[1],p.Y-cy)*1.15);p.t=.95+dist/W*4.4+(Math.sin(p.X*.21)+Math.sin(p.Y*.27+p.X*.07))*.1+rn((p.X>>2)*7+(p.Y>>2)*131)*.24}
 c.width=W;c.height=HT;im=new ImageData(W,HT);d=im.data;pret=true;c.style.setProperty('--ratio',W/HT)};
const face=(p)=>{const L0=L[p.l],u=(p.Y-L0.y0)/(L0.y1-L0.y0||1);if(p.b==1||p.b==2)return[255,255,255];return u<.5?[255,255,255]:p.b==3?[196,208,240]:[232,238,255]};
const flanc=e=>e<=2?[232,38,62]:e<=5?[178,18,42]:[116,8,28];
const poser=(X,Y,C,a=255)=>{X=Math.round(X);Y=Math.round(Y);if(X<0||Y<0||X>=W||Y>=HT)return;const i=(Y*W+X)*4;d[i]=C[0];d[i+1]=C[1];d[i+2]=C[2];d[i+3]=a};
const NOIR=[6,11,32],AC=[[126,140,178],[74,86,124],[52,61,96]],AF=[[34,40,68],[24,28,52],[16,19,38]];
const jet=(X,Y,n,v,o={})=>{for(let i=0;i<n;i++){const a=(o.a??0)+(Math.random()-.5)*(o.o??6.28),s=v*(.3+Math.random());parts.push({x:X,y:Y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-(o.h||0),t:0,d:(o.d||.7)*(.5+Math.random()),g:o.g??90,s:Math.random()<.4?2:1})}};
const dessiner=()=>{d.fill(0);const reflet=((t-5.6)%6.5)*W/1.1;
 for(let k=px.length-1;k>=0;k--){const p=px[k],s=px[p.src],Lt=L[p.l],q=t-s.t,h=(s.Y-Lt.y0)/(Lt.y1-Lt.y0+1);let C,a=255,Y=p.Y;
  if(q<0){// L'acier froid, qui rougit à l'approche du front
   a=255*li(0,.4,t-.04*p.l);const v=li(-.34,0,q);C=p.f==99?NOIR:p.f?mix(AF[p.f<3?0:p.f<6?1:2],[150,34,18],v*.8):mix(p.b==1||p.b==2?[176,190,226]:mix(AC[0],AC[2],h),[216,62,24],v);if(!p.f&&p.b!=1&&s.r<.045)C=mix(C,[24,28,52],.4)}
  else{// Le métal en fusion : il déborde, ondule, puis refroidit de haut en bas
   const ch=1-li(.42+h*.3+s.r*.12,1.55+h*.5+s.r*.35,q),on=.5+.5*Math.sin(s.X*.22+s.Y*.3-t*6)*Math.sin(s.X*.09-s.Y*.17+t*4);
   if(p.f==99)C=mix(NOIR,[140,40,18],ch*.85);else if(p.f)C=mix(flanc(p.f),chaud(.18+ch*.5*on),Math.min(1,ch*1.3));else{const m=q<.09?[255,255,244]:chaud(Math.min(1,ch*(.7+.38*on)));C=mix(face(p),m,Math.min(1,ch*1.8));if(q<.12)Y=p.Y-1;if(q<.05&&s.r<.06)jet(p.X,p.Y,1,34,{h:26,g:90,d:.7})}
   if(p.f==7&&ch>.55&&s.r<.012&&Math.random()<.05)parts.push({x:p.X,y:p.Y,vx:0,vy:2,t:0,d:.8,g:90,s:2})}
  if(coup<1.1&&q>=0){const w=coup/.75*W*.75-Math.abs(s.X-W/2);if(w>0&&w<46){const z=1-w/46;C=p.f==99?mix(C,[140,40,18],z):p.f?mix(C,chaud(.5),z*.9):mix(C,chaud(.35+z*.65),Math.min(1,z*1.5));Y-=Math.round(Math.sin(z*Math.PI)*4)}}
  if(p.f==0&&t>5.6){const u=p.X+p.Y*.7-reflet;if(u>-9&&u<9)C=Math.abs(u)<4?[255,226,122]:mix(C,[255,226,122],.55)}
  poser(p.X,Y,C,a)}
 x.putImageData(im,0,0);x.globalCompositeOperation='lighter';
 // Deux coulées versent le métal, là où part la conquête
 for(const[i,X]of[[0,W*.12],[1,W*.9]]){let l=L[0];for(const o of L)if(Math.abs(o.cx-X)<Math.abs(l.cx-X))l=o;const t0=.4+i*.12,u=t-t0,fin=Math.max(0,(t-t0-1.5)*300),yb=l.cy+4;if(u<0||fin>yb)continue;const yt=Math.min(yb,u*230),X0=l.cx;for(const[w,k,al]of[[19,'#ff5a1f',.24],[10,'#ff9a2e',.6],[6,'#ffe27a',1],[3,'#ffffff',1]]){x.globalAlpha=al;x.fillStyle=k;for(let y=fin;y<yt;y+=2)x.fillRect(Math.round(X0-w/2+Math.sin(y*.13+t*22+i)*1.1),y,w,2)}if(yt>=yb){const g=x.createRadialGradient(X0,yb,0,X0,yb,26);g.addColorStop(0,'#fff6d8');g.addColorStop(.3,'#ffb42e90');g.addColorStop(1,'#ff5a1f00');x.globalAlpha=.8;x.fillStyle=g;x.fillRect(X0-26,yb-26,52,52);if(Math.random()<.8)jet(X0,yb,2,62,{a:-1.57,o:2.6,g:170,d:.7})}}
 if(t>2.5&&Math.random()<.14){const l=L[Math.random()*L.length|0];parts.push({x:l.x0+Math.random()*(l.x1-l.x0),y:l.y0,vx:(Math.random()-.5)*6,vy:-9-Math.random()*9,t:0,d:1.3,g:-4,s:1})}
 if(parts.length>420)parts=parts.slice(-420);parts=parts.filter(p=>(p.t+=pas)<p.d);for(const p of parts){const u=p.t/p.d;x.globalAlpha=1-u;x.fillStyle=u<.25?'#fffbe6':u<.55?'#ffd23f':u<.8?'#ff8a2c':'#e0402a';x.fillRect(Math.round(p.x+p.vx*p.t),Math.round(p.y+p.vy*p.t+p.g*p.t*p.t/2),p.s,p.s)}
 x.globalAlpha=1;x.globalCompositeOperation='source-over'};
let pas=0,coup=9;return{frapper:()=>{coup=0},finir:()=>{if(!pret)batir();if(!pret)return;t=5.55;pas=0;parts=[];dessiner()},image:e=>{batir();pas=e;t+=e;coup+=e;if(t>15){t=0;parts=[]}dessiner()},taille:()=>{if(pret&&innerWidth<760!==deux){batir();dessiner()}},preparer:()=>batir()}};
