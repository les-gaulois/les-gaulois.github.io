/**
 * Les scènes de plein écran de « Tout OpenFront, vu par le clan » et le mât de « Plus on est de Gaulois », dans les paysages du
 * jeu. Maquette validée par le pilote le 29 décembre 2026. Les chiffres et les Gaulois arrivent dans `D`, calculés par la page à la
 * construction (`donneesDuVoyage`, src/lib/accueil-voyage.ts) : rien n'est écrit ici.
 */
import * as G from "../../lib/jeu/gestes-armes";
import { TENUE_DE_DEPART, casesDuGaulois } from "../../lib/gaulois";
import { cour as peindreLaCour, village } from "../../lib/jeu/scenes/monde-de-l-accueil";
import { creerQuand } from "./voyage-quand";
import { creerRecords } from "./voyage-records";
import { creerRivaux } from "./voyage-rivaux";

export function creerVoyage(D, outils, FONDS) {
const {ombre,rn,bo,li,mi}=outils,PI=Math.PI,R=Math.round,S=Math.sin,nf=(n,d=0)=>n.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const EQ=D.equipe.length?D.equipe:[TENUE_DE_DEPART],UT=D.utiles,GROUPES=D.groupes;
// Un Gaulois, dessiné une fois, avec une case de marge
const PLANCHES=new Map,sprite=t=>{const cle=JSON.stringify(t??null);if(!PLANCHES.has(cle)){const c=document.createElement('canvas');c.width=50;c.height=65;const x=c.getContext('2d');casesDuGaulois(t??TENUE_DE_DEPART).forEach((v,i)=>{if(v){x.fillStyle=v;x.fillRect(1+i%48,1+(i/48|0),1,1)}});PLANCHES.set(cle,c)}return PLANCHES.get(cle)};
const nous=(x,n,X,by,k=2,o={})=>{const s=sprite(n);x.save();x.translate(R(X),R(by));if(o.r)x.rotate(o.r);x.scale(o.m?-1:1,o.sy??1);x.drawImage(s,0,0,50,65,-R(25*k),-R(65*k),50*k,65*k);x.restore()};
const pas=(x,n,X,by,k,p,o={})=>{const s=sprite(n),h=R(Math.abs(Math.sin(p*PI))*2)*k,a=Math.sin(p*PI)>0;x.save();x.translate(R(X),R(by));if(o.m)x.scale(-1,1);if(o.r)x.rotate(o.r);x.drawImage(s,0,0,50,51,-25*k,-65*k-h,50*k,51*k);x.drawImage(s,0,51,24,14,(-25+(a?1:-1))*k,-14*k-(a?3*k:0),24*k,14*k);x.drawImage(s,24,51,26,14,(-1+(a?-1:1))*k,-14*k-(a?0:3*k),26*k,14*k);x.restore()};
const T=(x,s,X,Y,t,c='#fff',al='left',o=1)=>{x.font=`700 ${R(t)}px "GAL Pixels"`;x.letterSpacing='.02px';x.textAlign=al;x.textBaseline='alphabetic';x.lineJoin='round';if(o){x.strokeStyle='#070d24';x.lineWidth=Math.max(3,t*.18);x.strokeText(s,X,Y)}x.fillStyle=c;x.fillText(s,X,Y)};
// Un vrai paysage du jeu, animé, agrandi en gros carrés
const pay={},paysage=(x,W,H,t,i,nuit,astre)=>{const o=pay[i]||={c:document.createElement('canvas'),a:-9},e=Math.max(2,R(Math.min(W/640,H/360)));if(o.W!=W||o.H!=H){o.W=W;o.H=H;o.c.width=Math.ceil(W/e);o.c.height=Math.ceil(H/e);FONDS[i].monter({largeur:o.c.width,hauteur:o.c.height,sombre:!!nuit,echelle:e,sansAstre:astre!==undefined});o.a=-9}if(Math.abs(t-o.a)>.07){o.a=t;FONDS[i].dessiner(o.c.getContext('2d'),4e4+t*1000,{x:0,y:0,astre})}x.imageSmoothingEnabled=false;x.drawImage(o.c,0,0,o.c.width*e,o.c.height*e)};
const br=(x,c,...r)=>{x.fillStyle=c;for(let i=0;i<r.length;i+=4)x.fillRect(R(r[i]),R(r[i+1]),R(r[i+2]),R(r[i+3]))};
const petit=(W,H)=>W<H,u0=(W,H)=>petit(W,H)?Math.min(.62,W/620):Math.min(W/1440,H/810);

// Quand jouer, Nos rivaux et Records : chacune a son fichier (décors repris en cases le 29 décembre 2026)
const V={paysage},DE={...D,equipe:EQ},debout=(x,n,X,Y,k,t=0,saute=0)=>nous(x,n,X,Y-(saute?R(Math.abs(S(t*5))*4)*k:0),k);
const quand=creerQuand(DE,V,outils,T,debout),records=creerRecords(DE,V,outils,T,debout),tir=creerRivaux(DE,V,outils,T);
// En pause, la corde s'arrête en plein effort, sur le dernier jour relevé.
const rivaux=(x,W,H,t)=>tir(x,W,H,plein?13.195:t);

let plein=false;
// Chacun sur sa pile de statères : plus elle est haute, plus il est utile. Vrais chiffres, moyennes sur leurs dernières parties.
const AXE=[['Soutien','#4fd08a',['..##.....','.####....','.####.##.','.########','.########','..#######','..######.','...####..','...####..']],['Attaque','#ff6b72',['.......##','......###','.....###.','.#..###..','.##.##...','..###....','...##....','.##.##...','.#...#...']],['Économie','#ffcb3a',['..#####..','.##...##.','##..#..##','##.###.##','##.#...##','##.###.##','##..#..##','.##...##.','..#####..']],['Artillerie','#ff9d4a',['......##.','.....####','....####.','...####..','.#####...','.####....','#####....','#...#....','.###.....']]];
// Une petite icône en cases, au bord de sa ligne
const icone=(x,l,X,Y,h,c)=>{const e=Math.max(1,Math.floor(h/9));x.fillStyle=c;l.forEach((r,j)=>[...r].forEach((v,i)=>{if(v==='#')x.fillRect(R(X)+i*e,R(Y)+j*e,e,e)}));return 9*e};
// Une pièce vue par la tranche, puis la pile
const tranche=(x,X,Y,w,e,brille)=>{const p=Math.max(2,R(e/5));br(x,'#5e3a0a',X-w/2,Y-e,w,e);br(x,'#ffcb3a',X-w/2+p,Y-e,w-2*p,e-p);br(x,'#fff1a8',X-w/2+p,Y-e,w-2*p,p);br(x,'#d98a1c',X-w/2+p,Y-2*p,w-2*p,p);for(let q=X-w/2+p*3;q<X+w/2-p*3;q+=p*4)br(x,'#e0a01c',q,Y-e+p,p,e-3*p);if(brille)br(x,'#fffbe0',X-w/2+w*brille,Y-e,p*3,e-p)};
// La cour du rempart, peinte une fois par taille
let lieu={};const cour=(x,W,H,t,sol,X,L)=>{const e=Math.max(2,R(Math.min(W/480,H/270))),cle=[W,H].join();if(lieu.cle!==cle){const c=document.createElement('canvas');c.width=Math.ceil(W/e);c.height=Math.ceil(H/e);lieu={cle,c,f:peindreLaCour(c.width,c.height,R(sol/e),L.map((m,i)=>[R(X[i]/e),['or','bleu','rouge','bleu'][m]]))}}const y=lieu.c.getContext('2d');y.imageSmoothingEnabled=false;lieu.f(y,t);x.imageSmoothingEnabled=false;x.drawImage(lieu.c,0,0,lieu.c.width*e,lieu.c.height*e)};
const utiles=(x,W,H,t)=>{const p=petit(W,H),u=u0(W,H),L=(p?[1,0,2]:[2,0,1,3]).filter(i=>i<UT.length),n=L.length,pas0=p?W*.325:Math.min(W*.175,H*.37),cx=p?W/2:W-pas0*2-W*.035,sol=H*(p?.62:.645),s=plein?9:t%14,fin=1-li(13.5,14,s),k=Math.max(2,R(H/(p?330:250))),w=pas0*(p?.5:.42),e=Math.max(6,R(H*.0125)),PX=L.map((_,c)=>cx+(c-(n-1)/2)*pas0),max=Math.max(1,...L.map(m=>UT[m].utilite-96)),ech=Math.min(p?.42:.5,(sol-64*k-H*(p?.3:.13))/e/max);
 cour(x,W,H,t,sol,PX,L);
 L.forEach((m,c)=>{const{nom,rang:rg,utilite:ut,axes:V,tenue}=UT[m],X=PX[c],N=Math.max(3,R((ut-96)*ech)),T0=.15+c*.12,v=li(T0,T0+1.5,s)*fin,q=v*N,plus=Math.floor(q),pied=sol+H*.012;
  ombre(x,X,pied+3,w*.62);
  // De petites piles au pied, puis la grande
  for(const[d,h]of[[-.64,3],[.66,5],[.44,2]])for(let i=0;i<Math.min(h,plus);i++)tranche(x,X+d*w+(rn(i+m*3+d)-.5)*3,pied+4-i*e*.8,w*.36,e*.8);
  const gl=((t*.5+m*.23)%1.6)*N;for(let i=0;i<plus;i++)tranche(x,X+(rn(i*3+m*17)-.5)*w*.05,pied-i*e,w,e,Math.abs(i-gl)<1.2?.12+.7*rn(i):0);
  if(q>plus)tranche(x,X,pied-plus*e-(1-(q-plus))*H*.12,w,e);
  const Y=pied-plus*e;if(v>.12)nous(x,tenue,X,Y-(v>=1?Math.abs(S(t*3+c))*(m?1.5:4)*k:0)+k,k);if(v>=1&&N*e>40*u)T(x,String(ut),X,Math.min(pied-10*u,pied-N*e*.42+16*u),Math.min(66*u,w*.62),'#fff','center');
  // Sa plaque : bord de bronze, bandeau à la couleur de sa place, puis ses quatre stats
  const fw=R(pas0*.94),fx=R(X-fw/2),fy=R(sol+H*.045),fh=R(H*(p?.955:.965)-fy),b=Math.max(3,R(fw*.016)),tete=R(fh*.2),C=[['#c98f12','#7a4a10','#fff1a8'],['#3a5cc4','#1b3280','#c8d8ff'],['#b4243a','#640d22','#ffc9b8'],['#3f4d88','#18214b','#c4d0f0']][m];
  x.fillStyle='#04081a80';x.fillRect(fx+b,fy+b*2,fw,fh);br(x,'#3a2008',fx-b,fy-b,fw+2*b,fh+2*b);br(x,m?'#b97b1a':'#ffd95e',fx,fy,fw,fh);br(x,m?'#ffd95e':'#fff3b4',fx,fy,fw,b);br(x,'#0b1233',fx+b,fy+b,fw-2*b,fh-2*b);br(x,C[0],fx+b,fy+b,fw-2*b,tete);br(x,C[1],fx+b,fy+b+tete*.62,fw-2*b,tete*.38);br(x,'#ffd95e',fx+b,fy+b+tete,fw-2*b,Math.max(2,b/2));
  for(const[a,d]of[[0,0],[1,0],[0,1],[1,1]]){br(x,'#fff3b4',fx+a*(fw-b*2.4),fy+d*(fh-b*2.4),b*2.4,b*2.4);br(x,'#7a4a10',fx+a*(fw-b*2.4)+b*.8,fy+d*(fh-b*2.4)+b*.8,b*.8,b*.8)}
  const g=fx+b*3.4,dr=fx+fw-b*3.4,la=dr-g,ts=Math.min(tete*.52,fw*.115),court=nom.replace(/\.\d+$| FR$/,'');T(x,rg,dr,fy+b+tete*.7,ts,C[2],'right');const wr=x.measureText(rg).width;x.font=`700 ${R(ts)}px "GAL Pixels"`;T(x,court,g,fy+b+tete*.7,Math.min(ts,ts*(la-wr-ts*.5)/Math.max(1,x.measureText(court).width)));
  const y0=fy+b+tete+b,lh=(fy+fh-b*2-y0)/4,fs=Math.min(lh*.44,fw*.098,21);
  AXE.forEach(([l,co,ic],i)=>{const y=y0+lh*i,z=bo((s-1.2-i*.18-c*.1)/.8)*fin,a=V[i];if(i%2)br(x,'#121b47',fx+b,y,fw-2*b,lh);const ix=icone(x,ic,g,y+lh*.16,Math.max(9,fs*.95),co);T(x,l,g+ix+fs*.4,y+lh*.52,fs,'#e8edff','left',0);T(x,a===null?'—':String(R(a)),dr,y+lh*.52,fs*1.12,co,'right',0);
   // La jauge, en dix crans
   const jw=la/10,jh=Math.max(4,R(lh*.17)),jy=y+lh*.68,pl=a===null?0:Math.min(1,a/210)*z*10;for(let j=0;j<10;j++){br(x,'#26326b',g+j*jw,jy,jw-2,jh);const r=bo(pl-j);if(r>0){br(x,co,g+j*jw,jy,(jw-2)*r,jh);br(x,'#ffffff70',g+j*jw,jy,(jw-2)*r,Math.max(1,jh*.3))}}})})};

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
// Le village d'un bout à l'autre des premières scènes : peint une fois par taille, en cases entières
let bourg={};const monde=(c,ecrans,W,H,t,cam,allure)=>{const e=Math.max(2,R(Math.min(W/480,H/270))),l=Math.ceil(W/e),h=Math.ceil(H/e),cle=[l,h,ecrans].join();if(bourg.cle!==cle)bourg={cle,f:village(l,h,ecrans,outils.passant)};if(c.width!==l||c.height!==h){c.width=l;c.height=h}c.style.width=l*e+'px';c.style.height=h*e+'px';const y=c.getContext('2d');y.imageSmoothingEnabled=false;bourg.f(y,t,cam,allure);return e};
return{monde,passage,bord,scenes:{quand,rivaux,records,utiles},paysage,mat,fixer:v=>{plein=v}}}
