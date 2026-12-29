/**
 * Le haut de l'accueil : une vraie victoire du clan, rejouée au fil de la molette, sous le titre « Les Gaulois » et devant six
 * Gaulois du clan. Un cran de molette, une étape ; au clavier, au doigt ou à la barre de défilement, la page défile comme ailleurs.
 * Les images de la partie et les trajectoires des tirs viennent de `public/accueil/` (© OpenFront and Contributors, NOTICE.md).
 * En pause ou avec « réduire les animations », tout est posé d'un coup. Maquette validée par le pilote le 29 décembre 2026.
 */
import { creerArene } from "./arene";
import { TIRS } from "./tirs";
import { creerTitre } from "./titre";

export function lancerLaConquete({ gaulois: GAULOIS, partie: PA, base, fige }) {
const $=i=>document.getElementById(i),TITRE=creerTitre($('toile-titre')),ARENE=GAULOIS.length?creerArene(GAULOIS):null,PAS_G=110,NG=Math.max(1,GAULOIS.length);
let arret=fige(),PL=0;const mesurerPL=()=>{PL=(PAS_G*(NG-1)+150)/innerHeight};mesurerPL();addEventListener('resize',mesurerPL);
const FN=PA.n,F1=FN-1,vues=[],petit=innerWidth<760,X=$('europe').getContext('2d'),FX=$('fx').getContext('2d');X.imageSmoothingQuality='high';
let pos=0,posee=-1,ouverture=arret?1:0,deb=0,vuK=0,braises=[],etin=[],feux=[];
const charger=k=>{if(vues[k])return vues[k].la;const i=new Image;vues[k]=i;i.la=new Promise(r=>{i.addEventListener('load',r);i.addEventListener('error',r)});i.onload=()=>{i.ok=true;if(Math.abs(k-pos)<9){posee=-1;if(arret)peindre()}};i.src=base+'/accueil/f/'+String(k).padStart(3,'0')+'.webp';return i.la};
// D'abord l'ouverture (jusqu'à l'image 24) ; le reste seulement quand on défile, et rien d'avance en image arrêtée
charger(0);charger(24);const bouge=new Promise(r=>{if(scrollY>2)r();else addEventListener('scroll',r,{once:true,passive:true})});
(async()=>{await 0;const suite=async(n,pas)=>{for(const p of pas)for(let k=0;k<n;k+=p){if(vues[k])continue;while(arret||!ici())await new Promise(r=>setTimeout(r,400));await charger(k)}};
 await suite(25,petit?[6,2]:[6,3,1]);await bouge;charger(F1);await suite(FN,navigator.connection?.saveData?[12,6]:petit?[12,6,3,2]:[12,6,3,1])})();
const proche=k=>{for(let d=0;d<FN;d++){if(vues[k-d]?.ok)return k-d;if(vues[k+d]?.ok)return k+d}return-1};
const peindre=()=>{const a=Math.floor(pos);if(arret)charger(a);const u=pos-a,k=proche(a);if(k<0)return;const c=k+u*.999;if(Math.abs(c-posee)<.02)return;posee=c;X.globalAlpha=1;X.drawImage(vues[k],0,0,2560,1280);if(u>.04&&k==a&&vues[a+1]?.ok){X.globalAlpha=u;X.drawImage(vues[a+1],0,0,2560,1280);X.globalAlpha=1}};
const vols=PA.vols.filter((v,i)=>[0,1,4,8,9,10].includes(i)).map((v,i)=>{const n=v.p.length/2,P=Array.from({length:n},(_,j)=>[v.p[j*2],v.p[j*2+1]]);let l=0;const d=[0];for(let j=1;j<n;j++)d.push(l+=Math.hypot(P[j][0]-P[j-1][0],P[j][1]-P[j-1][1]));return{...v,sorte:v.t,P,d,l,dur:1.75+Math.min(.3,l/2000),etat:0,t:0,i}});
const surVol=(v,u)=>{const s=Math.max(0,Math.min(1,u))*v.l;let j=1;while(j<v.d.length-1&&v.d[j]<s)j++;const a=v.P[j-1],b=v.P[j],k=(s-v.d[j-1])/((v.d[j]-v.d[j-1])||1);return[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,Math.atan2(b[1]-a[1],b[0]-a[0])]};
const allumer=(de,a)=>{for(let k=de+1;k<=a;k++){const e=PA.et[k];for(let i=0;i<e.length;i+=3){const w=e[i+2];braises.push([e[i],e[i+1],w>=0?-w*.055-Math.random()*.08:-Math.random()*.5,w]);if(w>=0&&Math.random()<.2)etin.push({x:e[i],y:e[i+1],t:-w*.055,d:.7+Math.random()*.7,vx:(Math.random()-.5)*30,vy:-26-Math.random()*50,s:3.4})}}if(braises.length>1700)braises=braises.slice(-1700)};
const exploser=v=>{const[x,y]=v.P.at(-1),r=v.sorte==1?Math.max(70,v.r*1.12):v.r?36:15;feux.push({x,y,r,t:0,d:v.sorte==1?3.1:v.r?2.2:.8,h:v.sorte==1,c:!v.r,g:Math.random()*99});const n=v.sorte==1?120:v.r?52:22;for(let i=0;i<n;i++){const a=Math.random()*6.283,s=(40+Math.random()*r*4.6)*(v.r?1:.7);etin.push({x,y,t:0,d:.6+Math.random()*1.1,vx:Math.cos(a)*s,vy:Math.sin(a)*s*.8-20,s:v.sorte==1?6:4.5,f:1,b:!v.r})}if(v.sorte==1)$('eclair').animate([{opacity:.14},{opacity:0}],{duration:700,easing:'ease-out'})};
const EQC=['#ff3b46','#6f9bff','#ffd75a','#c98bff','#6be08a'];let vide=true;
// Le premier plan : les comètes y passent devant toute la page
const DV=$('devant'),GD=DV.getContext('2d');let RF=null,dvide=true;const cadrer=()=>{const e=Math.min(1,1180/innerWidth);DV.width=Math.round(innerWidth*e);DV.height=Math.round(DV.clientHeight*e||innerHeight*e)};cadrer();addEventListener('resize',cadrer);
const rang1=vols.filter(v=>v.sorte==1),FORCE=new Map(vols.map(v=>[v,v.sorte==2?0:v==rang1[0]||v==rang1[3]||v==rang1.at(-1)||v.i==0?.8:.5]));
// Deux fusées dont les chemins se croisent ne volent jamais ensemble : la seconde attend
const chemin=v=>v.ch||=Array.from({length:21},(_,i)=>{const q=i/20,[a,b]=v.P[0],[c,f]=v.P.at(-1),L=Math.hypot(c-a,f-b);return[a+(c-a)*q,b+(f-b)*q-Math.max(260,L*.5)*Math.sin(Math.PI*q)**.72]}),libre=v=>!vols.some(o=>o!=v&&(o.etat==1||o.etat==2&&o.t2<.25)&&chemin(o).some(([x,y])=>chemin(v).some(([X,Y])=>Math.hypot(x-X,y-Y)<150)));
const devant=(v,u,h)=>{const r=RF,e=DV.width/innerWidth,k=r.width/1600*e;dvide=false;TIRS['fusee3'](GD,v,u,h,FORCE.get(v),q=>{const[a,b]=v.P[0],[c,f]=v.P.at(-1);return[(a+(c-a)*q)*k+r.left*e,(b+(f-b)*q)*k+r.top*e]},Math.min(k*1.25,DV.width/800),DV.width,DV.height)};
const effets=d=>{if(!dvide){GD.globalCompositeOperation='source-over';GD.clearRect(0,0,DV.width,DV.height);dvide=true}const act=braises.length||etin.length||feux.length||vols.some(v=>v.etat==1||v.etat==2);if(!act){if(!vide){FX.clearRect(0,0,1600,800);vide=true}return}vide=false;FX.globalCompositeOperation='source-over';FX.globalAlpha=1;FX.clearRect(0,0,1600,800);TIRS.debut();RF=$('fx').getBoundingClientRect();
 // Les fumées des tirs, sous le reste
 for(const v of vols){if(v.etat!=1&&v.etat!=2)continue;if(v.etat==2||v.demo)v.t+=d;const u=v.t/v.dur,H2=v.t2=Math.max(0,v.t-v.dur);if(v.etat==1&&u>=1){v.etat=2;exploser(v)}if(H2>2.1){v.etat=3;continue}
  const uu=Math.min(1,u<1?u*u*(1.6-.6*u):1);if(v.t<0)continue;if(!H2)TIRS.viseur(FX,v,uu,1);if(v.sorte==2)TIRS.tir(FX,v,uu,H2,1,surVol);else devant(v,Math.min(1,u),H2);
  FX.globalCompositeOperation='source-over'}
 // La conquête : un front de braise qui avance case par case
 FX.globalCompositeOperation='lighter';braises=braises.filter(b=>(b[2]+=d)<(b[3]>=0?1.15:.7));for(const[x,y,t,w]of braises){if(t<0)continue;const n=w>=0;if(n){const u=t/1.15,s=6.6*(u<.12?1+(.12-u)*5:1);FX.globalAlpha=(1-u)**1.5*(u<.12?.5:.8);FX.fillStyle=u<.05?'#fff1b8':u<.24?'#ffc23a':u<.6?'#ff8a2c':'#e0263a';FX.fillRect(x-s/2,y-s/2,s,s)}else{FX.globalAlpha=(1-t/.7)*.4;FX.fillStyle=EQC[-w];FX.fillRect(x-3.2,y-3.2,6.4,6.4)}}
 // Les explosions : boule de feu, ondes de choc, rayons, puis la fumée qui monte
 feux=feux.filter(f=>(f.t+=d)<f.d);for(const f of feux)TIRS.boum(FX,f,1);TIRS.fin(FX);
 FX.globalCompositeOperation='lighter';etin=etin.filter(e=>(e.t+=d)<e.d);if(etin.length>800)etin=etin.slice(-800);for(const e of etin){if(e.t<0)continue;const u=e.t/e.d,k=1-u*.42,x=e.x+e.vx*e.t*k,y=e.y+e.vy*e.t*k+(e.f?40*e.t*e.t:0);FX.globalAlpha=1-u;FX.strokeStyle=FX.fillStyle=e.b?'#9fd8ff':u<.25?'#fff6d8':u<.6?'#ffb42e':'#ff4a2c';if(e.f){FX.lineWidth=e.s*(1-u)*.7+.5;FX.beginPath();FX.moveTo(x,y);FX.lineTo(x-e.vx*.075*(1-u),y-e.vy*.075*(1-u));FX.stroke()}else{const s=e.s*(1-u)+.6;FX.fillRect(x-s/2,y-s/2,s,s)}}
 FX.globalAlpha=1;FX.globalCompositeOperation='source-over'};
let titreVu=true,sortie=0;
// Un cran de molette, une fusée : pf avance de 1 par tir (0,72 de vol, puis l'explosion)
const PAS_F=120,KF=vols.map(v=>v.k),VOL=.72,AF0=60,arretF=i=>i<0?AF0:Math.min(F1,KF[i]+(i==KF.length-1?9:2)),NF=vols.length;let pf=0,cf=0,repos=9;
const lieuF=f=>{const i=Math.min(NF-1,Math.floor(f)),u=f-i;if(f<=0)return 24*ouverture+(AF0-24)*sortie;return u<VOL?arretF(i-1)+(KF[i]-1-arretF(i-1))*u/VOL:KF[i]-1+(arretF(i)-KF[i]+1)*(u-VOL)/(1-VOL)};
const suivre=()=>{const h=innerHeight,y=scrollY,z=y-h*PL;cf=Math.max(0,Math.min(NF,Math.ceil((z-h*.72)/PAS_F-.12)));if(arret){sortie=Math.max(0,Math.min(1,z/(h*.7)));pf=cf;pos=lieuF(pf);vuK=Math.round(pos);braises=[];etin=[];feux=[];vols.forEach(v=>{v.etat=v.k<=pos?3:0});FX.clearRect(0,0,1600,800);peindre();sortir(sortie)}
 ARENE?.viser(Math.max(0,Math.min(NG-1,Math.ceil(y/PAS_G-.12))),arret)};
// Au début de la page, un cran de molette = une étape : la suivante attend un court instant, et les crans en trop ne comptent pas
const finF=()=>innerHeight*(PL+.72)+PAS_F*NF,occupe=()=>pf<NF||repos<.7,ARRETS=()=>[...Array.from({length:NG},(_,i)=>i*PAS_G),...vols.map((_,i)=>finF()-PAS_F*(NF-1-i))];let libreA=0,cumul=0,dernier=0;
addEventListener('wheel',e=>{if(arret||e.ctrlKey||document.querySelector('dialog[open],[data-tirage]:not([hidden])'))return;const A=ARRETS(),y=scrollY,fin=A.at(-1),bas=e.deltaY>0;if(!e.deltaY||y>fin+2||bas&&y>=fin-2&&!occupe()||!bas&&y<2)return;e.preventDefault();const n=performance.now();if(n<libreA){dernier=n;return}if(n-dernier>220)cumul=0;dernier=n;cumul+=e.deltaY*(e.deltaMode?30:1);if(Math.abs(cumul)<40)return;cumul=0;
 const i=bas?A.findIndex(a=>a>y+3):A.findLastIndex(a=>a<y-3);if(i<0)return;scrollTo({top:A[i],behavior:'instant'});libreA=n+(bas?i<NG?560:i==NG?1050:760:320)},{passive:false});
// Le héros ne part qu'une fois le dernier combat fini
const sortir=s=>{$('heros').style.transform=`translateY(${s*125}%)`;$('titre').style.transform=`translateY(${-s*70}svh)`;titreVu=s<1;$('mot').style.opacity=1-s*2;$('mot').style.visibility=s>.5?'hidden':''};
const glisser=d=>{const h=innerHeight,z=Math.max(0,Math.min(1,(scrollY-h*PL)/(h*.7))),b=ARENE&&ARENE.etat()[0]<NG-1.4?0:z;if(b==sortie)return;sortie+=(b-sortie)*Math.min(1,d*12);if(Math.abs(b-sortie)<.002)sortie=b;sortir(sortie)};
const nommer=(i,D)=>{const g=GAULOIS[i],b=document.createElement('b'),n=document.createElement('span');b.textContent=g.nom;n.textContent=g.sous;$('nomg').replaceChildren(b,n);if(!D||arret)return;TITRE.frapper();$('nomg').animate([{transform:`translateX(${-D*60}px) scale(1.5)`,filter:'brightness(3)'},{transform:'none',filter:'none'}],{duration:320,easing:'cubic-bezier(.2,1.5,.4,1)'})};
ARENE?.monter($('arene'),nommer);
addEventListener('scroll',suivre,{passive:true});addEventListener('resize',()=>{posee=-1;suivre()});
const film=d=>{if(scrollY>finF()+innerHeight*1.7)return;const c=sortie>.75||scrollY>finF()?cf:0,e=c-pf;
 if(scrollY>finF()+innerHeight*1.2){pf=c;vols.forEach(v=>v.etat=3)}
 else if(e>0){vols.forEach(v=>{if(v.demo&&v.etat<3){v.etat=0;v.demo=false}});pf=Math.min(c,pf+d*Math.min(8,2.3+Math.max(0,e-1)*2.2))}else if(e<0)pf=Math.max(c,pf-d*Math.min(14,4-e*4));
 vols.forEach((v,i)=>{if(v.demo)return;const u=(pf-i)/VOL;if(u<=0)v.etat=0;else if(u<1){v.etat=1;v.t=u*v.dur}else if(v.etat<2){v.etat=1;v.t=v.dur}});
 repos=pf<NF?0:repos+d;const k0=lieuF(pf);pos+=(k0-pos)*Math.min(1,d*16);if(Math.abs(k0-pos)<.02)pos=k0;const k=Math.round(pos);if(k>vuK){if(k-vuK<30)allumer(vuK,k);vuK=k}else if(k<vuK)vuK=k;peindre();effets(d)};
// Tout en haut de la page, une comète part de temps en temps
let ad=0,ak=0;const annonce=d=>{if(scrollY>innerHeight*(PL+.3)){ad=Math.min(ad,3);return}ad+=d;if(ad<6.2)return;ad=-9;const lx=p=>p[0]*RF.width/1600+RF.left,vis=v=>[v.P[0],v.P.at(-1)].reduce((s,p)=>s+Math.max(0,20-lx(p),lx(p)-innerWidth+20),0);let l=vols.filter(v=>FORCE.get(v)>.7&&vis(v)==0);if(!l.length)l=vols.filter(v=>vis(v)==0&&Math.abs(lx(v.P[0])-lx(v.P.at(-1)))>60);if(!l.length)l=[...vols].sort((a,b)=>vis(a)-vis(b)).slice(0,2);const v=l[ak++%l.length];if(v.etat==1||v.etat==2||!libre(v))return;v.etat=1;v.demo=true;v.t=0};

const ici=()=>scrollY<innerHeight*(PL+3)+PAS_F*NF;let deja=0,avT=0;
const boucle=n=>{const d=Math.min(.1,(n-deja)/1000||0);deja=n;
 if(!arret&&!document.hidden&&ici()){deb||=n;if(ouverture<1){ouverture=Math.max(0,Math.min(1,(n-deb-500)/4200));suivre()}glisser(d);annonce(d);film(d);if(scrollY<innerHeight*(PL+1))ARENE?.image(d);if(titreVu&&n-avT>30){TITRE.image(Math.min(.06,(n-avT)/1000));avT=n}}
 requestAnimationFrame(boucle)};
const police=Promise.all([document.fonts.load('700 80px "GAL Pixels"','Les Gaulois')]).catch(()=>[]);
police.then(()=>{TITRE.preparer();if(arret)TITRE.finir();$('conquete').classList.add('prete');requestAnimationFrame(boucle)});addEventListener('resize',TITRE.taille);
const figer=()=>{const a=fige();if(a===arret&&a!==undefined&&figer.fait)return;figer.fait=true;arret=a;if(arret){ouverture=1;police.then(()=>{if(arret)TITRE.finir()})}suivre()};
new MutationObserver(figer).observe(document.documentElement,{attributes:true,attributeFilter:['class']});matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',figer);figer();
}
