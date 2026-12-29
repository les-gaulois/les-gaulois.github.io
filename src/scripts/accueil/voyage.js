/**
 * Les scènes de plein écran de « Tout OpenFront, vu par le clan » et le mât de « Plus on est de Gaulois », dans les paysages du
 * jeu. Maquette validée par le pilote le 29 décembre 2026. Les chiffres et les Gaulois arrivent dans `D`, calculés par la page à la
 * construction (`donneesDuVoyage`, src/lib/accueil-voyage.ts) : rien n'est écrit ici.
 */
import * as G from "../../lib/jeu/gestes-armes";
import { TENUE_DE_DEPART, casesDuGaulois } from "../../lib/gaulois";

export function creerVoyage(D, outils, FONDS) {
const {passant,lueur,rayons,gerbe,anneau,ombre,rn,bo,li,mi}=outils,PI=Math.PI,R=Math.round,S=Math.sin,nf=(n,d=0)=>n.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const EQ=D.equipe.length?D.equipe:[TENUE_DE_DEPART],HT=D.heures,HM=Math.max(1,...HT),ECARTS=D.ecarts,EMAX=Math.max(1,...ECARTS.map(e=>Math.abs(e[1]))),RE=D.records,UT=D.utiles,GROUPES=D.groupes;
// Un Gaulois, dessiné une fois, avec une case de marge
const PLANCHES=new Map,sprite=t=>{const cle=JSON.stringify(t??null);if(!PLANCHES.has(cle)){const c=document.createElement('canvas');c.width=50;c.height=65;const x=c.getContext('2d');casesDuGaulois(t??TENUE_DE_DEPART).forEach((v,i)=>{if(v){x.fillStyle=v;x.fillRect(1+i%48,1+(i/48|0),1,1)}});PLANCHES.set(cle,c)}return PLANCHES.get(cle)};
const nous=(x,n,X,by,k=2,o={})=>{const s=sprite(n);x.save();x.translate(R(X),R(by));if(o.r)x.rotate(o.r);x.scale(o.m?-1:1,o.sy??1);x.drawImage(s,0,0,50,65,-R(25*k),-R(65*k),50*k,65*k);x.restore()};
const pas=(x,n,X,by,k,p,o={})=>{const s=sprite(n),h=R(Math.abs(Math.sin(p*PI))*2)*k,a=Math.sin(p*PI)>0;x.save();x.translate(R(X),R(by));if(o.m)x.scale(-1,1);if(o.r)x.rotate(o.r);x.drawImage(s,0,0,50,51,-25*k,-65*k-h,50*k,51*k);x.drawImage(s,0,51,24,14,(-25+(a?1:-1))*k,-14*k-(a?3*k:0),24*k,14*k);x.drawImage(s,24,51,26,14,(-1+(a?-1:1))*k,-14*k-(a?0:3*k),26*k,14*k);x.restore()};
const T=(x,s,X,Y,t,c='#fff',al='left',o=1)=>{x.font=`700 ${R(t)}px "GAL Pixels"`;x.letterSpacing='.02px';x.textAlign=al;x.textBaseline='alphabetic';x.lineJoin='round';if(o){x.strokeStyle='#070d24';x.lineWidth=Math.max(3,t*.18);x.strokeText(s,X,Y)}x.fillStyle=c;x.fillText(s,X,Y)};
const f3=(x,X,Y,h,t,k=1)=>{for(let i=0;i<14;i++){const u=(t*(1.1+rn(i))+rn(i+4))%1,z=(1-u)*9*k;x.globalAlpha=1-u*.6;x.fillStyle=u<.25?'#fff1a8':u<.5?'#ffcb3a':u<.75?'#ff8a2c':'#e0402a';x.fillRect(R((X+(rn(i+7)-.5)*18*k*(1-u*.6)+Math.sin(t*7+i)*2*k)/3)*3,R((Y-u*h)/3)*3,R(z/3)*3+3,R(z/3)*3+3)}x.globalAlpha=1};
// Un vrai paysage du jeu, animé, agrandi en gros carrés
const pay={},paysage=(x,W,H,t,i,nuit)=>{const o=pay[i]||={c:document.createElement('canvas'),a:-9},e=Math.max(2,R(Math.min(W/640,H/360)));if(o.W!=W||o.H!=H){o.W=W;o.H=H;o.c.width=Math.ceil(W/e);o.c.height=Math.ceil(H/e);FONDS[i].monter({largeur:o.c.width,hauteur:o.c.height,sombre:!!nuit,echelle:e});o.a=-9}if(Math.abs(t-o.a)>.07){o.a=t;FONDS[i].dessiner(o.c.getContext('2d'),4e4+t*1000,{x:0,y:0})}x.imageSmoothingEnabled=false;x.drawImage(o.c,0,0,o.c.width*e,o.c.height*e)};
const br=(x,c,...r)=>{x.fillStyle=c;for(let i=0;i<r.length;i+=4)x.fillRect(R(r[i]),R(r[i+1]),R(r[i+2]),R(r[i+3]))};
const pierre=(x,X,Y,w,h,c=['#c9cfe2','#9aa3c0','#6d7698','#3c4468'],g=22)=>{br(x,c[1],X,Y,w,h);x.save();x.beginPath();x.rect(R(X),R(Y),R(w),R(h));x.clip();for(let j=0,y=Y;y<Y+h;j++,y+=g){br(x,c[2],X,y+g-3,w,3);for(let k=-1;k<w/(g*2)+1;k++)br(x,c[2],X+k*g*2+(j%2?g:0),y,3,g)}br(x,c[0],X,Y,Math.max(3,w*.07),h);br(x,c[2],X+w*.86,Y,w*.14,h);x.restore();br(x,c[0],X-4,Y-6,w+8,9);br(x,c[3],X-4,Y+3,w+8,3)};
const petit=(W,H)=>W<H,u0=(W,H)=>petit(W,H)?Math.min(.62,W/620):Math.min(W/1440,H/810);
const drap=(x,X,Y,w,h,t,c,s,sens=1)=>{for(let i=0;i<w;i+=4){const u=i/w,o=S(u*6-t*5)*h*.09*u;br(x,c,X+sens*i-(sens<0?4:0),Y+o,5,h);x.fillStyle=`rgba(255,255,255,${.16*Math.max(0,Math.cos(u*6-t*5))})`;x.fillRect(R(X+sens*i-(sens<0?4:0)),R(Y+o),5,R(h))}T(x,s,X+sens*w*.5,Y+h*.7+S(3-t*5)*h*.05,Math.min(h*.62,w*.27),'#fff','center')};

// Quand jouer : une tour par heure ; la molette fait passer les heures, et le Gaulois grimpe de l'heure la plus calme à la plus jouée
const HB=HT.indexOf(Math.min(...HT)),HX=HT.indexOf(HM),HN=(HX-HB+24)%24;const quand=(x,W,H,t,av)=>{paysage(x,W,H,t,10);const q0=(av??0)*HN,h=(HB+Math.min(q0,HN)+.0001)%24,j=S((h-6)/24*2*PI),n=bo(-j*1.9+.35),u=u0(W,H),au=Math.max(0,1-Math.abs(j)/.4);
 x.globalCompositeOperation='multiply';x.globalAlpha=n;x.fillStyle='#25327c';x.fillRect(0,0,W,H);x.globalAlpha=au*.8;const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#8f7bd8');g.addColorStop(.6,'#ffb27a');g.addColorStop(1,'#ffd9b0');x.fillStyle=g;x.fillRect(0,0,W,H);x.globalCompositeOperation='source-over';
 if(n>.3)for(let i=0;i<90;i++){x.globalAlpha=(n-.3)*(.5+.5*S(t*2+i));br(x,'#fff',rn(i)*W,rn(i+3)*H*.5,i%5?2:4,i%5?2:4)}x.globalAlpha=1;
 for(const[d,c,c2]of[[0,'#ffe27a','#ffb42e'],[12,'#f4f6ff','#8fb0ff']]){const a=((h-6+d)%24)/12;if(a>1)continue;const X=W*(.02+a*.96),Y=H*.62-S(a*PI)*H*.44,r=40*u;lueur(x,X,Y,r*5,c2,.7);x.fillStyle=c;x.beginPath();x.arc(X,Y,r,0,7);x.fill();if(d)for(const[a2,b2,z]of[[-.35,-.2,.22],[.3,.25,.3],[.2,-.4,.14]]){x.fillStyle='#c9d3f2';x.beginPath();x.arc(X+a2*r,Y+b2*r,z*r,0,7);x.fill()}}
 const b=W/24,H1=H*(petit(W,H)?.34:.46),sol=H,by=H*.08,ht=v=>by+v/HM*H1,k=Math.max(1,R(b/26)),hi=Math.floor(h),fr=h-hi,G=Math.max(8,R(b/3));
 HT.forEach((v,i)=>{const X=i*b+1,w=b-3,on=i==hi,hh=ht(v),Y=sol-hh;pierre(x,X,Y,w,hh,on?['#fff1b0','#ffcb3a','#d98a1c','#7a4408']:n>.5?['#7f8cc4','#56639c','#3a4579','#1c2450']:['#eef0f8','#bcc4dc','#8b95b8','#4b5480'],G);for(let q=0;q<3;q++)br(x,on?'#ffcb3a':n>.5?'#56639c':'#bcc4dc',X+q*w*.38,Y-G*.7,w*.24,G*.7);const ro=Math.floor((hh-G*1.5)/(G*1.9));for(let r=0;r<ro;r++)for(let q=0;q<2;q++){const al=n>.35&&rn(i*31+r*7+q)<.35+.65*v/HM;br(x,al?'#ffe27a':on?'#8a4a10':'#2a3465',X+w*(.24+q*.36),Y+G*1.1+r*G*1.9,w*.18,G*.9);if(al&&rn(i+r*3+S(t+i))<.02)br(x,'#fff',X+w*(.24+q*.36),Y+G*1.1+r*G*1.9,w*.18,G*.9)}});
 const ni=(hi+1)%24,sa=bo((fr-.15)/.8),X=(hi+.5+(ni?sa:0))*b,y0=sol-ht(HT[hi])-G*.7,y1=sol-ht(HT[ni])-G*.7,Y=ni?mi(y0,y1,sa)-S(sa*PI)*70*u:y0;if(!ni)x.globalAlpha=1-sa;const kk=Math.max(k,petit(W,H)?1:2)+(petit(W,H)?1:1);if(sa>0&&sa<1&&ni)nous(x,EQ[0],X,Y,kk);else nous(x,EQ[0],X,Y,kk,{sy:1+S(t*3)*.018});x.globalAlpha=1;
 const pp=petit(W,H),ye=mi(sol-ht(HT[hi]),sol-ht(HT[ni]),sa)-G*.7,tx=pp?Math.max(W*.3,Math.min(W*.72,X)):Math.max(W*.16,X-34*kk),ty=pp?Math.min(ye,Y)-65*kk-62*u:Math.max(ye-34*kk,H*.27),al=pp?'center':'right';T(x,hi+' h',tx,ty,120*u,'#ffe27a',al);T(x,HT[hi]+' parties',tx,ty+44*u,38*u,'#fff',al)};

// Nos rivaux : la vraie course des derniers jours, tirée à la corde au-dessus de la boue
const rivaux=(x,W,H,t)=>{paysage(x,W,H,t,12);const u=u0(W,H),P=15,q=plein?ECARTS.length-1:bo((t%P)/(P-3))*(ECARTS.length-1),a=Math.floor(q),vrai=ECARTS[a][1],v=mi(ECARTS[a][1],ECARTS[Math.min(a+1,ECARTS.length-1)][1],q-a),dv=ECARTS[Math.min(a+1,ECARTS.length-1)][1]-ECARTS[a][1],sol=H*.86,k=Math.max(2,R(Math.min(H/215,W/190)));
 
 // Le pré, puis la boue du milieu
 br(x,'#5f8f35',0,sol-H*.05,W,H);br(x,'#79ad45',0,sol-H*.05,W,6);for(let i=0;i<W/14;i++)br(x,i%2?'#4e7a2b':'#8cc152',i*14+rn(i)*9,sol-H*.045+rn(i+3)*H*.18,3,8+rn(i+5)*8);const bw=W*.1;x.fillStyle='#3f2612';x.beginPath();x.ellipse(W/2,sol+H*.02,bw*1.25,H*.045,0,0,7);x.fill();x.fillStyle='#6b4322';x.beginPath();x.ellipse(W/2,sol+H*.018,bw*1.12,H*.036,0,0,7);x.fill();for(let i=0;i<5;i++){const z=(t*.7+rn(i))%1;x.strokeStyle='#8f6236';x.globalAlpha=1-z;x.lineWidth=3;x.beginPath();x.ellipse(W/2+(rn(i+2)-.5)*bw*1.6,sol+H*.02,z*22,z*7,0,0,7);x.stroke()}x.globalAlpha=1;
 const he=t*2.1,ho=Math.pow(Math.max(0,S(he*PI)),2),qui=dv<0?1:-1,cx=W/2-v/EMAX*W*.075+qui*ho*W*.006,y=sol-25*k,e=W*(petit(W,H)?.13:.075),d0=W*(petit(W,H)?.15:.12);
 for(const[s,c,n]of[[-1,'#c8152f','[GAL]'],[1,'#2a55c9','['+D.rival+']']]){const X=s<0?W*.045:W*.955;br(x,'#3a200d',X-6,sol-H*.42,12,H*.42);br(x,'#b98246',X-6,sol-H*.42,4,H*.42);drap(x,X-s*6,sol-H*(petit(W,H)?.31:.41),W*(petit(W,H)?.2:.11),H*.09,t+s,c,n,-s)}
 const nb=petit(W,H)?2:4;x.lineCap='round';for(const[c,l]of[['#3f230c',15*u+4],['#c98f4a',9*u+3],['#f0c98a',3*u+1]]){x.strokeStyle=c;x.lineWidth=l;x.beginPath();for(let i=0;i<=30;i++){const z=i/30,X=cx+(z-.5)*2*(d0+e*nb);x.lineTo(X,y+S(z*20+t*14)*2*u*(1-ho)+Math.abs(z-.5)*8*u)}x.stroke()}
 const L=EQ;for(let i=nb-1;i>=0;i--){const f=.1+ho*.15,gl=qui>0?ho*.05:0,X=cx-d0-i*e;ombre(x,X,sol+6,17*k);nous(x,L[i%L.length],X,sol+6-Math.abs(S(he*PI*2+i))*2*k*.4,k,{r:-(f-gl)+S(t*20+i)*.012});const X2=cx+d0+i*e,s=passant(300+i);ombre(x,X2,sol+6,17*k);x.save();x.translate(R(X2),R(sol+6));x.rotate(f+S(t*20+i+1)*.012);x.scale(-1,1);x.drawImage(s,-24*k,-64*k,48*k,64*k);x.restore()}
 br(x,'#fff',cx-5,y-6,10,14);x.fillStyle='#e01e37';x.beginPath();x.moveTo(cx-14*u-4,y+4);x.lineTo(cx+14*u+4,y+4);x.lineTo(cx+S(t*5)*8*u,y+62*u);x.fill();
 for(let i=0;i<34;i++){const p=(t*(1.1+rn(i))+rn(i+9))%1,sd=i%2?1:-1,X=cx+sd*(d0+e*(i%nb));x.globalAlpha=(1-p)*.8*(.3+ho);br(x,i%3?'#d9c49a':'#fff3d6',X+(rn(i+4)-.5)*20-sd*p*50,sol+4-S(p*PI)*34*u,6+p*12,6+p*12)}for(let i=0;i<8;i++){const p=(t*1.5+rn(i))%1,X=cx-d0-(i%nb)*e;x.globalAlpha=1-p;br(x,'#bfe6ff',X+(i%2?1:-1)*(14*k+p*22),sol-52*k-S(p*PI)*22,5,9)}x.globalAlpha=1;
 const tx=W*.95,ty=petit(W,H)?H*.44:H*.2;T(x,ECARTS[a][0],tx,ty,44*u,'#ffe27a','right');T(x,nf(Math.abs(vrai))+' points',tx,ty+54*u,60*u,'#fff','right');T(x,vrai>=0?'d’avance':'de retard',tx,ty+92*u,34*u,vrai>=0?'#a9f0b4':'#ffb3a0','right')};

// Records : une dalle gravée tombe du ciel, le héros surgit entre les brasiers
const records=(x,W,H,t)=>{paysage(x,W,H,t,11,1);const P=4.6,n=Math.floor(t/P)%RE.length,s=t%P,{nom,valeur:v,mot:m,tenue}=RE[n],p=petit(W,H),u=u0(W,H),k=Math.max(3,R(H/(p?215:135))),X=p?W*.5:W*.27,sol=H*.9,so=li(P-.45,P,s);
 for(let i=0;i<6;i++){const T0=t*.55+i*.37,f=T0%1,z=Math.floor(T0)+i*13,fx=W*(.38+rn(z)*.6),fy=H*(.1+rn(z+1)*.28),c=['#ff5a6c','#ffe27a','#8fd0ff','#ffffff'][z%4];if(f<.25){const w=f/.25;br(x,'#ffe9b0',fx-2,mi(H*.75,fy,w),4,16)}else{const w=(f-.25)/.75,rr=(1-(1-w)**3)*150*u;if(w<.2)lueur(x,fx,fy,200*u,c,.6*(1-w*5));x.globalAlpha=1-w;for(let q=0;q<26;q++){const a=q/26*2*PI,l=rr*(q%2?1:.62);br(x,q%3?c:'#fff',fx+Math.cos(a)*l,fy+S(a)*l+w*w*60*u,5,5)}x.globalAlpha=1}}
 pierre(x,-10,sol,W+20,H-sol+10,['#8792bd','#4f5b8d','#36406d','#161d42'],R(34*u)+8);
 for(const a of p?[.1,.9]:[.07,.48,.93]){const bx=W*a;br(x,'#2b1a10',bx-26*u,sol-74*u,52*u,14*u,bx-6*u,sol-60*u,12*u,60*u,bx-22*u,sol-8*u,44*u,8*u);lueur(x,bx,sol-90*u,240*u,'#ff9a2e',.5+.1*S(t*13+a*9));f3(x,bx,sol-70*u,120*u,t+a*5,2.1*u+.5)}
 const e=1-(1-bo((s-.55)/.4))**3;rayons(x,X,sol-34*k,H*.8,t*2,'#ffb42e',.32*e*(1-so),18);pierre(x,X-24*k,sol-9*k,48*k,9*k,['#fff1b0','#f0bd34','#b87d18','#5e3a0a'],99);
 ombre(x,X,sol-9*k,18*k);nous(x,tenue,X,mi(-90*u,sol-9*k,e)-(s>.95?Math.abs(S(Math.min(PI,(s-.95)*4)))*16*u*k/3:0)+so*H,k);if(s>.95&&s<1.7)gerbe(x,s-.95,X,sol-9*k,{n:44,v:240*u,c:['#fff','#ffe27a','#ff8a2c'],an:-PI/2,ou:3,g:n*9});if(s>.95)anneau(x,s-.95,X,sol-9*k,260*u,'#ffe27a',.6,.3);
 // La dalle, tenue par deux chaînes : elle tombe, rebondit, puis repart
 const dw=p?W*.88:W*.4,dh=(p?.17:.36)*H,dx=p?W*.5:W*.7,b=bo(s/.5),ch=b<1?b*b:1-Math.abs(S(Math.min(PI,(s-.5)*7)))*.05*(s<.95?1:0),dy=mi(-dh*1.4,p?H*.32:H*.3,ch)-so*so*H,sw=S(t*1.4)*.012;x.save();x.translate(dx,dy);x.rotate(sw);for(const c of[-.4,.4])for(let i=0;i<H/22;i++)br(x,i%2?'#c9cfe2':'#7f8ab4',c*dw-(i%2?4:6),-14-i*18,i%2?8:12,16);x.fillStyle='#04081a80';x.fillRect(-dw/2+10,12,dw,dh);pierre(x,-dw/2,0,dw,dh,['#dfe4f3','#8f99bd','#7a84aa','#2c3459'],R(dh/4));const cs=Math.min(dh*.56,dw*(v.length>3?.3:.42));T(x,v,0,dh*.55,cs,'#ffe27a','center');T(x,m,0,dh*.73,Math.min(36*u+6,dw*.075),'#fff','center');T(x,nom,0,dh*.9,Math.min(34*u+4,dw*.07),'#ffd9a0','center');x.restore();
 if(s>.5&&s<.9)for(let i=0;i<20;i++){const w=(s-.5)/.4;x.globalAlpha=1-w;br(x,'#c9cfe2',dx+(rn(i)-.5)*dw*(1+w*.3),dy+dh+w*60*u*rn(i+4),8,8)}x.globalAlpha=1};

// Les plus utiles : trois colonnes sortent du sol, d'autant plus haut que le score
let plein=false;
// Chacun sur sa pile de statères : plus elle est haute, plus il est utile. Vrais chiffres, moyennes sur leurs dernières parties.
const AXE=[['Soutien','#4fd08a'],['Attaque','#ff5b62'],['Économie','#ffcb3a']];
// Une pièce vue par la tranche, puis la pile
const tranche=(x,X,Y,w,e,brille)=>{const p=Math.max(2,R(e/5));br(x,'#5e3a0a',X-w/2,Y-e,w,e);br(x,'#ffcb3a',X-w/2+p,Y-e,w-2*p,e-p);br(x,'#fff1a8',X-w/2+p,Y-e,w-2*p,p);br(x,'#d98a1c',X-w/2+p,Y-2*p,w-2*p,p);for(let q=X-w/2+p*3;q<X+w/2-p*3;q+=p*4)br(x,'#e0a01c',q,Y-e+p,p,e-3*p);if(brille)br(x,'#fffbe0',X-w/2+w*brille,Y-e,p*3,e-p)};
const utiles=(x,W,H,t)=>{paysage(x,W,H,t,13);const p=petit(W,H),u=u0(W,H),L=(p?[1,0,2]:[2,0,1,3]).filter(i=>i<UT.length),n=L.length,pas0=p?W*.325:Math.min(W*.175,H*.37),cx=p?W/2:W-pas0*2-W*.035,sol=H*(p?.69:.7),s=plein?9:t%14,fin=1-li(13.5,14,s),k=Math.max(2,R(H/(p?330:250))),w=pas0*(p?.5:.42),e=Math.max(6,R(H*.0125));
 br(x,'#3d6b2c',0,sol-3,W,H);br(x,'#79ad45',0,sol-3,W,6);
 L.forEach((m,c)=>{const{nom,rang:rg,utilite:ut,axes:V,tenue}=UT[m],X=cx+(c-(n-1)/2)*pas0,N=R((ut-96)*(p?.42:.5)),T0=.15+c*.12,v=li(T0,T0+1.5,s)*fin,q=v*N,plus=Math.floor(q);
  if(!m&&v>=1)rayons(x,X,sol-N*e-26*k,H*.5,t*1.1,'#ffe27a',.35,14);ombre(x,X,sol+2,w*.62);
  // De petites piles au pied, puis la grande
  for(const[d,h]of[[-.64,3],[.66,5],[.44,2]])for(let i=0;i<Math.min(h,plus);i++)tranche(x,X+d*w+(rn(i+m*3+d)-.5)*3,sol+4-i*e*.8,w*.36,e*.8);
  const gl=((t*.5+m*.23)%1.6)*N;for(let i=0;i<plus;i++)tranche(x,X+(rn(i*3+m*17)-.5)*w*.05,sol-i*e,w,e,Math.abs(i-gl)<1.2?.12+.7*rn(i):0);
  if(q>plus)tranche(x,X,sol-plus*e-(1-(q-plus))*H*.12,w,e);
  const Y=sol-plus*e;if(v>.12){nous(x,tenue,X,Y-(v>=1?Math.abs(S(t*3+c))*(m?1.5:4)*k:0)+k,k);const ty=sol-N*e*.42;if(v>=1){T(x,String(ut),X,ty+14*u,Math.min(66*u,w*.62),'#fff','center')}}
  // Sa fiche : ses quatre stats
  const fw=pas0*.93,fx=X-fw/2,fy=sol+H*.022,lh=(H*(p?.955:.945)-fy)/4.1,fs=Math.min(lh*.56,fw*.108,22);x.fillStyle='#0a1230e6';x.fillRect(R(fx),R(fy),R(fw),R(lh*4.1));br(x,m?'#5b6fb5':'#ffcb3a',fx,fy,fw,4);
  T(x,nom.replace(/\.\d+$| FR$/,''),fx+fw*.05,fy+lh*.78,Math.min(fs*1.18,fw*.115),'#fff','left',0);T(x,rg,fx+fw*.95,fy+lh*.78,Math.min(fs*1.18,fw*.115),m?'#b9c4ea':'#ffcb3a','right',0);
  AXE.forEach(([l,co],i)=>{const y=fy+lh*(1.02+i),z=bo((s-1.2-i*.18-c*.1)/.8)*fin,a=V[i];if(a===null)return;T(x,l,fx+fw*.05,y+lh*.55,fs,'#dfe6ff','left',0);T(x,String(R(a)),fx+fw*.95,y+lh*.55,fs*1.08,co,'right',0);br(x,'#26326b',fx+fw*.05,y+lh*.7,fw*.9,Math.max(3,lh*.13));br(x,co,fx+fw*.05,y+lh*.7,fw*.9*Math.min(1,a/210)*z,Math.max(3,lh*.13))})})};

// Plus on est de Gaulois : ils hissent le drapeau du clan ; sa hauteur est leur part de victoires
let haut=0,venus=Array(9).fill(-9),der=0;
const mat=(x,W,H,t,g)=>{const d=Math.min(.1,Math.max(0,t-der));der=t;const but=GROUPES[g],k=Math.max(1.5,Math.min(3,R(H/190*2)/2)),petit=W<700,mx=petit?W*.78:W*.83,sol=H-(petit?112:Math.max(96,H*.13)),top=petit?34:H*.17,Lm=sol-top;const ha=but.taux/100;haut+=(ha-haut)*Math.min(1,d*1.3);const eff=Math.abs(ha-haut)>.012;
 venus.forEach((_,i)=>{const ici=i<but.n;if(ici&&venus[i]<0)venus[i]=t;if(!ici&&venus[i]>0)venus[i]=-9});
 // Le mât, sa graduation
 x.fillStyle='#4a2a12';x.fillRect(mx-7,top-10,14,Lm+10);x.fillStyle='#a8743c';x.fillRect(mx-7,top-10,5,Lm+10);x.fillStyle='#ffcb3a';x.beginPath();x.arc(mx,top-16,11,0,7);x.fill();x.fillStyle='#fff1a8';x.fillRect(mx-6,top-22,4,4);for(let i=1;i<=4;i++){const Y=sol-Lm*i/4;x.fillStyle='#ffffffb0';x.fillRect(mx+7,Y-1,14,3);T(x,i*25+' %',mx+27,Y+6,petit?15:18,'#fff')}x.fillStyle='#3b2210';x.beginPath();x.moveTo(mx-46,sol+8);x.lineTo(mx-22,sol-18);x.lineTo(mx+22,sol-18);x.lineTo(mx+46,sol+8);x.fill();
 // La corde, du groupe au sommet
 const cy=sol-20*k,ex=mx-(petit?48:84),sec=eff?Math.sin(t*16)*2.2:Math.sin(t*2)*.8;x.strokeStyle='#e6c79a';x.lineWidth=4;x.beginPath();x.moveTo(ex-(but.n-1)*(petit?22:46)*Math.min(1,k/2)-20,cy+6+sec);x.lineTo(ex,cy+sec);x.lineTo(mx-9,top);x.stroke();
 // Le drapeau : il claque au vent
 const fh=Math.min(H*.2,150),fw=Math.min(fh*1.55,mx-20),fy=sol-Lm*haut;for(let i=0;i<fw;i+=4){const u=i/fw,o=Math.sin(u*7-t*5.5)*fh*.075*u,l=.5+.5*Math.cos(u*7-t*5.5);x.fillStyle='#e01e37';x.fillRect(R(mx-9-i-4),R(fy+o),5,R(fh));x.fillStyle=`rgba(${l>.5?'255,255,255':'40,0,20'},${Math.abs(l-.5)*.42*u})`;x.fillRect(R(mx-9-i-4),R(fy+o),5,R(fh));x.fillStyle='#ffcb3a';x.fillRect(R(mx-9-i-4),R(fy+o),5,5);x.fillRect(R(mx-9-i-4),R(fy+o+fh-5),5,5)}const o=Math.sin(3.5-t*5.5)*fh*.0375;T(x,nf(but.taux,but.taux%1>.05?1:0)+' %',mx-9-fw/2,fy+fh*.62+o,Math.min(fh*.42,fw*.24),'#fff','center');
 // L'équipe : chacun court, attrape la corde et tire
 for(let i=venus.length-1;i>=0;i--){if(venus[i]<0)continue;const X1=ex-26-i*(petit?22:46)*Math.min(1,k/2),u=bo((t-venus[i]-(i%4)*.12)/.9),X=mi(-60,X1,u),ti=eff&&u==1?Math.sin(t*8+i*.5):0;ombre(x,X,sol+4,17*k);if(u<1)pas(x,EQ[i%EQ.length],X,sol+4,k,t*7);else nous(x,EQ[i%EQ.length],X-ti*4*k/2,sol+4-(!eff?Math.abs(Math.sin(t*4+i*.8))*5:0),k,{r:eff?-.13-ti*.06:0});if(ti>.6){x.fillStyle='#e6d2a8';x.globalAlpha=.7;x.fillRect(R(X+14*k+rn(i+R(t*9))*10),R(sol+2-rn(i+R(t*7))*9),4,4);x.globalAlpha=1}}
 if(g==GROUPES.length-1&&!eff)for(let i=0;i<14;i++){const a=(t*.5+i/14)%1;x.globalAlpha=1-a;x.fillStyle=i%2?'#ffe27a':'#fff';x.fillRect(R(mx+Math.cos(i*2.4)*a*110),R(top-16+Math.sin(i*2.4)*a*70),4,4)}x.globalAlpha=1};
// ---- D'une scène à l'autre : deux Gaulois, mains sur la tranche, poussent l'ancienne image hors de l'écran
const bord=(k,W)=>mi(W*1.01,-W*.36,k);
// Une vraie marche en huit dessins : la hanche suit le corps, le pied posé reste au sol pendant que le corps avance, l'autre passe devant
const POU={},PASN=8,FOULEE=5,JB=G.MARGES.haut+51,ML=G.MARGES.gauche+24,BAS=G.MARGES.haut+64,MAIN=G.MARGES.gauche+48,pousseur=n=>POU[n]||=(()=>{const de=G.dessinsDuGaulois({...TENUE_DE_DEPART,...EQ[n%EQ.length],arme:'aucune'}),P=G.POSE_DE_REPOS,PEN=3,
 i=G.imageDeLaPose(de,{...P,bras:'tendu',buste:{x:PEN,y:0},tete:{x:PEN,y:0},objet:{...P.objet,visible:false}}),w=i.largeur,h=i.hauteur;
 return Array.from({length:PASN},(_,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),bas=f%4<2?1:0,put=(j,X,Y)=>{const v=i.cases[j];if(v){x.fillStyle=v;x.fillRect(X,Y,1,1)}};
  for(const q of[1,0]){const u=(f/PASN+q*.5)%1,pose=u<.5,X=pose?FOULEE*(1-u*4):FOULEE*((u-.5)*4-1),leve=pose?0:R(S((u-.5)*2*PI)*3);
   for(let y=JB-1;y<h;y++){const s=bo((y-JB+1)/9),dx=R(PEN*(1-s)+(X-1)*s),dy=R(bas*(1-s)-leve*s);for(let xx=0;xx<w;xx++)if(q?xx>=ML:xx<ML)put(y*w+xx,xx+dx,y+dy)}}
  for(let y=0;y<JB;y++)for(let xx=0;xx<w;xx++)put(y*w+xx,xx,y+bas);return c})})();
