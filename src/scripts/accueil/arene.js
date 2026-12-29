/* eslint-disable @typescript-eslint/no-unused-expressions */
/**
 * Les Gaulois du haut de l'accueil : au fil de la molette, chacun chasse le précédent d'un coup de son arme.
 * Maquette « grandes scènes » validée par le pilote le 29 décembre 2026 (docs/design/50 et 51).
 */
import * as G from "../../lib/jeu/gestes-armes";
import { TENUE_DE_DEPART } from "../../lib/gaulois";

export const creerArene=(DIX)=>{let Q=3;const MG=G.MARGES,MI=G.MILIEU_DU_GAULOIS,bo=(v,a=0,b=1)=>v<a?a:v>b?b:v,rn=i=>{const s=Math.sin(i*127.1+11.7)*43758.5453;return s-Math.floor(s)},PI=Math.PI,R=Math.round;
let C,X,W=0,H=0,p=0,but=0,t=0,vu=-1,dire=()=>{};
const hs=DIX.map(d=>{const de=G.dessinsDuGaulois({...TENUE_DE_DEPART,...d.tenue}),a=d.tenue.arme,fa=G.familleDeLArme(a);let im=null;if(d.fam){im=document.createElement('canvas');im.width=d.fam.w;im.height=d.fam.h;const x=im.getContext('2d');[...d.fam.cases].forEach((l,k)=>{if(l=='.')return;x.fillStyle=d.fam.palette[l.charCodeAt(0)-48];x.fillRect(k%d.fam.w,k/d.fam.w|0,1,1)})}return{...d,de,a,fa,im,imp:G.instantDeLImpact(fa,a)||450,du:G.dureeDuGeste(fa,a),c:{}}});
const hex={};const rgb=h=>hex[h]||=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const image=(h,pose,cle)=>{if(cle&&h.c[cle])return h.c[cle];const i=G.imageDeLaPose(h.de,pose),c=document.createElement('canvas');c.width=i.largeur;c.height=i.hauteur;const x=c.getContext('2d'),d=x.createImageData(c.width,c.height);i.cases.forEach((v,k)=>{if(!v)return;const[a,b,e]=rgb(v);d.data[k*4]=a;d.data[k*4+1]=b;d.data[k*4+2]=e;d.data[k*4+3]=255});x.putImageData(d,0,0);if(cle)h.c[cle]=c;return c};
const repos=h=>{const p=G.POSE_DE_REPOS,k=(t*1.6|0)%2;return image(h,{...p,tete:{x:0,y:k}},'r'+k)};
const poser=(im,x,y,{m=1,r=0,sx=1,sy=1,ax=MI,ay=MG.haut+64}={})=>{X.save();X.translate(R((W/2+x)*Q),R((H-6+y)*Q));if(r){X.translate(0,-32*Q);X.rotate(r);X.translate(0,32*Q)}X.scale(m*Q*sx,Q*sy);X.drawImage(im,-ax,-ay);X.restore()};
const ombre=(x,l,a=.42)=>{X.fillStyle=`rgba(4,8,26,${a})`;X.beginPath();X.ellipse((W/2+x)*Q,(H-6)*Q,l*Q,l*.16*Q,0,0,7);X.fill()};
const placeF=h=>25+h.fam.w/2;
const familier=(h,x,s=0,m=1)=>{if(!h.im)return;const w=h.fam.w,y=-h.fam.y-Math.abs(Math.sin(s*PI))*5+(s?0:-((t*1.3+.5|0)%2)*.67);ombre(x,w*.42,.3);X.save();X.translate(R((W/2+x)*Q),R((H-6+y)*Q));X.scale(m*Q,Q);X.drawImage(h.im,-w/2,-h.fam.h);X.restore()};
const S=()=>W/2+60;
const image0=()=>{const h=hs[Math.round(p)];ombre(0,17);if(h.fam)familier(h,placeF(h));poser(repos(h),0,0)};
const combat=()=>{const n=Math.floor(p),A=hs[n],B=hs[n+1],D=1,T=(p-n)*1.4,TI=.6,f={a:n+1},ap=T-TI,s=S();
 // Celui qui arrive : il court, frappe avec son arme, puis prend la place
 const st=-D*(31+(B.fa=='hampe'||B.fa=='son'?9:0)),cr=bo(T/.42),e=1-(1-cr)**1.6;let xb=-D*s+(st+D*s)*e,yb=0,g=ap<0?(T-.3)/(TI-.3)*B.imp:B.imp+ap*900;
 if(ap>=0){const k=bo((ap-.28)/.4);xb=st+D*9*Math.sin(bo(ap/.25)*PI)*.7;xb+=(0-xb)*k*k*(3-2*k);if(k>0&&k<1)yb=-Math.abs(Math.sin(k*PI*2))*4}else if(cr<1)yb=-Math.abs(Math.sin(T*22))*4;
 let pb;if(g>0&&g<B.du){const p=G.poseDuGeste(B.fa,g,{arme:B.a});pb=image(B,p);xb+=D*p.elan*5;yb+=p.saut}else pb=repos(B);
 // Celui qui s'en va : il lève sa garde, encaisse, et vole hors de l'écran
 const sorte=f.a%3;let xa=0,ya=0,ra=0,sy=1,sx=1,pa,vis=true;if(ap<0){const g2=bo((T-.12)/.5);pa=g2>0?image(A,G.poseDuGeste('garde',g2*G.dureeDuGeste('garde')*.5,{arme:A.a})):repos(A);xa=D*g2*2}
 else{pa=repos(A);const v=bo(ap/.55);if(ap<.06){sx=.72;sy=1.12;xa=D*5}else if(sorte==0){xa=D*(5+(s+30)*v**.9);ya=-150*v*(1-v*.8);ra=D*v*11}else if(sorte==1){xa=D*(5+(s+40)*v);ya=-Math.abs(Math.sin(v*PI*2.5))*26*(1-v*.6)+14*bo(v*5);ra=D*Math.min(1.45,v*9)}else{xa=D*(5+s*.75*v);ya=-(H+70)*Math.sin(v*PI/2);ra=D*v*14}vis=ap<.55}
 if(A.fam){const fu=bo((T-.36)/.5);if(fu<1)familier(A,placeF(A)+D*0+(D>0?1:1)*fu*fu*(s+40),fu>0?T*7:0,fu>0?1:1)}
 if(B.fam){const fu=bo((T-.66)/.5),q=1-(1-fu)**2;if(fu>0)familier(B,-D*s+(placeF(B)+D*s)*q,fu<1?T*7:0)}
 if(vis)ombre(xa,17*(1-bo(-ya/160)*.6),.42*(1-bo(-ya/200)*.6));ombre(xb,17);
 if(vis)poser(pa,xa,ya,{m:1,r:ra,sx,sy});poser(pb,xb,yb,{m:D});
 // Les ondes des instruments
 if(B.fa=='son'&&g>0)for(let i=0;i<4;i++){const q=bo((ap+.34-i*.07)/.4);if(q<=0||q>=1)continue;X.strokeStyle=i%2?'#ffe27a':'#ffffff';X.globalAlpha=(1-q)*.9;X.lineWidth=2.4*Q;X.beginPath();X.arc((W/2+xb+D*14)*Q,(H-44)*Q,(8+q*46)*Q,D>0?-.75:PI-.75,D>0?.75:PI+.75);X.stroke();X.globalAlpha=1}
 if(ap>=0)choc(ap,n+1);if(cr<1)grains(xb-10,T,n+31,7,.42)};
// La poussière et les éclats : la même image pour la même position, à l'aller comme au retour
const carre=(x,y,s,c,a)=>{if(a<=0)return;X.globalAlpha=a;X.fillStyle=c;const e=Math.max(1,R(s))*Q;X.fillRect(R(W/2+x)*Q,R(H-6+y)*Q,e,e)};
const grains=(x,q,g,n,d)=>{for(let i=0;i<n;i++){const z=(q/d*2+rn(i+g))%1;carre(x-z*16-rn(i+g*3)*8,-1-rn(i*3+g)*7*z*2,2+z*3,i%3?'#e8dcc4':'#ffffff',(1-z)*.8)}X.globalAlpha=1};
const choc=(ap,g)=>{for(let i=0;i<30;i++){const d=.3+rn(i+g)*.4,u=ap/d;if(u>=1)continue;const a=(rn(i+g*9)-.5)*2.6,v=70+rn(i*2+g)*150,k=ap*(1-u*.35);carre(Math.cos(a)*v*k,-34+Math.sin(a)*v*k-30*k+200*ap*ap,2+rn(i+5)*2.6*(1-u),['#ffffff','#ffe27a','#ff9a2e','#ff4a56'][i%4],1-u*u)}
 for(let i=0;i<14;i++){const u=ap/(.35+rn(i+g)*.3);if(u<1)carre((rn(i+g*5)-.5)*(20+90*u),-1-rn(i+g*2)*12*u,3+u*4,i%3?'#e8dcc4':'#ffffff',(1-u)*.75)}
 const u=ap/.26;if(u<1){X.save();X.translate((W/2-4)*Q,(H-40)*Q);X.rotate(.3+u*.25);const e=1-(1-u)**3;for(const[c,k]of[['#e0263a',1],['#ffcb3a',.78],['#ffffff',.5]]){X.globalAlpha=1-u*u;X.fillStyle=c;X.beginPath();for(let i=0;i<18;i++){const a=i/18*2*PI,r=(i%2?.46:1+rn(i)*.35)*k*(12+e*26)*Q;X.lineTo(Math.cos(a)*r,Math.sin(a)*r)}X.fill()}X.restore()}X.globalAlpha=1};
// Un nombre entier de points d'écran par case : rien n'est flou
const taille=()=>{const e=Math.min(3,window.devicePixelRatio||1),w=Math.round(C.clientWidth*e),h=Math.round(C.clientHeight*e);if(!w||!h)return;Q=Math.max(1,Math.floor(h/106));C.width=w;C.height=h;W=w/Q;H=h/Q;X.imageSmoothingEnabled=false;peindre()};
const peindre=()=>{if(!W)return;X.clearRect(0,0,C.width,C.height);const fr=p-Math.floor(p),n=fr*1.4>=.6?Math.ceil(p):Math.floor(p);fr>.001&&fr<.999?combat():image0();if(n!=vu){const s=vu<0?0:Math.sign(n-vu);vu=n;dire(n,s)}};
return{monter(c,cb){C=c;X=c.getContext('2d');dire=cb;new ResizeObserver(taille).observe(c);taille()},
 viser(n,net){but=n;if(net&&p!=n){p=n;peindre()}},
 // La scène suit la molette de près : plus elle est en retard, plus elle accélère
 image(d){t+=d;const e=but-p;if(e){const v=Math.min(15,Math.max(2.7,Math.abs(e)*3.6))*d;p=Math.abs(e)<=v?but:p+Math.sign(e)*v}peindre()},etat:()=>[p,but]}};