const pousse=(x,n,X,sol,k,ph)=>{const f=Math.floor(((ph%1)+1)%1*PASN),im=pousseur(n)[f];x.save();x.translate(R(X),R(sol));x.scale(-k,k);x.drawImage(im,-MAIN,-BAS);x.restore()};
const EQUIPES=[[1,2],[3,0],[4,5],[0,1],[2,3],[5,4]];
const passage=(x,n,k,W,H)=>{x.clearRect(0,0,W,H);x.imageSmoothingEnabled=false;const B=bord(k,W),p=petit(W,H),kk=Math.max(2,R(H/(p?330:215))),sol=H-3*kk,e=2*kk,L=EQUIPES[n%EQUIPES.length],ph=-B/(4*FOULEE*kk);
 // La tranche de l'image poussée, et son ombre sur la suivante
 if(B>-e&&B<W+e){const g=x.createLinearGradient(B,0,B+60,0);g.addColorStop(0,'#04081a90');g.addColorStop(1,'#04081a00');x.fillStyle=g;x.fillRect(B,0,60,H);br(x,'#0a1230',B-e,0,e,H);br(x,'#5b6fb5',B-e,0,Math.max(2,kk/2),H)}
 for(const i of[1,0]){const X=B+i*39*kk;ombre(x,X+26*kk,sol,17*kk);pousse(x,L[i],X,sol,kk,ph+i*.5)}
 for(let i=0;i<10;i++){const z=(-B/(60*kk)+rn(i)+99)%1;x.globalAlpha=(1-z)*.55;const s=R(1+z*2)*kk;br(x,'#e8dcc4',B+(34+(i%2)*39+z*16+rn(i+3)*8)*kk,sol-S(z*PI)*7*kk*rn(i+5)-s,s,s)}x.globalAlpha=1};
return{passage,bord,scenes:{quand,rivaux,records,utiles},paysage,mat,fixer:v=>{plein=v}}}
