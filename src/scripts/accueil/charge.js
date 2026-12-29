/**
 * Le haut de l'accueil, « La charge du clan » : WebGL 2 écrit à la main, sans bibliothèque. Les Gaulois, les montures et les
 * boss sont les vrais dessins du jeu (src/lib/armee-accueil.ts). La caméra ne bouge jamais ; en descendant la page, c'est le
 * monde qui défile : la bataille reste derrière, sur son champ, et le soir tombe sur le village des vocaux (Vocaux.astro), où ne
 * se tiennent que les Gaulois en vocal. En pause ou avec « réduire les animations », une seule image. Demandé par le pilote le 29 décembre 2026.
 */
export async function lancerLaCharge({ section, donnees: D, planche: PLANCHE, fige }) {
const $=i=>document.getElementById('charge-'+i),bo=(v,a=0,b=1)=>v<a?a:v>b?b:v,mi=(a,b,k)=>a+(b-a)*k,rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a),li=(a,b,v)=>{const t=bo((v-a)/(b-a));return t*t*(3-2*t)},PI=Math.PI;
const toile=$('scene'),gl=toile.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:true});
if(!gl)return false;
// Dessinée par le processeur, la scène bloquerait toute la page : l'image prend sa place
const nomGl=/Firefox/.test(navigator.userAgent)?null:gl.getExtension('WEBGL_debug_renderer_info');
if(/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(nomGl?nomGl.UNMASKED_RENDERER_WEBGL:gl.RENDERER)))){gl.getExtension('WEBGL_lose_context')?.loseContext();return false}
gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');
const HDR=!!gl.getExtension('EXT_color_buffer_float');

/* ---------- Programmes ---------- */
const prog=(v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp int;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}return{p,u}};
// La caméra ne bouge jamais : elle regarde droit devant, l'horizon est décalé
const CAM=`uniform vec4 uCam;uniform vec4 uCam2;/* F,horizon,camY,camZ | aspect,decalX,proche,loin */
vec4 proj(vec3 p){float d=uCam.w-p.z;float n=uCam2.z,f=uCam2.w;return vec4(uCam.x*2.*p.x/uCam2.x+uCam2.y*d,(uCam.y*2.-1.)*d+uCam.x*2.*(p.y-uCam.z),(d*(f+n)-2.*f*n)/(f-n),d);}
`;
const BRUIT=`float h1(float n){return fract(sin(n*127.1)*43758.5453);}float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
`;
const LUM=`uniform vec4 uLp[10];uniform vec3 uLc[10];uniform vec3 uSoleil;uniform vec3 uCsol;uniform vec3 uAmb;uniform vec3 uBrume;
vec3 feux(vec3 p,vec3 n,float enroule){vec3 s=vec3(0);for(int i=0;i<10;i++){vec3 d=uLp[i].xyz-p;float r=uLp[i].w;if(r<=0.)continue;float q=dot(d,d);float a=max(0.,1.-q/(r*r));if(a<=0.)continue;s+=uLc[i]*a*a*max(0.,(dot(n,d/sqrt(q+1.))+enroule)/(1.+enroule));}return s;}
vec3 brume(vec3 c,float d){return mix(c,uBrume,1.-exp(-max(0.,d-330.)*.00062));}
`;
const PLEIN='out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,.9999,1.);}';

// Le ciel, les montagnes et la plaine, dessinés en petit puis agrandis en cases nettes
const pFond=prog(PLEIN,CAM+BRUIT+LUM+`in vec2 v;out vec4 o;uniform float t;uniform vec3 uHaut,uMil,uBas;uniform vec3 uHerbe,uHerbe2;uniform vec4 uOnde[3];uniform float uOrage;uniform vec2 uTaille;uniform float uEclat;uniform vec4 uEmp;uniform vec4 uFis;uniform vec3 uCoeur;uniform float uDec;
const float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float crete(float x,float e,float g){float s=0.,a=.55,q=x*e+g;for(int i=0;i<5;i++){float n=1.-abs(2.*vn(vec2(q,g*3.7+float(i)*7.))-1.);s+=a*n*n;q=q*2.1+3.3;a*=.46;}return s;}
void main(){vec2 px=floor(v*uTaille);float ba=(B[(int(px.x)&3)|((int(px.y)&3)<<2)]+.5)/16.;
 float X=(v.x*2.-1.-uCam2.y)*uCam2.x*.5,Y=v.y-uCam.y;vec2 so=uSoleil.xy/-uSoleil.z*uCam.x;vec3 c;
 if(Y>0.){float h=Y/(1.-uCam.y);c=mix(uBas,uMil,smoothstep(0.,.42,h));c=mix(c,uHaut,smoothstep(.3,1.,h));
  vec2 ds=vec2(X,Y)-so;float r=length(ds);c+=uCsol*(.34*exp(-r*3.2)+.55*exp(-r*9.));c+=uCsol*3.2*smoothstep(.066,.058,r);
  // Étoiles
  vec2 g=floor(px/2.);float e=step(.9972,fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453))*smoothstep(.35,.9,h);c+=e*smoothstep(.1,.4,uOrage)*(.5+.5*sin(t*1.7+h2(g+3.)*60.))*vec3(.8,.9,1.)*(1.-uOrage*.5);
  // Nuages : deux nappes, éclairées par en dessous du côté du soleil
  for(int i=0;i<2;i++){float k=float(i);float pz=(.16+k*.1)/(Y+.07);vec2 q=vec2(X*pz*(5.-k*1.6)+t*(.018+k*.014),pz*3.4+k*9.);float n=fbm(q),n2=fbm(q+vec2(-ds.x*.5,.22));float d=smoothstep(.47-uOrage*.09,.74,n+(ba-.5)*.05);float lit=bo01(.5+(n-n2)*3.4);vec3 nu=mix(uHaut*.55+uMil*.12,uMil*.6+uCsol*.62,lit*(.32+.9*exp(-r*1.5)));nu+=uCsol*exp(-r*5.)*.5+vec3(.75,.85,1.2)*uEclat*(.4+n);c=mix(c,nu,d*(.86-k*.24)*smoothstep(0.,.13,Y));}
  // Trois chaînes de montagnes, de plus en plus proches
  for(int i=0;i<3;i++){float k=float(i);float Z=X+uDec*uCam.x/(6400.-k*1500.);float H=crete(Z+k*3.1,2.1+k*.9,k*5.3+1.)*(.235-k*.062)+.006;float ha=H-Y;if(ha>0.){float f=vn(vec2(Z*(46.-k*6.)+ha*62.,ha*38.+k*9.))+.45*vn(vec2(Z*120.-ha*90.,ha*80.))-.72;float face=step(0.,f+(ba-.5)*.1);float pres=exp(-abs(X-so.x)*1.7);vec3 m=mix(uBas*.8,uHaut*.42,.46+k*.25);float neige=smoothstep(.075,.02,ha+(ba-.5)*.02)*smoothstep(.095,.125,Y+(ba-.5)*.012)*step(k,1.5);m=mix(m,uMil*.42+uCsol*.3+uAmb*.22,neige*(.35+.5*face));m*=.72+.42*face;m+=uCsol*face*(.10+.3*pres)*(1.-k*.22);m+=uCsol*.9*smoothstep(.006,.0,ha)*pres;m=mix(m,uBas*.9,smoothstep(.07,.0,Y)*(.62-k*.12));c=m+vec3(.3,.36,.55)*uEclat*.35;}}
  c+=uEclat*vec3(.32,.38,.6)*.4;
 }else{float d=uCam.x*uCam.z/max(-Y,1e-4);vec3 p=vec3(X*d/uCam.x,0.,uCam.w-d);vec2 pm=p.xz+vec2(uDec,0.);float fin=smoothstep(1700.,350.,d);vec2 g=floor(pm/vec2(3.,6.));float n=fbm(pm*vec2(.009,.016)+4.),n3=vn(pm*vec2(.05,.09));vec3 nor=vec3(0,1,0);
  vec3 a=mix(uHerbe,uHerbe2,smoothstep(.38,.68,n+(ba-.5)*.12));a*=.62+.56*n3+(h2(g)-.5)*.42*fin;float terre=smoothstep(.56,.7,vn(pm*vec2(.008,.02)+31.)+(ba-.5)*.16);a=mix(a,vec3(.2,.13,.1),terre*.62);
  float onde=0.;for(int i=0;i<3;i++){float R=uOnde[i].z;if(uOnde[i].w<=0.)continue;float q=length((p.xz-uOnde[i].xy)*vec2(1.,1.25))-R;onde+=uOnde[i].w*exp(-q*q*.0016);onde-=uOnde[i].w*.4*exp(-(q+34.)*(q+34.)*.001);}
  a*=1.+onde*1.4;
  vec3 l=uAmb*1.05+uCsol*max(0.,uSoleil.y)*1.1+feux(p+vec3(0,2,0),nor,.35)*1.25;c=a*l;
  // La lumière rasante du soleil sur l'herbe mouillée
  float ra=exp(-abs(X-so.x*(1.+(-Y)*.7))*3.4)*smoothstep(-.42,0.,Y);c+=uCsol*ra*(.16+.7*step(.72,h2(floor(pm/vec2(4.,10.))+floor(t*1.2+h2(g)*3.)*.0)))*.42*(1.-terre*.4);
  c+=max(0.,onde)*uCsol*.35;
  if(uFis.w>0.){vec2 q=(p.xz-uFis.xy)*vec2(1.,1.5);float R=length(q),a=atan(q.y,q.x)/6.2832;float br=(vn(vec2(R*.035,2.))-.5)*.16+(vn(vec2(R*.12,7.))-.5)*.05;float z1=abs(fract((a+br)*9.)-.5)*R*.698,z2=abs(fract((a-br*1.7)*5.+.3)-.5)*R*1.256;float bout=smoothstep(uFis.z,uFis.z*.35,R),la=9.*bout;float fi=max(1.-smoothstep(la*.45,la+.5,z1),1.-smoothstep(la*.4,la*.8+.5,z2))*step(.02,bout)*step(R,uFis.z);float trou=smoothstep(uFis.z*.36,uFis.z*.2,R);c=mix(c,vec3(.01),min(1.,fi+trou)*.8*min(1.,uFis.w));c+=uCoeur*uFis.w*(fi*(.6+.9*bout)+trou*.8+.28*exp(-R*R/(uFis.z*uFis.z)*2.2));}float em=length((p.xz-uEmp.xy)/vec2(uEmp.z,uEmp.z*.5));c*=mix(.42,1.,smoothstep(.45,1.25,em));c=mix(c,uBas*.92,smoothstep(450.,3600.,d)*.92);c+=uEclat*vec3(.1,.13,.2);}
 // Quelques niveaux seulement, tramés : le grain des dessins en cases
 c=c/(1.+c*.12);float N=40.;c=pow(max(c,0.),vec3(.5));c=floor(c*N+ba)/N;c*=c;o=vec4(c*(1.+c*.1),1.);}`.replaceAll('bo01','clamp01').replace('float crete','float clamp01(float a){return clamp(a,0.,1.);}\nfloat crete'));

const pCopie=prog(PLEIN,'in vec2 v;out vec4 o;uniform sampler2D a;void main(){o=vec4(texture(a,v).rgb,1.);}');
// Les Gaulois : chaque dessin reçoit un relief calculé sur son contour, puis les lumières de la scène
const VS=`layout(location=0)in vec4 aP;layout(location=1)in vec4 aT;layout(location=2)in vec4 aD;layout(location=3)in vec4 aE;out vec2 v;flat out vec4 vT;out vec3 w;flat out vec4 e;flat out float mi;
uniform vec2 uA;`;
const pPerso=prog(CAM+VS+`void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 l=vec2(q.x*aT.z-aD.x,q.y*aT.w-aD.y);l.x*=aP.w*aE.w;l.y/=max(aE.w,.01);float c=cos(aD.z),s=sin(aD.z);l.y-=30.;l=mat2(c,s,-s,c)*l;l.y+=30.;w=vec3(aP.x+l.x*aD.w,aP.y+l.y*aD.w,aP.z);v=vec2(q.x,1.-q.y)*aT.zw;vT=aT;e=aE;mi=aP.w;gl_Position=proj(w);}`,
LUM+`in vec2 v;flat in vec4 vT;in vec3 w;flat in vec4 e;flat in float mi;out vec4 o;uniform sampler2D a;uniform vec2 uA;uniform float uCamZ;
float al(vec2 p){p=clamp(p,vec2(0.),vT.zw-.01);return texelFetch(a,ivec2(vT.xy+p),0).a;}
void main(){vec2 f=max(fwidth(v),1e-4),i=floor(v),r=fract(v);vec2 q=i+clamp(r/f,0.,.5)+clamp((r-1.)/f+.5,0.,.5);q=clamp(q,vec2(.5),vT.zw-.5);vec4 c=texture(a,(vT.xy+q)/uA);if(c.a<.06)discard;vec3 b=c.rgb/c.a;b*=b;
 vec2 p=i+.5,g=vec2(0);for(int k=1;k<=5;k++){float d=float(k);float z=1.25-d*.17;g+=z*vec2(al(p-vec2(d,0))-al(p+vec2(d,0)),al(p-vec2(0,d))-al(p+vec2(0,d)));g+=z*.6*vec2(al(p-vec2(d,d))-al(p+vec2(d,d))+al(p-vec2(d,-d))-al(p+vec2(d,-d)),al(p-vec2(d,d))-al(p+vec2(d,d))+al(p-vec2(-d,d))-al(p+vec2(-d,d)));}
 vec3 n=normalize(vec3(-g.x*mi*.42,g.y*.42,1.));
 float dos=1.-min(min(al(p+vec2(1,0)),al(p-vec2(1,0))),al(p-vec2(0,1)));float bord=1.-min(min(al(p+vec2(2,0)),al(p-vec2(2,0))),al(p-vec2(0,2)));
 vec3 l=uAmb*(1.15+.35*n.y)+uCsol*.62*pow(max(0.,dot(n,normalize(vec3(uSoleil.x*1.4,uSoleil.y+.35,.35)))),1.5)+feux(w,n,.25)*1.05;
 float cs=max(0.,dot(normalize(n.xy+vec2(0,.001)),normalize(uSoleil.xy+vec2(0,.12))));vec3 k=b*l+max(dos*.9,bord*.55)*cs*uCsol*1.15*(.35+b);
 k=brume(k,uCamZ-w.z);k=mix(k,vec3(1.1,.95,.6),e.x*.5);k+=e.y*max(dos,bord*.6)*vec3(2.4,1.7,.5);o=vec4(k,1.)*c.a*e.z;}`);
// Leurs ombres, couchées vers nous par le soleil bas
const pOmbre=prog(CAM+VS+`uniform vec3 uSoleil;uniform float uLong;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 l=vec2(q.x*aT.z-aD.x,q.y*aT.w-aD.y);l.x*=aP.w;float h=l.y*aD.w+aP.y;w=vec3(aP.x+l.x*aD.w-uSoleil.x*h*uLong,.3,aP.z+max(h,0.)*uLong*.95);v=vec2(q.x,1.-q.y)*aT.zw;vT=aT;e=vec4(aE.xyz,h);mi=1.;gl_Position=proj(w);}`,
`in vec2 v;flat in vec4 vT;in vec3 w;flat in vec4 e;flat in float mi;out vec4 o;uniform sampler2D a;uniform vec2 uA;uniform float uF;void main(){float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(a,(vT.xy+clamp(v+vec2(i,j)*1.1,vec2(.5),vT.zw-.5))/uA).a;s/=9.;float u=1.-v.y/vT.w;o=vec4(.012,.02,.07,1.)*s*uF*e.z*(1.-u*.5);}`);

// Le boss : chaque case du dessin devient un vrai bloc, éclairé, qui peut sauter
const VOX=`layout(location=0)in vec3 aC;layout(location=1)in vec3 aN;layout(location=2)in vec4 aG;layout(location=3)in vec4 aK;layout(location=4)in vec4 aR;out vec3 n;out vec3 w;out vec2 fa;flat out vec4 k;flat out vec3 rel;flat out float bri;flat out float hy;
uniform vec4 uCo;uniform vec4 uB;uniform vec4 uM;uniform vec4 uM2;uniform float uEch;uniform float t;
vec3 tour(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);}`;
const pBoss=prog(CAM+VOX+`void main(){k=aK;rel=aR.xyz;bri=0.;fa=abs(aN.x)>.5?aC.zy:abs(aN.y)>.5?aC.xz:aC.xy;
 float vif=aG.w;vec3 c=aC*vec3(1.,1.,aG.z*2.);vec3 p=vec3(aG.xy,0.)+c;
 // uM : tour du corps, tour de la tête, penché, tassé
 float tete=smoothstep(28.,33.,aG.y);float ang=uM.x+uM.y*tete;p=tour(p,ang);n=tour(aN,ang);rel=tour(aR.xyz,ang);
 p.y*=1.+uM.w*(p.y/64.);p.y+=sin(t*1.6)*.55*smoothstep(8.,40.,aG.y);p.x+=uM.z*p.y*p.y/64.;
 // uM2.x : l'assemblage, de 0 (éparpillé) à 1 (debout)
 float r=aR.w,as=clamp(uM2.x*2.1-r*.55-aG.y/64.*.55,0.,1.);float e=1.-pow(1.-as,3.);
 float an=r*40.+(1.-e)*(5.+r*3.),ra=(1.-e)*(46.+r*70.);vec3 dep=vec3(cos(an)*ra,-6.+(1.-e)*(r*50.)*step(.01,as),sin(an)*ra*.6);
 p=mix(vec3(0.,p.y*as,0.)+dep+c*(.6),p,smoothstep(.0,1.,e));bri=(1.-e)*step(.001,as);float gr=vif*smoothstep(0.,.12,as);hy=aG.y+aR.w*5.;
 // uCo : écart des deux moitiés, feu qui les ronge
 if(uCo.z>.5){vec3 cc=tour(c,ang);float x=uCo.x,k=0.;
  if(uCo.z<1.5){p.y=p.y*(1.-.22*uCo.w)-x*67.;p.xz*=1.+.16*uCo.w;bri=max(bri,step(aR.w,x*.32)*.55*step(.02,x));}
  else if(uCo.z<2.5){float h=(aG.y-33.+aG.x*.6)*.857;if(h>0.){float a=-x*x*.5;vec2 pv=vec2(18.,22.);p.xy=pv+mat2(cos(a),sin(a),-sin(a),cos(a))*(p.xy-pv);p.xy+=vec2(.857,-.515)*x*x*46.+vec2(.5,.8)*min(1.,x*8.)*1.4;}float d=abs(h)/38.*.62+aR.w*.38;if(d<uCo.y)gr=0.;bri=max(bri,max(step(abs(h),1.1)*.9*step(.001,x),smoothstep(uCo.y+.09,uCo.y,d)*step(.001,uCo.y)));}
  else{bool haut=uCo.z<3.5;float d=haut?(1.-aG.y/64.)*.55+aR.w*.45:(aG.x+24.)/48.*.6+aR.w*.4;k=clamp((uCo.y*1.35-d)/.35,0.,1.);if(k>0.){float e=k*k;p-=cc*k;p+=haut?vec3(sin(aR.w*50.+k*5.)*e*9.,e*62.,cos(aR.w*50.+k*5.)*e*9.):vec3(e*85.,sin(aR.w*40.+k*4.)*e*15.+e*9.,cos(aR.w*70.)*e*16.);bri=max(bri,min(1.,k*2.5)*.85);if(k>=1.)gr=0.;}}}
 else if(uCo.x>0.){float s=sign(aG.x),th=-s*uCo.x*uCo.x*.62;p.x-=s*4.;p.xy=mat2(cos(th),sin(th),-sin(th),cos(th))*p.xy;p.x+=s*(4.+uCo.x*9.);p.y-=uCo.x*uCo.x*7.;float d=abs(aG.x)/24.*.62+r*.38;if(d<uCo.y)gr=0.;bri=max(bri,max(step(abs(aG.x),1.)*.9,smoothstep(uCo.y+.09,uCo.y,d)*step(.001,uCo.y)));}
 w=uB.xyz+p*uEch;if(gr<.5)w=uB.xyz-vec3(0,900,0);gl_Position=proj(w);}`,
LUM+`in vec3 n;in vec3 w;in vec2 fa;flat in vec4 k;flat in vec3 rel;flat in float bri;flat in float hy;out vec4 o;uniform vec4 uRev,uCo;uniform float uFlash,uVif;uniform float uCamZ;uniform vec3 uCoeur;uniform float t;
void main(){if(w.y<-1.)discard;vec3 b=k.rgb*k.rgb;vec3 N=normalize(n);vec3 M=normalize(mix(N,rel,step(.5,N.z)*.8));
 float jo=smoothstep(.5,.42,max(abs(fa.x),abs(fa.y)));
 vec3 l=uAmb*(.9+.5*M.y)+uCsol*.62*pow(max(0.,dot(M,normalize(vec3(uSoleil.x+.25,uSoleil.y+.55,.1)))),1.2)+feux(w,M,.2);
 vec3 c=b*l*mix(.72,1.,jo);c+=uCsol*b*.9*max(0.,dot(N,normalize(vec3(uSoleil.x,uSoleil.y+.3,-.4))))*(1.-step(.5,N.z));
 float vac=.84+.16*sin(t*7.+w.x*.05)*sin(t*11.3+w.y*.03);
 if(k.a>1.5)c=uCoeur*(1.-.72*min(1.,(uCo.x+uCo.y)*30.))*(.16+.5*pow(.5+.5*sin(w.x*.075+sin(w.y*.06+t*.8)*2.)*sin(w.y*.083-t*.9+w.x*.02),1.6)+.3*fract(sin(dot(floor(w.xy/5.),vec2(12.9898,78.233)))*43758.5453));else if(k.a>.95)c=b*b*uVif*vac+b*.42;
c=mix(c,brume(c,uCamZ-w.z),.45);float od=smoothstep(uRev.x-1.,uRev.x+1.,hy);if(od>0.){float oeil=step(.5,k.a)*step(k.a,1.5);c=mix(c,oeil>.5?(k.a<.95?(uCoeur+.35)*2.4:b*b*uVif*.8)*uRev.y:c*.05+uCoeur*(.16*(1.-abs(N.z))+.05*exp(-w.y*.012))*uRev.z,od);}c+=uCoeur*.95*exp(-pow((hy-uRev.x)*.5,2.))*uRev.w;c=mix(c,uCoeur*1.6,bri*.85);c+=uFlash*(b+.12)*1.5;o=vec4(c,1.);}`);
// Les débris et les étincelles : des blocs qui volent
const pBloc=prog(CAM+`layout(location=0)in vec3 aC;layout(location=1)in vec3 aN;layout(location=2)in vec4 aP;layout(location=3)in vec4 aK;layout(location=4)in vec2 aR;out vec3 n;out vec3 w;flat out vec4 k;
void main(){float a=aR.x,b=aR.y;mat3 m=mat3(cos(a),sin(a),0.,-sin(a),cos(a),0.,0.,0.,1.)*mat3(1.,0.,0.,0.,cos(b),sin(b),0.,-sin(b),cos(b));n=m*aN;w=aP.xyz+m*aC*aP.w;k=aK;gl_Position=proj(w);}`,
LUM+`in vec3 n;in vec3 w;flat in vec4 k;out vec4 o;uniform float uCamZ;void main(){vec3 N=normalize(n);vec3 c;if(k.a>.01)c=k.rgb*k.a;else{vec3 b=k.rgb*k.rgb;c=b*(uAmb*(1.1+.4*N.y)+uCsol*max(0.,dot(N,normalize(vec3(uSoleil.x+.2,uSoleil.y+.5,.0))))+feux(w,N,.25));c=brume(c,uCamZ-w.z);}o=vec4(c,1.);}`);
// Poussière, braises, brume au sol
const pGrain=prog(CAM+`layout(location=0)in vec4 aP;layout(location=1)in vec4 aK;out vec2 v;flat out vec4 k;out vec3 w;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)-.5;v=q*2.;k=aK;w=vec3(aP.xyz);vec4 p=proj(w);p.xy+=q*aP.w*uCam.x*2.*vec2(1./uCam2.x,1.);gl_Position=p;}`,
`in vec2 v;flat in vec4 k;in vec3 w;out vec4 o;void main(){vec2 q=abs(floor(v*3.5)+.0);float d=length((floor(v*3.)+.5)/3.);if(k.a>=0.){if(d>1.02)discard;o=vec4(k.rgb*k.a,k.a);}else o=vec4(k.rgb*-k.a*(1.-smoothstep(.0,1.,length(v))),0.);}`);
// L'herbe du premier plan, couchée par le vent et par les ondes de choc
const pHerbe=prog(CAM+`layout(location=0)in vec4 aP;uniform float t,uDec;uniform vec4 uOnde[3];out vec2 v;out vec3 w;flat out float g;void main(){float dm=1.365*(uCam.w-aP.z),bx=mod(aP.x-uDec+dm,2.*dm)-dm;vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);v=q;g=aP.w;float h=9.+13.*fract(aP.w*7.3),l=11.;float ve=sin(t*1.5+aP.x*.012+aP.z*.02)*.5+sin(t*3.3+aP.x*.05)*.18;for(int i=0;i<3;i++){if(uOnde[i].w<=0.)continue;vec2 d=vec2(bx,aP.z)-uOnde[i].xy;float z=length(d*vec2(1.,1.25))-uOnde[i].z;ve+=sign(d.x)*uOnde[i].w*3.4*exp(-z*z*.0009);}
 w=vec3(bx+(q.x-.5)*l+floor(q.y*ve*4.+.5),q.y*h,aP.z);gl_Position=proj(w);}`,
LUM+`in vec2 v;in vec3 w;flat in float g;out vec4 o;uniform vec3 uHerbe,uHerbe2;uniform float uCamZ;void main(){float x=floor(v.x*7.);float s=fract(sin((x+g*91.)*12.9898)*43758.5453);float hb=.35+.65*s;if(v.y>hb||mod(x,2.)>.5&&v.y>hb*.55)discard;vec3 b=mix(uHerbe,uHerbe2,s)*(.55+v.y*.9);vec3 c=b*(uAmb*1.2+feux(w,vec3(0,.6,.8),.5))+uCsol*b*1.5*v.y*v.y*exp(-abs(w.x/ (uCamZ-w.z)-uSoleil.x/-uSoleil.z)*2.);o=vec4(brume(c,uCamZ-w.z),1.);}`);

// L'image finale
const pSeuil=prog(PLEIN,'in vec2 v;out vec4 o;uniform sampler2D a;uniform vec2 d;void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 q=vec2(i&1,i>>1)*2.-1.;c+=min(texture(a,v+q*d).rgb,vec3(9.));}c*=.25;float m=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.82,1.7,m),1.);}');
const pBas=prog(PLEIN,'in vec2 v;out vec4 o;uniform sampler2D a;uniform vec2 d;void main(){vec3 c=texture(a,v).rgb*4.;c+=texture(a,v+d).rgb+texture(a,v-d).rgb+texture(a,v+vec2(d.x,-d.y)).rgb+texture(a,v+vec2(-d.x,d.y)).rgb;o=vec4(c/8.,1.);}');
const pHaut=prog(PLEIN,'in vec2 v;out vec4 o;uniform sampler2D a;uniform vec2 d;uniform float k;void main(){vec3 c=vec3(0);c+=texture(a,v+vec2(-2.,0.)*d).rgb+texture(a,v+vec2(2.,0.)*d).rgb+texture(a,v+vec2(0.,2.)*d).rgb+texture(a,v+vec2(0.,-2.)*d).rgb;c+=2.*(texture(a,v+d).rgb+texture(a,v-d).rgb+texture(a,v+vec2(d.x,-d.y)).rgb+texture(a,v+vec2(-d.x,d.y)).rgb);o=vec4(c/12.*k,1.);}');
const pRayon=prog(PLEIN,'in vec2 v;out vec4 o;uniform sampler2D a;uniform vec2 s;void main(){vec2 d=(s-v)/26.*.8;vec2 p=v;vec3 c=vec3(0);float f=1.;float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);p+=d*j;for(int i=0;i<26;i++){c+=min(texture(a,p).rgb,vec3(2.))*f;p+=d;f*=.955;}o=vec4(c/26.,1.);}');
const pFin=prog(PLEIN,`in vec2 v;out vec4 o;uniform sampler2D a,b,r;uniform vec3 uCsol;uniform float uBlanc,uAsp,uNoir;uniform vec4 uAnneau;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 p=v;if(uAnneau.w>0.){vec2 d=(v-uAnneau.xy)*vec2(uAsp,1.);float l=length(d),z=(l-uAnneau.z)/.05;p-=d/max(l,.001)*exp(-z*z)*uAnneau.w*.03/vec2(uAsp,1.);}
 vec3 c=texture(a,p).rgb+texture(b,p).rgb*.85+texture(r,p).rgb*.6;c+=uBlanc*vec3(1.,.9,.7);vec2 q=v-.5;c*=1.-dot(q,q)*.62;c=film(c*.8);c=pow(c,vec3(1./2.15));c=mix(c,c*c*(3.-2.*c),.32);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.12);o=vec4(c*uNoir,1.);}`);

await document.fonts.load('700 40px "GAL Pixels"','Les Gaulois').catch(()=>{});
/* ---------- Tampons ---------- */
const tex=(w,h,lin,hdr)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);const f=lin?gl.LINEAR:gl.NEAREST;const fin=hdr&&HDR;gl.texImage2D(gl.TEXTURE_2D,0,fin?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,fin?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);for(const[a,b]of[[gl.TEXTURE_MIN_FILTER,f],[gl.TEXTURE_MAG_FILTER,f],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);return t};
const cible=(w,h,lin=true)=>{w=Math.max(1,w|0);h=Math.max(1,h|0);const t=tex(w,h,lin,true),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return{t,f,w,h}};
const jeter=c=>{if(c){gl.deleteTexture(c.t);gl.deleteFramebuffer(c.f)}};
// Le trajet : `dec` est le chemin fait par le monde, `avance` va de 0 (la bataille) à 1 (les vocaux)
const ouverture=section.closest('.ac-ouverture'),chemin=ouverture?.querySelector('.ac-chemin');const vocaux=document.getElementById('vocaux'),possible=!!(chemin&&vocaux);let suite=possible&&!fige(),dec=0,avance=0,allure=0;
const trajet=()=>1.16*950*asp/cam.F;
const voulu=()=>{if(!suite)return 0;const h=chemin.offsetHeight||1;return bo((-ouverture.getBoundingClientRect().top/h-.05)/.85)*trajet()};
const poserLaPage=()=>{if(!suite)return;const k=cam.F/950/asp*100;ouverture.style.setProperty('--parti',(-dec*k).toFixed(2)+'vw');ouverture.style.setProperty('--arrive',((trajet()-dec)*k).toFixed(2)+'vw');ouverture.style.setProperty('--avance',avance.toFixed(3));ouverture.toggleAttribute('data-la',avance>.75)};
let L=0,H=0,asp=1,ms=null,net=null,fond=null,bl=[],ray=null,etroit=false,qualite=1;const cam={F:.94,hor:.4,y:95,z:420,dx:0};
let boss={x:255,z:-100,e:5};
const taille=()=>{const dpr=Math.min(devicePixelRatio||1,2),w=toile.clientWidth,h=toile.clientHeight;if(!w||!h)return;let k=dpr;const max=2.7e6*qualite;if(w*h*k*k>max)k=Math.sqrt(max/(w*h));const nl=Math.round(w*k),nh=Math.round(h*k);if(nl===L&&nh===H)return;L=nl;H=nh;toile.width=L;toile.height=H;asp=L/H;etroit=asp<.95;
 if(ms){gl.deleteFramebuffer(ms.f);gl.deleteRenderbuffer(ms.c);gl.deleteRenderbuffer(ms.d)}jeter(net);jeter(fond);jeter(ray);bl.forEach(jeter);
 const n=Math.min(4,gl.getParameter(gl.MAX_SAMPLES)),f=gl.createFramebuffer(),c=gl.createRenderbuffer(),d=gl.createRenderbuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.bindRenderbuffer(gl.RENDERBUFFER,c);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,HDR?gl.RGBA16F:gl.RGBA8,L,H);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,L,H);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);ms={f,c,d};
 net=cible(L,H);const cas=Math.max(2,Math.round(H/330));fond=cible(Math.ceil(L/cas),Math.ceil(H/cas),false);bl=[];for(let i=0,a=L/2,b=H/2;i<6;i++,a/=2,b/=2)bl.push(cible(a,b));ray=cible(L/4,H/4);
 placer()};
// Le cadre s'adapte à la forme de l'écran
const rect={x:0,y:0,w:0,h:0};
const placer=()=>{if(etroit){cam.F=.72;cam.hor=.44;boss.x=Math.min(110,asp*150);boss.z=-170;boss.e=4.7}else{cam.F=.94;cam.hor=.4;boss.x=Math.min(asp,2.2)*.5*.52/.94*(cam.z+100);boss.z=-100;boss.e=5}
 if(etroit){rect.w=Math.min(.92,.2*ratioTitre()/asp);rect.x=(1-rect.w)/2;rect.h=rect.w*asp/ratioTitre();rect.y=Math.min(.868,1-100/toile.clientHeight)-rect.h;/* Le boss s'arrête sous le titre */boss.e=Math.min(4.7,((rect.y-.035-cam.hor)*(cam.z-boss.z)/cam.F+cam.y)/64)}else{const wM=Math.min(.6,1.0/asp*1.02);rect.w=wM;rect.h=wM*asp/ratioTitre();rect.x=.035;rect.y=Math.min(.815,1-132/toile.clientHeight)-rect.h}
 section.style.setProperty('--sous',(1-rect.y)*100+'%');
 if(suite){const q=T2.r,k=ratioTitre(T2);if(etroit){q.w=Math.min(.84,rect.h*k/asp);q.x=(1-q.w)/2}else{q.w=Math.min(.38,.35*k/asp);q.x=.035}q.h=q.w*asp/k;q.y=(etroit?rect.y+rect.h:Math.min(.815,1-132/toile.clientHeight))-q.h;ouverture.style.setProperty('--sous2',(1-q.y)*100+'svh');batirTitre(T2)}
 dec=voulu();avance=dec/trajet();aligner();batirVillage();batirTitre()};
// Tout ce qui vit est compté sur le champ de bataille ; `dec` ne sert qu'à le dessiner
const ecran=(x,y,z)=>{const d=cam.z-z;return[.5+cam.F*(x-dec)/d/asp,cam.hor+cam.F*(y-cam.y)/d,d]};

/* ---------- Les données ---------- */
const CX=48;const planche=gl.createTexture();
const img=new Image();img.src=PLANCHE;await img.decode();{const c=await createImageBitmap(img,{premultiplyAlpha:'premultiply'});gl.bindTexture(gl.TEXTURE_2D,planche);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,c);for(const[a,b]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b)}
const hex=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)/255,(n>>8&255)/255,(n&255)/255]},lin=(h,k=1)=>hex(h).map(v=>v*v*k);
// Chaque boss change le temps qu'il fait
const TEMPS={
 dragon:{haut:lin('#141a52'),mil:lin('#b0406a'),bas:lin('#ff9a56'),csol:lin('#ffab5c',1.55),amb:lin('#8f8fce',.92),h1:lin('#3f6b34'),h2:lin('#93863a'),coeur:[2.2,.62,.1],feu:[3.2,1.35,.3],orage:.5},
 givre:{haut:lin('#0c1c4e'),mil:lin('#3c74b8'),bas:lin('#b4e2f2'),csol:lin('#cdeeff',.95),amb:lin('#96b4e6',.8),h1:lin('#4d7f8c'),h2:lin('#c4dce6'),coeur:[.2,.9,1.7],feu:[.28,.9,1.7],orage:.7},
 magma:{haut:lin('#1a1030'),mil:lin('#7c2140'),bas:lin('#ff6632'),csol:lin('#ff7a35',1.7),amb:lin('#96789e',.95),h1:lin('#3e4a38'),h2:lin('#7c4c34'),coeur:[2.8,.75,.08],feu:[3.6,1.1,.18],orage:1},
 ovni:{haut:lin('#120c44'),mil:lin('#6b3cb0'),bas:lin('#ff9ed0'),csol:lin('#ffb0e0',1.05),amb:lin('#a096e6',.95),h1:lin('#2f6a62'),h2:lin('#7c7cb4'),coeur:[.2,1.4,1.3],feu:[.35,1.3,1.3],orage:.4},
 squelette:{haut:lin('#0a1a30'),mil:lin('#2c7a6a'),bas:lin('#d2e88a'),csol:lin('#e6f59a',1.3),amb:lin('#8cb4b4',.95),h1:lin('#355f3c'),h2:lin('#8a9448'),coeur:[.5,1.8,.35],feu:[.6,1.7,.45],orage:.8}};
const ORDRE=['dragon','givre','magma','ovni','squelette'];
const cp=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Array.isArray(v)?[...v]:v]));let ciel=cp(TEMPS.dragon),vers=TEMPS.dragon,vitC=.6;
const glisser=dt=>{const k=1-Math.exp(-dt*vitC);for(const c in ciel)if(Array.isArray(ciel[c]))for(let i=0;i<3;i++)ciel[c][i]+=(vers[c][i]-ciel[c][i])*k;else ciel[c]+=(vers[c]-ciel[c])*k};

/* ---------- Géométrie ---------- */
const cube=(()=>{const o=[];for(const[n,u,v]of[[[0,0,1],[1,0,0],[0,1,0]],[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,0,-1],[-1,0,0],[0,1,0]],[[0,-1,0],[1,0,0],[0,0,1]]])for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])o.push(...[0,1,2].map(i=>(n[i]+u[i]*a+v[i]*b)/2),...n);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(o),gl.STATIC_DRAW);return b})();
const vao=(attrs,cubes)=>{const v=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(v);let l=0;if(cubes){gl.bindBuffer(gl.ARRAY_BUFFER,cube);for(const i of[0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)}l=2}gl.bindBuffer(gl.ARRAY_BUFFER,b);const pas=attrs.reduce((a,c)=>a+c,0)*4;let o=0;for(const n of attrs){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,pas,o);gl.vertexAttribDivisor(l,1);o+=n*4;l++}gl.bindVertexArray(null);return{v,b}};
const vP=vao([4,4,4,4]),vG=vao([4,4]),vH=vao([4]),vB=vao([4,4,4],true),vD=vao([4,4,2],true),vide=gl.createVertexArray();
const verser=(o,a,n)=>{gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.bufferData(gl.ARRAY_BUFFER,n===undefined?a:a.subarray(0,n),gl.DYNAMIC_DRAW)};
const NH=900;{const a=new Float32Array(NH*4);for(let i=0;i<NH;i++){const z=i<240?rnd(150,215):215-Math.pow(Math.random(),.7)*700,d=cam.z-z;a.set([rnd(-1.3,1.3)*d*1.05,0,z,Math.random()],i*4)}const s=[...Array(NH).keys()].sort((p,q)=>a[p*4+2]-a[q*4+2]);const b=new Float32Array(NH*4);s.forEach((p,i)=>b.set(a.subarray(p*4,p*4+4),i*4));verser(vH,b)}

/* ---------- Le village, en blocs ---------- */
const alea=g=>()=>{g=(g+0x6d2b79f5)|0;let t=Math.imul(g^(g>>>15),1|g);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const modele=(s,f,g=1)=>{const m=new Map(),al=alea(g),K=(x,y,z)=>(x+200)*160000+(y+20)*400+z+200;const P=(x,y,z,c,em=0,vent=0)=>m.set(K(x,y,z),[x,y,z,typeof c==='string'?hex(c):c,em,vent]);const T=(...c)=>hex(c[al()*c.length|0]);f(P,T,al);const o=[],a=(x,y,z)=>m.has(K(x,y,z));
 // Seules les cases qu'on peut voir d'ici sont gardées ; les creux sont plus sombres
 for(const[x,y,z,c,em,vent]of m.values()){if(a(x,y,z+1)&&a(x-1,y,z)&&a(x+1,y,z)&&a(x,y+1,z))continue;let n=0;for(const[i,j,k]of[[-1,0,1],[1,0,1],[0,1,1],[0,-1,1],[0,2,1],[-1,1,1],[1,1,1],[0,1,0]])if(a(x+i,y+j,z+k))n++;const k=em?1:1-n*.085;o.push([x*s,y*s+s/2,z*s,s,c[0]*k,c[1]*k,c[2]*k,em,vent])}return o};
const PAILLE=['#d8a84e','#c79440','#e3b963','#b98336','#cf9d48'],BOIS=['#7a4c2a','#6b4124','#8a5a34','#5d3820'],TORCHIS=['#d9c6a0','#cdb88f','#e2d2b0','#c2ab82'],FLAMME=['#ffd84a','#ff9a2e','#fff1a8','#ff6a22'];
const feuDe=(P,T,al,x0,y0,z0,r,h,em=2.6,C=FLAMME)=>{for(let y=0;y<h;y++){const q=r*(1-y/h);for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++)if(Math.hypot(x,z)<=q+al()*.8-.2)P(x0+x,y0+y,z0+z,T(...C),em)}};
const M={
 hutte:modele(5,(P,T)=>{for(let y=0;y<11;y++)for(let x=-14;x<=14;x++)for(let z=-14;z<=14;z++){const d=Math.hypot(x,z);if(d<=14&&d>12){const porte=Math.abs(x)<=3&&y<9&&z>0;if(porte&&Math.abs(x)<3&&y<8)P(x,y,z-1,T('#ff9a3c','#ffb14e'),1.1);else P(x,y,z,porte||y===10||x%6===0?T(...BOIS):T(...TORCHIS))}}
  for(let y=0;y<27;y++){const r=18*(1-y/27)+.6;for(let x=-19;x<=19;x++)for(let z=-19;z<=19;z++){const d=Math.hypot(x,z);if(d<=r&&d>r-2.2)P(x,y+9,z,y%7===6||y>24?T(...BOIS):T(...PAILLE))}}for(let y=0;y<4;y++)P(0,35+y,0,T(...BOIS))},3),
 longue:modele(5,(P,T)=>{for(let y=0;y<12;y++)for(let x=-26;x<=26;x++)for(const z of[8,-8])if(z>0){const porte=Math.abs(x-10)<=4&&y<10;if(porte&&Math.abs(x-10)<4&&y<9)P(x,y,z-1,T('#ff9a3c','#ffb14e'),1.1);else if(y>4&&y<9&&(Math.abs(x+12)<2||Math.abs(x+20)<2))P(x,y,z,T('#ffb14e','#ffc766'),1.4);else P(x,y,z,porte||x%9===0||y===11?T(...BOIS):T(...TORCHIS))}
  for(let x=-26;x<=26;x+=52)for(let y=0;y<24;y++)for(let z=-8;z<=8;z++)if(y<12||Math.abs(z)<=(24-y)*.75)P(x,y,z,T(...BOIS));
  for(let i=0;i<=12;i++)for(let x=-29;x<=29;x++){const z=11-i;P(x,10+Math.round(i*1.35),z,x%14===0||i===12?T(...BOIS):T(...PAILLE));P(x,11+Math.round(i*1.35),z,x%14===0||i===12?T(...BOIS):T(...PAILLE))}
  for(const x of[-29,29])for(let k=-4;k<=8;k++){P(x+Math.sign(x),24+k,Math.round(k*.7),T(...BOIS));P(x+Math.sign(x),24+k,-Math.round(k*.7),T(...BOIS))}
  for(const cx of[-5,1,18])for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){const d=Math.hypot(x,y);if(d<=3.3)P(cx+x,6+y,9,d<1.2?'#f2c84a':d>2.5?'#e9eefb':(cx===1?'#2c4aa8':'#c8283c'))}},5),
 tour:modele(5,(P,T,al)=>{for(let y=0;y<34;y++)for(const x of[-8,-7,7,8])for(const z of[-6,6])P(x,y,z,T(...BOIS));for(let y=0;y<32;y++){const x=Math.round(-7+(y%16)*.93);P(y%32<16?x:-x,y,6,T(...BOIS))}
  for(let x=-10;x<=10;x++)for(let z=-9;z<=9;z++)P(x,34,z,T(...BOIS));for(let x=-10;x<=10;x++)for(let y=0;y<6+(x&1);y++)for(const z of[9,-9])P(x,35+y,z,T(...BOIS));
  feuDe(P,T,al,0,40,2,3,7);for(let y=0;y<9;y++)for(const x of[-9,9])P(x,41+y,0,T(...BOIS));for(let y=0;y<13;y++){const r=12*(1-y/13);for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++)if(Math.max(Math.abs(x),Math.abs(z))<=r&&Math.max(Math.abs(x),Math.abs(z))>r-2)P(x,49+y,z,T(...PAILLE))}},7),
 pieux:modele(5,(P,T,al)=>{for(let i=-9;i<=9;i++){const h=17+(al()*5|0);for(let y=0;y<h;y++)for(let x=0;x<3;x++)for(let z=0;z<2;z++)if(y<h-2||x===1)P(i*3+x,y,z,y>h-4?T('#c79a62','#b98852'):T(...BOIS))}for(let x=-28;x<=29;x++)P(x,10,2,T('#5d3820','#4d2e1a'))},9),
 chene:modele(5,(P,T,al)=>{for(let y=0;y<18;y++)for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)if(Math.hypot(x,z)<=(y<3?3.4:2.4))P(x,y,z,T('#5a3a22','#4a2f1c','#69452a'));for(const[X,Y,Z,r]of[[0,29,0,12],[-10,23,2,8],[10,24,1,8.5],[-4,37,0,8],[6,35,-2,8]])for(let x=-13;x<=13;x++)for(let y=-13;y<=13;y++)for(let z=-13;z<=13;z++){const d=Math.hypot(x,y*1.1,z)+al()*1.4;if(d<=r&&d>r-3)P(X+x,Y+y,Z+z,y>r*.3?T('#7fae3e','#93bf4a','#6d9e38'):y>-r*.3?T('#4f8232','#5d9138','#47772e'):T('#2f5a2a','#386628'))}},11),
 sapin:modele(6,(P,T)=>{for(let y=0;y<6;y++)for(let x=-1;x<=1;x++)P(x,y,1,'#4a2f1c');for(let y=0;y<34;y++){const r=(11-(y%9)*.55)*(1-y/36)+.4;for(let x=-11;x<=11;x++)for(let z=-11;z<=11;z++){const d=Math.hypot(x,z);if(d<=r&&d>r-2)P(x,5+y,z,y%9<2?T('#234a34','#1e4230'):T('#2f6242','#37704a','#2a5a3c'))}}},13),
 banniere:modele(4,(P,T)=>{for(let y=0;y<50;y++)for(const x of[0,1])P(x,y,0,T(...BOIS));for(let x=-1;x<18;x++)P(x,46,1,T(...BOIS));for(const[x,y]of[[0,50],[1,50],[0,51],[1,51],[0,52]])P(x,y,0,'#f2c84a');
  const L=['.####.','#.....','#.....','#..##.','#...#.','#...#.','.####.'];for(let y=0;y<30;y++)for(let x=1;x<17;x++){if(y>26&&Math.abs(x-9)<(y-26)*1.8)continue;const bord=x===1||x===16||y===1;let c=bord?hex('#f2c84a'):T('#c8203a','#bd1c35');const l=L[Math.floor((y-7)/1.6)]?.[Math.floor((x-3)/1.9)];if(y>=7&&l==='#')c=hex('#f8f4e8');P(x,45-y,1,c,0,(y+1)*.8+x*.2)}},15),
 brasero:modele(4,(P,T,al)=>{for(let y=0;y<9;y++)for(const s of[-1,1])P(s*Math.round(4-y*.3),y,s,T('#3a3f52','#2e3346'));for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++)if(Math.hypot(x,z)<4.6){P(x,9,z,T('#3a3f52','#4a5068'));if(Math.hypot(x,z)>3.3)P(x,10,z,T('#4a5068','#5b627c'))}feuDe(P,T,al,0,11,0,3,9)},17),
 // Le grand feu du soir : des pierres en rond, des bûches croisées, des troncs couchés pour s'asseoir
 foyer:modele(4,(P,T,al)=>{for(let i=0;i<22;i++){const a=i/22*PI*2,X=Math.round(Math.cos(a)*12),Z=Math.round(Math.sin(a)*8);for(let x=0;x<3;x++)for(let y=0;y<2+(i%2);y++)for(let z=0;z<2;z++)P(X+x,y,Z+z,T('#6f7484','#8a90a4','#5d6273'))}for(let k=-9;k<=9;k++)for(const s of[-1,1])for(let e=0;e<2;e++)P(k,2+e+Math.max(0,Math.round(8-Math.abs(k-s*5)*.9)),s*2,T(...BOIS));const F=['#ff8a1e','#ff6a22','#e8481c','#ffb43a'];feuDe(P,T,al,0,3,0,7,24,1.5,F);feuDe(P,T,al,-5,3,2,4,15,1.7,F);feuDe(P,T,al,5,3,2,4,13,1.7,F);feuDe(P,T,al,0,3,5,3,12,2.2);for(const X of[-34,24])for(let x=0;x<14;x++)for(let y=0;y<4;y++)for(let z=0;z<4;z++)if((y%3||z%3))P(X+x,y,z+4,x===0||x===13?T('#d9b98a','#c9a574'):T(...BOIS))},27),
 pierre:modele(6,(P,T,al)=>{for(let y=0;y<21;y++){const r=4.6-Math.abs(y-7)*.13-(y>17?(y-17)*.8:0);for(let x=-5;x<=5;x++)for(let z=-3;z<=3;z++)if(Math.hypot(x,z*1.5)<=r+al()*.35)P(x+(y>12?1:0),y,z,y<3||al()<.05?T('#55703c','#4c6536'):T('#6f7484','#676c7c','#777c8c','#6b7080'))}},19),
 meule:modele(5,(P,T)=>{for(let y=0;y<13;y++)for(let x=-9;x<=9;x++)for(let z=-9;z<=9;z++){const d=Math.hypot(x,z);const r=9*Math.sqrt(1-y/13.5);if(d<=r&&d>r-2)P(x,y,z,T(...PAILLE))}},21),
 colline:modele(15,(P,T,al)=>{const H=(x,z)=>15*Math.pow(Math.max(0,1-Math.hypot(x/46,z/24)),.62);for(let x=-46;x<=46;x++)for(let z=-10;z<=24;z++){const h=Math.floor(H(x,z)+al()*.35);for(let y=Math.max(0,h-2);y<=h;y++)if(H(x,z)>0)P(x,y,z,h>9&&al()<.2?T('#8b90a4','#7c8196'):T('#5d8038','#557636','#6b8c3e','#4d6c32'))}
  for(let x=-24;x<=24;x++){const z=Math.round(9*Math.sqrt(Math.max(0,1-(x/25)**2))),h=Math.floor(H(x,z));for(let y=0;y<4+(x&1);y++)P(x,h+y,z,T(...BOIS))}
  for(const[X,r,k]of[[-14,5,9],[-3,7,14],[9,5,10],[17,4,8]]){const h=Math.floor(H(X,2));for(let y=0;y<4;y++)for(let x=-r+1;x<r;x++)P(X+x,h+y,5,Math.abs(x)<2&&y<3?T('#ffb14e','#ffc766'):T(...TORCHIS),Math.abs(x)<2&&y<3?1.5:0);for(let y=0;y<k;y++)for(let x=-r-1;x<=r+1;x++)if(Math.abs(x)<=(r+1)*(1-y/k))for(let z=0;z<3;z++)P(X+x,h+4+y,5-z,T(...PAILLE))}},23)};
// Où chaque chose est posée : largeur de l'écran de -1 à 1, distance, taille, et la fumée de son toit
const POSES=[['colline',-.52,1950,1,0,1],['colline',.95,2300,.8,0,0],['longue',-.6,1040,1,1,1],['hutte',-.98,980,1.05,1,0],['hutte',-.17,1120,1.08,1,1],['hutte',-.8,1330,1.1,1,0],['hutte',.14,1420,1.15,1,0],['longue',.9,1230,1.05,1,1],['tour',-.36,1210,1.05,0,1],['tour',.97,960,1,0,0],['hutte',-.4,1540,1.15,1,0],['hutte',-1.02,1500,1.1,0,0],
 ['chene',1.03,760,1.05,0,1],['chene',-1.05,800,1,0,0],['chene',.03,1060,.95,0,0],['chene',.8,1500,1.2,0,0],['chene',-.7,1600,1.2,0,0],
 ...[-1.08,-.93,-.66,-.27,-.06,.27,.4,.55,.7,1.05].map((u,i)=>['sapin',u,1660+(i*137)%240,1.15+(i%3)*.18,0,i%4===0]),
 ...[-1.1,-.86,-.62,-.38,-.14,.1,.34,.58,.82,1.06].map(u=>['pieux',u,1800,1.32,0,1]),
 ['banniere',-1,560,1,0,0],['banniere',-.71,860,1.05,0,0],['banniere',-.03,840,1.05,0,1],['banniere',.86,600,1.05,0,1],['brasero',.76,470,1,0,0],['brasero',-.45,880,1.2,0,1],['brasero',.23,860,1.1,0,0],['pierre',.93,520,1,0,0],['pierre',.79,680,1.15,0,1],['pierre',.98,640,1.2,0,0],['meule',-.83,930,1,0,0],['meule',.1,960,1,0,0]];
// Plus loin à droite, le village des vocaux : [modèle, place à l'écran à l'arrivée, distance, taille, fumée, sur téléphone]
const POSES2=[['foyer',-.33,720,1.25,0,1],['tour',.56,1180,1.05,0,1],['longue',-.62,1090,1,1,1],['hutte',-.24,1010,1.08,1,1],['hutte',.02,1240,1.1,1,0],['hutte',.42,930,1.05,1,1],['longue',.78,1060,1,1,1],['chene',1.02,760,1.05,0,1],['chene',-1.04,820,1,0,0],['chene',.24,1160,1,0,1],
 ['banniere',-.09,820,1,0,1],['banniere',.33,800,1.05,0,1],['banniere',.93,600,1,0,0],['brasero',-.02,770,1.15,0,1],['brasero',.22,770,1.15,0,1],['brasero',-.98,560,1,0,0],['pierre',.62,640,1.1,0,0],['pierre',.74,560,1,0,0],['meule',-.44,900,1,0,0],['meule',.56,860,1,0,0],
 // Entre les deux, une clairière qu'on traverse
 ['chene',-2.05,700,1.05,0,1],['pierre',-1.72,620,1.15,0,1],['banniere',-1.62,700,1.05,0,1],['hutte',-1.42,960,1.05,1,1],['meule',-1.25,820,1,0,0],['brasero',-1.38,700,1.1,0,1]];
// Au loin, la forêt et la palissade continuent
const LOIN=[...[1.24,1.4,1.55,1.72,1.88,2.05,2.2,2.36].map((u,i)=>['sapin',u,1660+(i*137)%240,1.15+(i%3)*.18,0,i%4===0]),...[1.3,1.54,1.78,2.02,2.26,2.5].map(u=>['pieux',u,1800,1.32,0,1]),['colline',1.75,2300,.85,0,1],['hutte',1.5,1500,1.1,0,0],['longue',1.95,1420,1.1,0,1]];
const vS=vao([4,4,2],true),vS2=vao([4,4,2],true);let nS2=0;let nS=0,toits=[],foyers=[],pieds=[];
const batirVillage=()=>{toits=[];foyers=[];pieds=[];nS=planter(vS,suite?[...POSES,...LOIN]:POSES,0);nS2=suite?planter(vS2,POSES2,trajet()):0};
const planter=(ou,poses,la)=>{const o=[];poses.forEach(([m,u,d,k,fume,tel],n)=>{if(etroit&&!tel)return;const x=u*d*asp*.5/cam.F+la,z=cam.z-d;for(const v of M[m])o.push(x+v[0]*k,v[1]*k,z+v[2]*k,v[3]*k,v[4],v[5],v[6],v[7],v[8],n*1.7);
 if(fume)toits.push([x+(m==='longue'?60*k:0),(m==='longue'?135:180)*k,z]);if(m==='brasero')foyers.push([x,70*k,z,1]);if(m==='tour')foyers.push([x,225*k,z,1.3]);if(m==='foyer')foyers.push([x,60*k,z,3]);const l={hutte:190,longue:300,tour:110,chene:190,sapin:110,pierre:60,meule:95,brasero:36,banniere:22,foyer:120}[m];if(l)pieds.push([x,z,l*k,{hutte:180,longue:140,tour:300,chene:210,sapin:220,pierre:120,meule:60,brasero:80,banniere:200,foyer:40}[m]*k])});
 verser(ou,new Float32Array(o));return o.length/10};
const pVillage=prog(CAM+`layout(location=0)in vec3 aC;layout(location=1)in vec3 aN;layout(location=2)in vec4 aP;layout(location=3)in vec4 aK;layout(location=4)in vec2 aR;uniform float t,uDec;out vec3 n;out vec3 w;flat out vec4 k;out float hb;
void main(){n=aN;w=aP.xyz+aC*aP.w;w.x-=uDec;if(aR.x>0.){float q=t*2.6-aR.x*.22+aR.y;float a=min(aR.x,16.)*.32;w.x+=sin(q)*a*.9+a*.5;w.z+=cos(q*.9)*a*1.3;n=normalize(vec3(-cos(q)*.55,0.,1.));}k=aK;hb=w.y;gl_Position=proj(w);}`,
LUM+`in vec3 n;in vec3 w;flat in vec4 k;in float hb;out vec4 o;uniform float uCamZ,t;void main(){vec3 N=normalize(n),b=k.rgb*k.rgb,c;if(k.a>.01)c=b*k.a*(.84+.16*sin(t*9.+w.x*.21)*sin(t*6.1+w.y*.17));else{float bas=smoothstep(-10.,70.,hb);c=b*(uAmb*(.62+.45*max(N.y,0.)+.38*max(N.z,0.))*mix(.6,1.,bas)+uCsol*(1.05*pow(max(0.,dot(N,normalize(vec3(uSoleil.x+.35,uSoleil.y+.35,-.1)))),1.1)+.10*max(N.z,0.))+vec3(.3,.27,.22)*(max(N.z,0.)+.5*max(N.y,0.))+feux(w,N,.3)*1.1);}o=vec4(mix(c,brume(c,uCamZ-w.z),.6),1.);}`);
// L'ombre d'une chose posée au sol
const texDome=gl.createTexture();{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.fillStyle='#000';x.beginPath();x.moveTo(3,32);x.lineTo(5,18);x.lineTo(16,1);x.lineTo(27,18);x.lineTo(29,32);x.fill();gl.bindTexture(gl.TEXTURE_2D,texDome);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,c);for(const[p,q]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,q)}

/* ---------- Les titres en blocs ---------- */
const T1={v:vao([4,4,4],true),n:0,W:1,H:1,entree:0,mode:'',r:rect,mots:()=>etroit?['Les','Gaulois']:['Les Gaulois']},T2={v:vao([4,4,4],true),n:0,W:1,H:1,entree:0,mode:'',r:{x:0,y:0,w:0,h:0},mots:()=>motsDesVocaux()};let coupT=9;
// L'étendard des vocaux porte le titre écrit dans la page
const motsDesVocaux=()=>{const m=(document.getElementById('vocaux-titre')?.textContent||'').trim();return m.startsWith('On joue')?['On joue','ensemble,','en vocal']:m?[m.replace(/ en vocal$/,''),'en vocal']:['En vocal']};
const pTitre3=prog(CAM+`layout(location=0)in vec3 aC;layout(location=1)in vec3 aN;layout(location=2)in vec4 aP;layout(location=3)in vec4 aK;layout(location=4)in vec4 aL;uniform vec4 uO;uniform float t,uCoup,uEntree,uTissu,uHt;out vec3 n;out vec3 w;flat out vec4 k;out vec2 fa;flat out float eclat;
void main(){vec3 p=aP.xyz+aC*vec3(1.,1.,aL.y);n=aN;k=aK;fa=abs(aN.x)>.5?aC.zy:abs(aN.y)>.5?aC.xz:aC.xy;eclat=0.;
 if(aL.z>.5){}else if(uTissu>.5){float bas=1.-aP.y/uHt,q=aP.x*.085-t*2.5,e=smoothstep(0.,1.,clamp(uEntree*1.1,0.,1.));float am=(.35+bas*1.5)*(1.+2.6*exp(-uCoup*2.));p.z+=sin(q)*am*2.6+sin(q*2.3+bas*2.)*bas*.9;p.y+=cos(q*.7)*am*.55;n=normalize(aN+vec3(-cos(q)*.3*am*step(.5,aN.z),0.,0.));if(bas>e){p.y=uHt*(1.-e)+cos(q*.7)*.5;}}
 else{float e=clamp(uEntree*1.5-aL.x*.11,0.,1.);float c=1.70158;float b=1.+(c+1.)*pow(e-1.,3.)+c*pow(e-1.,2.);p.y+=(1.-b)*70.;if(e<=0.)p.y+=900.;float s=clamp(uCoup*2.6-aL.x*.16,0.,1.);p.y+=sin(s*3.14159)*4.5;p.z+=sin(s*3.14159)*5.;eclat=sin(s*3.14159);p.y+=sin(t*1.3+aL.x*.7)*.22;}
 w=uO.xyz+p*uO.w;gl_Position=proj(w);}`,
LUM+`in vec3 n;in vec3 w;flat in vec4 k;in vec2 fa;flat in float eclat;out vec4 o;uniform vec3 uCoeur;uniform float t,uTissu;void main(){vec3 N=normalize(n),b=k.rgb*k.rgb;float jo=mix(.8,1.,smoothstep(.5,.4,max(abs(fa.x),abs(fa.y))));vec3 c=b*jo*(uAmb*(.5+.55*max(N.y,0.)+.42*max(N.z,0.))+uCsol*(.95*pow(max(0.,dot(N,normalize(vec3(uSoleil.x+.3,uSoleil.y+.5,.12)))),1.2)+.36*max(N.z,0.)*(uTissu>.5?1.+N.x*1.8:1.))+vec3(uTissu>.5?.26:.42)*max(N.z,0.));
 if(k.a>.5)c=uCoeur*(.9+.6*sin(t*2.2+w.x*.012));c+=uCoeur*eclat*.35*max(N.z,0.);o=vec4(c,1.);}`);
const mesurerTitre=T=>{const lignes=T.mots(),c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true}),F='700 40px "GAL Pixels"',B=5,HL=31;g.font=F;const lw=lignes.map(l=>g.measureText(l).width);return{lignes,c,g,F,B,HL,lw,W:Math.ceil(Math.max(...lw))+2*B,Hh:lignes.length*HL+2*B}},ratioTitre=(T=T1)=>{const m=mesurerTitre(T);return m.W/m.Hh};
const batirTitre=(E=T1)=>{const rect=E.r,cle=E.mots().join()+Math.round(rect.w*asp*300+rect.y*300);if(cle===E.mode)return;if(!E.mode)E.entree=0;E.mode=cle;const{lignes,c,g,F,B,HL,lw,W,Hh}=mesurerTitre(E);c.width=W;c.height=Hh;const lettre=new Int16Array(W*Hh).fill(-1);let n=0;
 lignes.forEach((l,r)=>{let X=(W-lw[r])/2;for(const ch of l){g.font=F;const cw=g.measureText(ch).width;if(ch!==' '){g.clearRect(0,0,W,Hh);g.fillStyle='#fff';g.fillText(ch,Math.round(X),B+28+r*HL);const d=g.getImageData(0,0,W,Hh).data;for(let i=0;i<W*Hh;i++)if(d[i*4+3]>120)lettre[i]=n;n++}X+=cw}});
 const o=[],al=alea(4),T=(...a)=>hex(a[al()*a.length|0]),L=(x,y)=>x<0||y<0||x>=W||y>=Hh?-1:lettre[y*W+x],ajout=(x,y,z,ep,col,em,l,fixe=0)=>o.push(x-W/2+.5,Hh-y-.5,z,al(),...col,em,l,ep,fixe,0);
 {for(let y=0;y<Hh+3;y++)for(let x=0;x<W;x++){const dent=y>=Hh-1&&(Math.floor(x/7)%2);if(dent&&y>Hh-1)continue;const l=L(x,y),om=L(x-1,y-1)>=0||L(x,y-1)>=0,bord=y===1||y===Hh-3||x===1||x===W-2;const col=l>=0?T('#e9e4d6','#e2dccb'):om?hex('#6e0f20'):bord?T('#f2c84a','#e6b93c'):T('#c8203a','#c01d37','#cf2440');ajout(x,y,l>=0?.5:0,l>=0?2:1,col,0,l<0?0:l)}for(let x=-7;x<W+7;x++)for(const y of[-2,-1])ajout(x,y,-1,3,T('#8a5a34','#7a4c2a','#6b4124'),0,0,1);const bas=Hh+Math.ceil((cam.y+(rect.y-cam.hor)*950/cam.F)/(rect.w*asp*950/cam.F/W));for(const X of[-6,W+2])for(let y=-9;y<bas;y++)for(let x=0;x<4;x++){if(y<-5&&(y<-7?x<1||x>2:0))continue;ajout(X+x,y,-2,4,y<-4?T('#f2c84a','#e6b93c'):y%17===3?hex('#f2c84a'):x===0?hex('#5d3820'):T('#8a5a34','#7a4c2a','#6b4124'),0,0,1)}}
 E.W=W;E.H=Hh;E.n=o.length/12;verser(E.v,new Float32Array(o))};

/* ---------- Le boss ---------- */
let nb=0,bd=null,cols=[],vivants=0,total=0,etat='attend',te=0,rang=0,nomBoss='',flash=0,recul=0,penche=0,tassement=0,regard=0,regardVoulu=0,prochainSaut=9,sautT=-1,hBoss=0;
const spriteBoss=gl.createTexture();
const poserBoss=id=>{const b=D.boss.find(b=>b.id===id),W=CX,HH=64;nomBoss=b.titre;const pl=[...b.c].map(c=>c==='.'?-1:c.charCodeAt(0)-48),corps=[...b.nu].map(c=>c==='1');
 const dist=(f)=>{const d=new Float32Array(W*HH);for(let i=0;i<W*HH;i++)d[i]=f(i)?99:0;const g=(x,y)=>x<0||y<0||x>=W||y>=HH?0:d[y*W+x];for(let y=0;y<HH;y++)for(let x=0;x<W;x++)if(d[y*W+x])d[y*W+x]=Math.min(d[y*W+x],g(x-1,y)+1,g(x,y-1)+1,g(x-1,y-1)+1.4,g(x+1,y-1)+1.4);for(let y=HH-1;y>=0;y--)for(let x=W-1;x>=0;x--)if(d[y*W+x])d[y*W+x]=Math.min(d[y*W+x],g(x+1,y)+1,g(x,y+1)+1,g(x+1,y+1)+1.4,g(x-1,y+1)+1.4);return d};
 const dc=dist(i=>corps[i]&&pl[i]>=0),da=dist(i=>pl[i]>=0),ep=new Float32Array(W*HH);for(let i=0;i<W*HH;i++)if(pl[i]>=0)ep[i]=corps[i]?1+Math.sqrt(Math.min(dc[i],13))*2.35:Math.min(3.4,.9+da[i]*.8);
 const a=[];cols=[];vivants=0;let i0=0,x0=0,y0=0;const vif=c=>{const[r,g,bb]=c;return b.id==='givre'?bb>.85&&r<.72&&g>.72&&!(b.nu[i0]==='1'&&y0>14&&y0<33&&x0>12&&x0<36):b.id==='ovni'?g>.8&&bb>.7&&r<.6:b.id==='squelette'?false:r>.92&&g>.42&&bb<.5&&(g>.72||b.id==='magma')};
 for(let y=0;y<HH;y++)for(let x=0;x<W;x++){const i=y*W+x;if(pl[i]<0)continue;i0=i;x0=x;y0=y;const c=hex(b.pal[pl[i]]),e=(X,Y)=>X<0||Y<0||X>=W||Y>=HH?0:ep[Y*W+X];const gx=e(x-1,y)-e(x+1,y),gy=e(x,y+1)-e(x,y-1),m=Math.hypot(gx,gy,1.7),lum=c[0]+c[1]+c[2];
  cols.push({k:a.length/12,x:x-W/2+.5,y:63.5-y,z:ep[i],c,v:true,em:vif(c)&&lum>1&&(y<33||!corps[i])});a.push(x-W/2+.5,63.5-y,ep[i],1,...c,b.id!=='dragon'&&y>19&&y<23&&(x===28||x===29||b.id!=='magma'&&(x===18||x===19))?.8:vif(c)&&(y<33||!corps[i])?1:0,gx/m,gy/m,1.7/m,Math.random());vivants++}
 total=vivants;for(let i=0;i<W*HH;i++)if(dc[i]>2.6&&corps[i]){a.push(i%W-W/2+.5,63.5-(i/W|0),Math.max(.8,ep[i]-2.6),1,1,1,1,2,0,0,1,Math.random())}
 bd=new Float32Array(a);nb=bd.length/12;verser(vB,bd);
 const px=new Uint8Array(W*HH*4);pl.forEach((v,i)=>{if(v>=0)px.set([0,0,0,255],i*4)});gl.bindTexture(gl.TEXTURE_2D,spriteBoss);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,W,HH,0,gl.RGBA,gl.UNSIGNED_BYTE,px);for(const[p,q]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,q);
 vers=TEMPS[id];$('boss-nom').textContent=nomBoss;vie()};
const FIN=.5;const vie=()=>{const v=total?bo((vivants/total-FIN)/(1-FIN)):1;$('boss-vie').style.transform=`scaleX(${v})`;return v};
const monde=c=>[boss.x+c.x*boss.e+penche*c.y*c.y/64*boss.e,hBoss+c.y*boss.e,boss.z+c.z*boss.e];

/* ---------- Ce qui vole ---------- */
const MB=3600,blocs=[],bufD=new Float32Array(MB*10),grains=[],bufG=new Float32Array(2600*8);
const bloc=(p,v,s,c,em,d)=>{if(blocs.length>=MB)blocs.shift();blocs.push({x:p[0],y:p[1],z:p[2],u:v[0],v:v[1],w:v[2],s,c,em,d,t:0,a:rnd(6),b:rnd(6),va:rnd(-9,9),vb:rnd(-9,9)})};
const grain=(x,y,z,u,v,w,s,c,a,d,g=0,gs=0)=>{if(grains.length<2500)grains.push({x,y,z,u,v,w,s,c,a,d,g,gs,t:0})};
const poussiere=(x,z,n,k=1)=>{for(let i=0;i<n;i++){const a=rnd(PI*2),v=rnd(10,60)*k;grain(x+rnd(-6,6),rnd(1,5),z+rnd(-3,3),Math.cos(a)*v,rnd(6,34)*k,Math.sin(a)*v*.4,rnd(5,12)*k,[.62,.5,.42],rnd(.16,.36),rnd(.5,1.2),-14,9*k)}};
const feu=[],ondes=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];let io=0;const eclair=(x,y,z,r,c,d)=>{if(feu.length>5)feu.shift();feu.push({x,y,z,r,c,d,t:0})};const onde=(x,z,f)=>{ondes[io=(io+1)%3]=[x,z,0,f]};
let blanc=0,foudre=0,anneau=[0,0,0,0];
const toucher=(g,fort)=>{const v=cols.filter(c=>c.v);if(!v.length||etat!=='combat')return;const cible=g.cible.v?g.cible:v[Math.random()*v.length|0],r=fort?5.2:3.9;const p=monde(cible);
 for(const c of v){const d=Math.hypot(c.x-cible.x,c.y-cible.y);if(d<r+rnd(-1,.8)){c.v=false;vivants--;bd[c.k*12+3]=0;const q=monde(c);if(Math.random()<.5)bloc(q,[-rnd(10,120)+rnd(-20,50),rnd(10,130),rnd(20,110)],boss.e*rnd(.6,.95),c.c,0,rnd(.9,1.7))}}
 gl.bindBuffer(gl.ARRAY_BUFFER,vB.b);gl.bufferData(gl.ARRAY_BUFFER,bd,gl.DYNAMIC_DRAW);
 for(let i=0,m=fort?18:12;i<m;i++){const a=rnd(PI*2),s=rnd(80,420);bloc([p[0]-8,p[1],p[2]+14],[Math.cos(a)*s-60,Math.sin(a)*s+60,rnd(0,200)],rnd(1.6,4),ciel.feu.map(c=>c*.7+.4),rnd(1.4,3),rnd(.25,.75))}
 {const deja=feu.length;eclair(p[0]-30,p[1],p[2]+60,300,ciel.feu.map(c=>c*(fort?1.2:1)/(1+deja*1.3)),.34)}flash=Math.max(flash,Math.min(.5,flash+.22));recul=fort?.055:.032;
 if(vie()<=0)tomber()};
/* Le coup de grâce : une épée géante tombe des nuages, fend le boss en deux, et sa lumière descend réveiller le suivant */
const PLANTE=.85,UE=6,forger=f=>{const o=[],al=alea(9),c=(a,k=1)=>hex(a).map(v=>v*v*k);f((x,y,z,col,em)=>o.push([x*UE,y*UE,z*UE,col,em]),c,al);return o};
const ACIER=(c,al,cl)=>cl?c(al()<.2?'#dfe8ff':'#c3cfee',.85):c(al()<.2?'#8e9cc8':'#7886b4',.7),OR=(c,k)=>c(k>0?'#ffe58a':k<0?'#a8761e':'#eab53a'),CHENE=(c,al)=>c(['#7a4c2a','#8a5a34','#6b4124'][al()*3|0],1.15);
const FORMES={
 epee:forger((P,c,al)=>{for(let y=-6;y<44;y++){const l=y<0?Math.max(0,4+Math.floor(y*.7)):4;for(let x=-l;x<=l;x++){const b=Math.abs(x)===l,rune=x===0&&y>6&&y<39&&y%6<4;P(x,y,b?0:Math.abs(x)<2?1:.5,rune?null:b?c('#ffffff',1.5):ACIER(c,al,x<0),1)}}
  for(let x=-11;x<=11;x++)for(let y=44;y<48;y++){if(Math.abs(x)>9&&(y===44||y===47))continue;P(x,y+(Math.abs(x)>7?-1:0),1.5,OR(c,y===47?1:y===44?-1:0),1)}
  for(let y=48;y<55;y++)for(let x=-1;x<=1;x++)P(x,y,1,c((y+x)%3?'#8a1f30':'#d8a23a',.8),1);for(let y=55;y<60;y++)for(let x=-2;x<=2;x++)if(Math.abs(x)+Math.abs(y-57)<4)P(x,y,1.5,x===0&&y===57?null:OR(c,0),1)}),
 // Une masse de fer cerclée d'or
 marteau:forger((P,c,al)=>{for(let y=0;y<19;y++)for(let x=-20;x<=20;x++){const a=Math.abs(x);if(a>18&&(y<2||y>16)||a>19&&(y<3||y>15))continue;const cercle=a===12||a===13,croix=a<6&&Math.abs(y-9)<6&&(a+Math.abs(y-9)===5||a+Math.abs(y-9)===2||a+Math.abs(y-9)===0);P(x,y,a>13?2:cercle?2.6:1.6,croix?null:cercle?OR(c,y>15?1:y<3?-1:0):y>16?c('#e8eeff',1.1):y<2?c('#56628e',.7):ACIER(c,al,y>10&&al()<.8||x<-13),1)}
  for(let y=19;y<56;y++)for(let x=-1;x<=1;x++)P(x,y,.5,y<22||y>52?OR(c,x<0?1:0):y>40&&(y+x)%3===0?c('#8a1f30',.9):CHENE(c,al),1);for(let y=56;y<60;y++)for(let x=-2;x<=2;x++)P(x,y,1,OR(c,y===59?1:0),1)}),
 // Une hache à deux tranchants, tenue par son centre
 hache:forger((P,c,al)=>{for(let y=-40;y<13;y++)for(let x=-1;x<=1;x++)P(x,y,0,y<-37||y>10?OR(c,0):y<-24&&(y+x+99)%3===0?c('#8a1f30',.9):CHENE(c,al),1);
  for(let x=-17;x<=17;x++)for(let y=-17;y<=17;y++){const a=Math.abs(x);if(a<2)continue;const hh=4+Math.pow(a/16,1.7)*12;const R=a*a+y*y*.32;if(Math.abs(y)>hh||R>262)continue;const bord=R>205;P(x,y,bord?.4:1,bord?c('#f4f7ff',1.0):a<5?OR(c,y>1?1:0):a===8&&Math.abs(y)<4?null:Math.abs(y)>hh-1.3?c('#5d6a98',.8):ACIER(c,al,y>0),1)}for(let x=-2;x<=2;x++)for(let y=-3;y<=3;y++)P(x,y,1.6,x===0&&Math.abs(y)<2?null:OR(c,0),1)}),
 lance:forger((P,c,al)=>{for(let y=-5;y<17;y++){const l=y<0?Math.max(0,Math.floor((y+6)*.55)):y<9?3:Math.max(1,3-Math.floor((y-8)*.45));for(let x=-l;x<=l;x++)P(x,y,Math.abs(x)===l?0:.6,x===0&&y>0&&y<12?null:Math.abs(x)===l?c('#f4f7ff',1.0):ACIER(c,al,x<0),1)}for(let y=17;y<20;y++)for(let x=-2;x<=2;x++)P(x,y,1,OR(c,y===19?1:0),1);for(let y=20;y<50;y++)for(let x=0;x<2;x++)P(x-.5,y,0,y%11===0?OR(c,0):CHENE(c,al),1);for(let y=0;y<9;y++)for(let x=1;x<13-Math.abs(y-4)*1.1;x++)P(x+.5,y+39,0,c(y===0||y===8?'#f2c84a':'#d0203c',.95),1)}),
 // Le carnyx, la trompe de guerre des Gaulois, à tête de sanglier
 carnyx:forger((P,c,al)=>{for(let y=-3;y<17;y++)for(let x=-1;x<=1;x++)P(x,y,0,y%6===0?c('#ffe58a',.8):c(x<0?'#e0a840':x?'#80540f':'#c08626',.62),1);['...c.c.c.c.......','..ccccccccc......','.lllllllllll.....','bbbbbbbbllbbbl...','bbbbbbbbowbbbbbl.','bbbbbbbbbbbbbbbnb','bbbbbbbbbbbbbbbbb','.bbbbbbbbrrrrwr..','..bbbbbbrrr..w...','...bbbbbrrrr.....','...ddbbbbrrrr.w..','....ddbbbbbbbbw..','.....dddddddd....'].forEach((l,j,T)=>{const a=(x,y)=>(T[y]?.[x]??'.')!=='.';for(let i=-1;i<=l.length;i++){const k=l[i]??'.';if(k!=='.')P(i-5,28-j,k==='c'?0:1.2,{o:null,r:i<11?c('#3a0d12',.9):null,c:c('#d0203c',.9),l:c('#ffe58a',.78),b:c(al()<.2?'#e0a93e':'#cf9430',.66),d:c('#8a5c18',.6),w:c('#ffffff',1),n:c('#2c1a08',1)}[k],1)}for(let i=-1;i<=l.length;i++)if(!a(i,j)&&(a(i-1,j)||a(i+1,j)||a(i,j-1)||a(i,j+1)))P(i-5,28-j,-.4,c('#1a1410'),1)})})};
// À chaque boss son coup de grâce : [arme, façon de tomber, durée après le choc]
const COUPS={dragon:['epee',0,1.6],givre:['marteau',1,1.95],magma:['hache',2,1.75],ovni:['lance',3,2.05],squelette:['carnyx',4,2.2]};let coup=COUPS.dragon,genre=0,ecrase=0,pieces=[];const ondesSon=[];
let nuit=1,coupe=0,ronge=0,leve=-340,revele=0,yeux=0,bande=0,fente=0,epee=0,fonte=0,fait=0,present=0;const traits=[];
// Un éclair en cases, du ciel jusqu'à sa cible, avec deux branches
const trait=(X,Y,Z,k=1,haut=640)=>{const c=[],ligne=(x,y,z,yb,s,der)=>{let dx=0;while(y>yb){if(Math.random()<.24)dx=rnd(-1.1,1.1);if(x<boss.x-150&&!etroit)dx=Math.abs(dx);x+=dx*s+(der?0:(X-x)*Math.min(1,4/Math.max(8,y-yb)));y-=s*.6;c.push([x,y,z,s])}};ligne(X+rnd(-40,110),haut,Z,Y,11*k,0);for(let i=0;i<2;i++){const p=c[Math.floor(c.length*rnd(.25,.7))];ligne(p[0],p[1],p[2],p[1]-rnd(80,170),6*k,1)}traits.push({c,t:0,d:.46});if(traits.length>4)traits.shift();eclair(X,Math.max(Y,30)+40,Z+50,620*k,ciel.coeur.map(v=>v*.8+.35),.45);foudre=Math.max(foudre,.45*k)};
const tomber=()=>{etat='tombe';coup=COUPS[ORDRE[rang]];genre=coup[1];ecrase=0;pieces=[];te=0;fait=0;tassement=0;sautT=-1;hBoss=0;flash=0;rang=(rang+1)%ORDRE.length;$('boss').classList.remove('present');for(const g of gens)if(g.e==='tient')g.joie=.2};
const choc=(k=1)=>{onde(boss.x,boss.z,1.05*k);coupT=0;eclair(boss.x,130,boss.z+110,560,[1.3*k,1.2*k,1.05*k],.55);for(let i=0;i<16*k;i++)poussiere(boss.x+rnd(-130,130),boss.z+rnd(20,60),2,2)};
const etincelles=(x,y,z,n,a=90)=>{for(let i=0;i<n;i++)grain(x+rnd(-8,8),y+rnd(-14,14),z,rnd(-a,a),rnd(-30,a),rnd(0,60),rnd(3,8),[2.4,1.7,.8],-rnd(.4,.8),rnd(.25,.6),-160)};
const FINS={
 epee(q,u){const y=(1-q*q*q)*720;pieces=[['epee',boss.x,y,boss.z,0,1]];if(q>0&&q<1)for(let i=0;i<5;i++)grain(boss.x+rnd(-30,30),y+rnd(40,330),boss.z+rnd(-8,20),0,rnd(120,320),0,rnd(4,9),ciel.coeur.map(v=>v*.5+.5),-rnd(.4,.8),rnd(.2,.5));
  if(u>=0&&!fait){fait=1;choc();trait(boss.x+rnd(-8,8),350,boss.z,1.1,760);foudre=.3;for(let i=0;i<6;i++)etincelles(boss.x,i*52+20,boss.z+52,10)}
  if(u>0){coupe=.035*li(0,.08,u)+li(.22,1.35,u)*.965;ronge=li(.5,1.5,u)*1.08;
   if(ronge>0&&ronge<1)for(let i=0;i<7;i++){const c=cols[Math.random()*cols.length|0],d=Math.abs(c.x)/24*.62+.19;if(c.v&&Math.abs(d-ronge)<.22){const s=Math.sign(c.x),th=-s*coupe*coupe*.62,x=c.x-s*4;grain(boss.x+(x*Math.cos(th)-c.y*Math.sin(th)+s*(4+coupe*9))*5,Math.max(4,(x*Math.sin(th)+c.y*Math.cos(th)-coupe*coupe*7)*5),boss.z+50,rnd(-14,14),rnd(40,120),rnd(-10,20),rnd(3,8),ciel.coeur,-rnd(.6,1),rnd(.5,1.2),20,-3)}}}},
 // Trois coups de marteau : il s'enfonce dans la terre comme un clou
 marteau(q,u){const T=[0,.5,1],E=[.22,.55,1.02];let n=-1;for(let i=0;i<3;i++)if(u>=T[i])n=i;const e=boss.e;coupe=0;for(let i=0;i<=n;i++)coupe+=(E[i]-(i?E[i-1]:0))*(1-Math.exp(-(u-T[i])*26));
  if(n>=0&&fait<=n){fait=n+1;ecrase=1;choc(n===2?1.05:.6);foudre=n===2?.4:.15;etincelles(boss.x,Math.max(10,330-E[n]*330),boss.z+54,n===2?50:26,200);for(let i=0;i<(n+1)*7;i++)bloc([boss.x+rnd(-120,120),6,boss.z+rnd(30,60)],[rnd(-60,60),rnd(70,190),rnd(0,60)],rnd(6,13),i%2?[.62,.84,.96]:[.36,.33,.38],0,rnd(.8,1.4))}ecrase*=.88;
  const haut=Math.max(0,64*e*(1-.22*ecrase)-coupe*67*e);let y=haut+4;if(u<0)y=haut+(1-q*q*q)*640;else if(n<2){const k=(u-T[n])/.5;y=haut+(k<.14?0:Math.sin((k-.14)/.86*PI)*96)}pieces=[['marteau',boss.x,Math.max(-6,y),boss.z+10,u>=1?-.05*li(1,1.12,u):0,1]]},
 // La hache traverse le ciel en tournoyant et le tranche en biais
 hache(q,u){const X=boss.x+58,Y=62,k=q*(.55+.45*q),fin=PI-.42,x=mi(X-700,X,k),y=mi(Y+430,Y,k),ro=fin+(1-k)*PI*7;pieces=[['hache',x,y,boss.z+66,ro,.86]];if(q>.02&&q<1)for(let i=0;i<9;i++){const a=rnd(PI*2);grain(x+Math.cos(a)*88,y+Math.sin(a)*88,boss.z+58,-90+Math.sin(a)*120,40-Math.cos(a)*120,0,rnd(4,10),ciel.coeur.map(v=>v*.6+.4),-rnd(.4,.8),rnd(.2,.5))}
  if(q>.4&&fait<1){fait=1;coupT=.0}if(u>=0&&fait<2){fait=2;choc();foudre=.35;for(let i=-10;i<=10;i++)etincelles(boss.x+i*11,(33-i*2.2*.6)*boss.e,boss.z+56,3,130)}
  if(u>0){coupe=.12*li(0,.08,u)+.88*li(.25,1.3,u);ronge=li(.7,1.6,u)*1.08;if(ronge>0&&ronge<1)for(let i=0;i<5;i++)grain(boss.x+rnd(-110,170),rnd(20,240)*(1-ronge*.4),boss.z+50,rnd(-14,14),rnd(40,120),rnd(-10,20),rnd(3,8),ciel.coeur,-rnd(.6,1),rnd(.5,1.1),20,-3)}},
 // Cinq lances le clouent au sol, puis il s'envole en poussière d'étoiles
 lance(q,u){const V=[[-84,.3,58,-.32],[70,-.26,60,-.2],[-34,.13,0,-.1],[112,-.42,-20,.02],[14,-.04,62,.2]];pieces=V.map(([x,ro,z,d],i)=>{const v=bo((u-d+.42)/.42),l=(1-v*v)*820;if(v>=1&&fait===i){fait=i+1;const g=i===4;onde(boss.x+x,boss.z,g?1:.12);if(g)coupT=0;recul=(x<0?-1:1)*-.05;tassement=-.07;eclair(boss.x+x,120,boss.z+120,420,[.9,.9,1],.4);etincelles(boss.x+x-Math.sin(ro)*150,150,boss.z+64,16,130);poussiere(boss.x+x,boss.z+50,9,1.8);if(g)foudre=.3}return['lance',boss.x+x-Math.sin(ro)*l,Math.cos(ro)*l,boss.z+z,ro+(v>=1?Math.sin(te*46)*.012*Math.exp(-(u-d)*7):0),.88]});
  if(u>.45){ronge=li(.45,1.95,u);if(ronge<1)for(let i=0;i<6;i++)grain(boss.x+rnd(-110,110),rnd(20,330),boss.z+rnd(0,60),rnd(-16,16),rnd(120,300),0,rnd(3,8),ciel.coeur,-rnd(.6,1),rnd(.5,1),40,-3)}},
 // Le carnyx sonne : son souffle emporte le boss
 carnyx(q,u){const k=1.12,X=boss.x-(etroit?150:212),y=(1-q*q*q)*640,s=u>.22&&u<1.9?1:0;pieces=[['carnyx',X-(s?Math.random()*3:0),y,boss.z+60,s?.02+Math.sin(te*50)*.012:u>-.1&&u<.22?.12*Math.sin(bo(u/.22)*PI):0,k]];
  if(u>=0&&!fait){fait=1;choc(.6)}const bx=X+72*k,by=y+21*UE*k;
  if(s){if(fait<2||u>.22+(fait-1)*.17){fait++;ondesSon.push({x:bx,y:by,z:boss.z+66,t:0});if(fait===2||fait===6)onde(X+60,boss.z+20,.09);const e=ecran(bx+40,by,boss.z);if(fait===2)anneau=[e[0],e[1],.02,.5];coupT=Math.min(coupT,.25)}recul=.17*li(.22,.8,u);for(let i=0;i<7;i++){const a=rnd(-.5,.5),v=rnd(500,820);grain(bx,by+rnd(-12,12),boss.z+rnd(0,70),Math.cos(a)*v,Math.sin(a)*v,0,rnd(3,8),ciel.coeur.map(c=>c*.7+.3),-rnd(.35,.7),rnd(.3,.6))}}
  ronge=li(.5,2.05,u)}};
const terrasser=dt=>{nuit=Math.max(nuit,li(0,.6,te));const u=te-PLANTE,D0=coup[2];present=1-li(D0*.35,D0*.95,u);epee=te<.12?0:1;fonte=0;
 // Il chancelle, puis relève la tête vers ce qui arrive
 if(u<0){tassement=-.09*li(0,.35,te);recul=.03*li(0,.4,te)}else tassement*=Math.exp(-dt*9);
 FINS[coup[0]](bo((te-.3)/(PLANTE-.3)),u);
 if(u>D0){for(const c of cols)c.v=false;vers=TEMPS[ORDRE[rang]];vitC=2.4;poserBoss(ORDRE[rang]);etat='monte';te=0;fait=0;coupe=ronge=ecrase=0;genre=0;recul=0;present=0;leve=-345;revele=-20}};
/* L'entrée : la terre s'ouvre, une silhouette noire en sort, puis la couleur lui monte des pieds à la tête et il rugit */
const entrer=()=>{nuit=te<2.15?Math.max(nuit,.9):nuit;fonte=li(0,.75,te);if(te>.8)epee=0;fente=li(.05,.8,te)*(1-li(2.5,3,te));const m=li(.45,1.95,te);leve=-345*(1-m);yeux=li(.75,1.05,te);present=m;boss.dx=m>0&&m<1?Math.sin(te*61)*1.6:0;
 const coups=[.12,.8,1.45];if(fait<3&&te>coups[fait]){const c=[[-95,0,-50],[120,0,-70],[-60,0,-90]][fait];trait(boss.x+c[0],c[1],boss.z+c[2],.95);poussiere(boss.x+c[0],boss.z+c[2],10,1.3);onde(boss.x,boss.z,.12);fait++}
 if(m>0&&m<1){for(let i=0;i<3;i++){const a=rnd(PI*2);grain(boss.x+Math.cos(a)*rnd(60,130),rnd(0,14),boss.z+20+Math.sin(a)*50,rnd(-22,22),rnd(60,190),rnd(0,20),rnd(3,8),ciel.coeur,-rnd(.5,1),rnd(.5,1.1),-40)}if(Math.random()<.5)poussiere(boss.x+rnd(-130,130),boss.z+rnd(20,60),2,1.7);if(Math.random()<.28)bloc([boss.x+rnd(-110,110),4,boss.z+rnd(10,60)],[rnd(-30,30),rnd(50,120),rnd(0,40)],rnd(5,10),[.36,.29,.27],0,rnd(.7,1.2))}
 revele=mi(-6,74,li(1.95,2.55,te));bande=li(1.95,2.05,te)*(1-li(2.5,2.7,te));if(te>2.15)nuit=1-li(2.15,2.75,te);
 if(te>2.3&&fait===3){fait=4;onde(boss.x,boss.z,1.3);tassement=.15;recul=-.05;coupT=0;for(let i=0;i<20;i++)poussiere(boss.x+(i-9.5)*15,boss.z+rnd(20,60),2,2);eclair(boss.x-40,60,boss.z+190,560,ciel.coeur.map(v=>v*.3),.7);const e=ecran(boss.x,230,boss.z);anneau=[e[0],e[1],.02,.7];$('boss').classList.add('present','cri');setTimeout(()=>$('boss').classList.remove('cri'),1300)}
 tassement*=.94;if(te>2.95){etat='combat';te=0;nuit=0;fente=0;bande=0;revele=90;leve=0;present=1;boss.dx=0;vitC=.6;tapeT=.35;prochainSaut=8}};

/* ---------- L'armée ---------- */
const gens=D.gens.map((g,i)=>({...g,rang:i,e:'loin',x:0,y:0,z:0,hx:0,hz:0,m:1,r:0,s:1,t:0,ph:rnd(8),lu:0,sel:0,joie:0,vx:0,vy:0,va:0,cible:null,arrive:0,pas:0,alt:0,w:g.w||17,hh:g.hh||64,k:g.k||1}));const pietons=gens.filter(g=>!g.cav),PLACES={'bison-des-forets':[-.8,300],'cerf-aux-bois-d-or':[-.36,306],'taureau-noir-aux-cornes-de-bronze':[.08,300],'loup-gris':[-.6,430],'loup-de-brume':[-.16,430],'cheval-de-trait':[-.93,560],'licorne':[-.42,640],'cerf-blanc':[.02,600],'dragon-rouge':[-.05,640,118],'griffon':[.85,640,165]},PLACES_T={'bison-des-forets':[-.62,390],'cerf-aux-bois-d-or':[.1,385],'taureau-noir-aux-cornes-de-bronze':[.72,400],'loup-gris':[-.25,520],'loup-de-brume':[.5,520],'cheval-de-trait':[-.8,640],'licorne':[-.05,660],'cerf-blanc':[-.5,760],'dragon-rouge':[-.62,680,120],'griffon':[-.1,1000,190]};
// En rangs serrés, les plus victorieux devant ; personne sous le boss
const aligner=()=>{const n=pietons.length,rangs=etroit?8:6;const D0=etroit?380:300,D1=etroit?850:800;const larg=[];let tot=0;for(let r=0;r<rangs;r++){const k=r/(rangs-1),d=D0*Math.pow(D1/D0,k);const demi=d*asp*.5/cam.F,g=-demi*.95+(etroit?14:22),dr=etroit?demi*.93:r<2?demi*.40-r*30:Math.min(demi*.5,boss.x-boss.e*40);const w=Math.max(60,dr-g);larg.push({d,g,w});tot+=w/Math.pow(d,.55)}
 let i=0,reste=n;larg.forEach((l,r)=>{let c=r===rangs-1?reste:Math.min(reste,Math.round(n*(l.w/Math.pow(l.d,.55))/tot));reste-=c;for(let k=0;k<c;k++){const g=pietons[i++];if(!g)return;const pas=l.w/c;const x=l.g+(k+.5+(r%2?.22:-.22))*pas+(h(i)-.5)*pas*.22,z=cam.z-l.d+(h(i*3)-.5)*(etroit?26:46);g.hx=x;g.hz=z;}});for(const g of gens)if(g.cav){const[u,d,a]=(etroit?PLACES_T:PLACES)[g.id];g.hx=u*d*asp*.5/cam.F;g.hz=cam.z-d;g.alt=a||0}
 // Chacun garde sa place : un piéton s'écarte du cavalier voisin
 for(let k=0;k<40;k++)for(const a of pietons)for(const b of gens){if(a===b||b.alt||Math.abs(a.hz-b.hz)>(b.cav?52:24))continue;const m=(b.cav?b.w+15:33)*(etroit?.8:1),d=a.hx-b.hx;if(Math.abs(d)<m)a.hx+=(d<0?-1:1)*(m-Math.abs(d))*.35;const demi=(cam.z-a.hz)*asp*.5/cam.F;a.hx=bo(a.hx,-demi+30,etroit?demi*.93:boss.x-boss.e*32)}
 for(const g of gens)if(g.e==='tient'){g.x=g.hx;g.z=g.hz}};
const h=i=>{const s=Math.sin(i*91.7)*43758.5453;return s-Math.floor(s)};
const partir=(g,fort)=>{if(!['tient','rentre'].includes(g.e)||etat!=='combat')return false;const v=cols.filter(c=>c.v&&c.x<14&&c.y<54);g.cible=v[Math.random()*v.length|0]||cols[0];g.fort=fort;g.e=g.alt?'pique':'court';g.t=0;g.tic=0;g.x0=g.x;g.y0=g.y;g.z0=g.z;if(g.cav)g.fort=true;g.m=1;g.joie=0;g.r=0;g.y=0;const im=monde(g.cible);g.sx=Math.max(im[0]-rnd(150,190),-cam.z*.8);if(etroit)g.sx=im[0]-rnd(60,100);g.sz=boss.z+rnd(60,110);if(g.x>g.sx)g.m=g.x>g.sx+60?-1:1;return true};
const bouger=(g,dt,t)=>{g.t+=dt;g.lu=Math.max(0,g.lu-dt*4);const v=360,fl=g.alt?g.alt+Math.sin(t*2.1+g.rang)*7:0;if(g.alt)g.ph=t*9;
 const aller=(X,Z,vit)=>{const dx=X-g.x,dz=Z-g.z,d=Math.hypot(dx,dz),p=vit*dt;g.ph+=dt*vit/(g.cav?40:21);if(d<=p){g.x=X;g.z=Z;return true}g.x+=dx/d*p;g.z+=dz/d*p;if(Math.abs(dx)>6)g.m=dx<0?-1:1;if(!g.alt&&Math.random()<dt*(g.cav?22:7))poussiere(g.x-g.m*(g.cav?26:8),g.z,1,g.cav?1:.55);return false};
 switch(g.e){
 case'loin':if(t>g.arrive){g.e='entre';g.z=g.hz-rnd(20,70);const demi=(cam.z-g.z)*asp*.5/cam.F;g.x=-demi-rnd(40,120)}break;
 case'entre':g.y=fl;if(aller(g.hx,g.hz,rnd(330,440))){g.e='tient';g.m=g.hx>boss.x?-1:1;g.t=0;if(!g.alt)poussiere(g.x+8,g.z,5,.8)}break;
 case'tient':g.y=fl;if(g.joie>0){g.joie-=dt*.16;const p=(t*1.9+h(g.rang))%1;g.y=fl+Math.sin(p*PI)*(g.cav?12:22)*Math.min(1,g.joie*3)}
  if(!g.alt)for(const o of ondes)if(o[3]>.05){const d=Math.hypot(g.x-o[0],(g.z-o[1])*1.25)-o[2];if(Math.abs(d)<26&&g.t>.6){g.e='vole';g.t=0;g.vy=rnd(95,150)*o[3];g.vx=-rnd(20,60)*o[3];g.va=0;g.vz=0}}break;
 // Les bêtes volantes : le dragon crache son feu, le griffon plonge toutes serres dehors
 case'pique':{const cote=g.hx>boss.x?1:-1,feuD=g.id==='dragon-rouge',X=boss.x+cote*(feuD?205:95),Y=feuD?150:120,Z=boss.z+(feuD?70:60),a=.85,b=feuD?1.5:.12,c=1.2;g.m=-cote;
  if(g.t<a){const u=g.t/a,e=u*u*(3-2*u);g.x=mi(g.x0,X,e);g.y=mi(g.y0,Y,e)+Math.sin(u*PI)*(feuD?26:70);g.z=mi(g.z0,Z,e);g.r=(feuD?-.12:-.4)*Math.sin(u*PI)*g.m}
  else if(g.t<a+b){g.r=0;g.y=Y+Math.sin(g.t*8)*3;if(feuD){const p=monde(g.cible),bx=g.x+g.m*50,by=g.y+66,q=(g.t-a)/b;for(let i=0;i<5;i++){const dx=p[0]-bx,dy=p[1]-by-20,k=rnd(1.9,2.7);grain(bx,by,g.z+4,dx*k+rnd(-26,26),dy*k+rnd(-34,34),rnd(-14,18),rnd(5,10),i%3?[2.4,.75,.12]:[2.6,1.7,.5],-rnd(.55,.95),rnd(.3,.46),30,34)}if(q*5>g.tic+.6){g.tic++;const v=cols.filter(c=>c.v&&Math.hypot(c.x-g.cible.x,c.y-g.cible.y)<9);toucher({cible:v[Math.random()*v.length|0]||g.cible},false)}}else if(!g.tic){g.tic=1;toucher(g,true)}}
  else{const u=bo((g.t-a-b)/c),e=u*u*(3-2*u);g.x=mi(X,g.hx,e);g.y=mi(Y,fl,e)+Math.sin(u*PI)*46;g.z=mi(Z,g.hz,e);g.r=0;g.m=u<.86?cote:-cote;if(u>=1){g.e='tient';g.t=0;g.m=-cote}}break}
 case'vole':g.vy-=430*dt;g.y+=g.vy*dt;g.x+=g.vx*dt;g.z+=g.vz*dt;g.r+=g.va*dt;if(g.y<=0){g.y=0;g.r=0;poussiere(g.x,g.z,7);g.e=g.va?'sonne':'rentre';g.t=0}break;
 case'sonne':g.r=0;if(g.t>.35){g.e='rentre';g.t=0}break;
 case'court':if(aller(g.sx,g.sz,v*(g.cav?1.5:g.fort?1.35:1))){g.e='saute';g.t=0;g.m=1;g.x0=g.x;g.z0=g.z;poussiere(g.x,g.z,9);const p=monde(g.cible);g.px=p[0]-(g.cav?62:g.g?46:26);g.py=g.cav?bo(p[1]-60,0,70):Math.max(0,p[1]-34);g.pz=Math.max(boss.z+20,p[2]+4);g.dur=.36+Math.min(.3,g.py/700)}break;
 case'saute':{const u=bo(g.t/g.dur);g.x=mi(g.x0,g.px,u);g.z=mi(g.z0,g.pz,u);g.y=mi(0,g.py,u)+Math.sin(u*PI)*(34+g.py*.18);g.r=g.cav?-.28*Math.cos(u*PI):g.g?0:-Math.sin(bo(u*1.3)*PI)*.5+(u>.8?(u-.8)*3.2:0);if(Math.random()<.5)grain(g.x,g.y+30,g.z-1,-20,0,0,rnd(3,6),ciel.feu.map(c=>c*.4),-.5,.35);
  if(u>=1){toucher(g,g.fort);g.lu=1;g.e='vole';g.t=0;g.vy=rnd(90,170);g.vx=-rnd(190,300);g.vz=rnd(30,110);g.va=rnd()<.75?rnd(7,12):-rnd(4,8);if(g.cav){g.va=0;g.r=0;g.vy=rnd(70,100);g.vx=-rnd(120,170)}}break}
 case'rentre':if(aller(g.hx,g.hz,g.cav?270:210)){g.e='tient';g.t=0;g.m=1}break}};
let tapeT=2.2;const donner=(x,z,n)=>{const l=gens.filter(g=>g.e==='tient').sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)).slice(0,n);l.forEach((g,i)=>setTimeout(()=>partir(g,n>1),i*70));return l.length};

/* ---------- La souris ---------- */
let sx=-1,sy=-1,survol=null;const etiq=$('nom');
const sous=(x,y)=>{let m=null,md=1e9;for(const g of gens){if(g.e==='loin')continue;const e=ecran(g.x,g.y,g.z),k=cam.F/e[2];const dx=Math.abs(x-e[0])*asp/k,dy=(y-e[1])/k;if(dx<g.w+4&&dy>-4&&dy<g.hh+8){const s=e[2]+dx;if(s<md){md=s;m=g}}}return m};
const pt=e=>{const r=toile.getBoundingClientRect();return[(e.clientX-r.left)/r.width,1-(e.clientY-r.top)/r.height]};
// En image arrêtée, on redessine pour montrer le pseudo survolé
let relu=0;const relire=()=>{if(marche||relu||!vu||perdu||gl.isContextLost())return;relu=requestAnimationFrame(()=>{relu=0;if(marche)return;if(suite){dec=voulu();allure=0;avance=dec/trajet();if(avance>.45)T2.entree=9;poserLaPage()}dessiner()})};
toile.addEventListener('pointermove',e=>{[sx,sy]=pt(e);const b=ecran(boss.x,250,boss.z);regardVoulu=bo((sx-b[0])*1.5,-.55,.55);relire()});toile.addEventListener('pointerleave',()=>{sx=-1;regardVoulu=-.25;relire()});
// Un clic ou une tape, pas le début d'un défilement
toile.addEventListener('click',e=>{[sx,sy]=pt(e);if(arret||perdu||avance>.4)return relire();tapeT=2.6;const g=sous(sx,sy);if(g){survol=g;if(partir(g,true))return}const d=cam.F*cam.y/Math.max(.05,cam.hor-sy),k=ecran(boss.x,0,boss.z);if(sx>k[0]-.2/asp&&!g)donner(boss.x-200,boss.z+100,5);else donner((sx-.5)*asp*d/cam.F,cam.z-Math.min(d,800),4)});

/* ---------- Une image ---------- */
const lp=new Float32Array(40),lc=new Float32Array(30),bufP=new Float32Array(gens.length*16),sol=[.42,.26,-1];
const U=(p,o)=>{gl.useProgram(p.p);for(const k in o){const u=p.u[k];if(!u)continue;const v=o[k];if(typeof v==='number')gl.uniform1f(u,v);else if(v.length===2)gl.uniform2fv(u,v);else if(v.length===3)gl.uniform3fv(u,v);else if(v.length===4)gl.uniform4fv(u,v);else if(k==='uLp'||k==='uOnde')gl.uniform4fv(u,v);else gl.uniform3fv(u,v)}};
const lier=(p,k,t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(p.u[k],i)};
const plein=c=>{gl.bindFramebuffer(gl.FRAMEBUFFER,c?c.f:null);gl.viewport(0,0,c?c.w:L,c?c.h:H);gl.drawArrays(gl.TRIANGLES,0,3)};
let temps=0;
const vivre=dt=>{if(etat==='tombe'&&te>PLANTE&&te<PLANTE+.07)dt*=.28;temps+=dt;const t=temps;te+=dt;glisser(dt);
 if(suite){const v0=dec;dec+=(voulu()-dec)*(1-Math.exp(-dt*6.5));const d=dec-v0;allure+=(d/dt-allure)*(1-Math.exp(-dt*12));avance=dec/trajet();poserLaPage()}
 coupT+=dt;if(t>.5)T1.entree+=dt;if(avance>.45)T2.entree+=dt;else if(avance<.15)T2.entree=0;
 // La suite des combats
 if(etat==='attend'&&t>1.1){etat='monte';te=0}
 if(etat==='monte')entrer();
 if(etat==='tombe')terrasser(dt);
 if(etat==='combat'&&!arret){tapeT-=dt;if(tapeT<0){tapeT=rnd(.45,1);const l=gens.filter(g=>g.e==='tient');const ca=l.filter(g=>g.cav),g=ca.length&&Math.random()<.34?ca[Math.random()*ca.length|0]:l[Math.random()*l.length|0];if(g)partir(g,false)}
  prochainSaut-=dt;if(prochainSaut<0&&sautT<0)sautT=0;if(sautT>=0){sautT+=dt;const q=sautT;if(q<.45)tassement=-.13*Math.sin(q/.45*PI/2);else if(q<1.05){const u=(q-.45)/.6;tassement=.06;hBoss=Math.sin(u*PI)*64}else{if(hBoss>0){hBoss=0;onde(boss.x,boss.z,1.15);poussiere(boss.x,boss.z+50,70,3);eclair(boss.x,20,boss.z+60,520,ciel.feu,.7);tassement=-.16}tassement*=Math.exp(-dt*7);if(q>1.9){sautT=-1;prochainSaut=rnd(8,12);tassement=0}}}}else{sautT=-1;hBoss=0}
 flash=Math.max(0,flash-dt*4.5);recul*=Math.exp(-dt*6);penche=recul*Math.cos(te*0)+Math.sin(t*.7)*.006;regard+=(regardVoulu-regard)*(1-Math.exp(-dt*4));
 for(let i=ondesSon.length;i--;)if((ondesSon[i].t+=dt)>.55)ondesSon.splice(i,1);
 for(let i=traits.length;i--;)if((traits[i].t+=dt)>traits[i].d)traits.splice(i,1);
 blanc*=Math.exp(-dt*3.4);foudre*=Math.exp(-dt*5);if(foudre<.03&&Math.random()<dt*.09*ciel.orage)foudre=.8;if(anneau[3]>0){anneau[2]+=dt*1.25;anneau[3]=Math.max(0,anneau[3]-dt*.8)}
 for(const o of ondes)if(o[3]>0){o[2]+=dt*520;o[3]-=dt*.62;if(o[3]<0)o[3]=0}
 for(let i=feu.length;i--;)if((feu[i].t+=dt)>feu[i].d)feu.splice(i,1);
 for(const g of gens)bouger(g,dt,t);
 for(let i=blocs.length;i--;){const b=blocs[i];b.t+=dt;if(b.t>b.d){blocs.splice(i,1);continue}b.v-=430*dt;b.x+=b.u*dt;b.y+=b.v*dt;b.z+=b.w*dt;b.a+=b.va*dt;b.b+=b.vb*dt;if(b.y<b.s*.5&&b.v<0){b.y=b.s*.5;b.v*=-.36;b.u*=.62;b.w*=.62;b.va*=.4;b.vb*=.4}if(b.z>150)b.w=-Math.abs(b.w)*.3}
 for(let i=grains.length;i--;){const p=grains[i];p.t+=dt;if(p.t>p.d){grains.splice(i,1);continue}p.v+=p.g*dt;p.x+=p.u*dt;p.y=Math.max(1,p.y+p.v*dt);p.z+=p.w*dt;p.u*=1-dt*1.4;p.s+=p.gs*dt}
 // La fumée des toits et le feu des braseros
 for(const p of toits)if(Math.abs(p[0]-dec)<2200&&Math.random()<dt*2.6)grain(p[0]+rnd(-4,4),p[1],p[2],rnd(6,16),rnd(22,34),0,rnd(12,18),[.62,.6,.66],rnd(.16,.26),rnd(3.4,5),2,11);
 for(const p of foyers)if(Math.abs(p[0]-dec)<1500&&Math.random()<dt*9*(p[3]>2?4:1))grain(p[0]+rnd(-9,9),p[1],p[2]+8,rnd(-6,10),rnd(30,64),0,rnd(3,8),[2.2,.9,.2],-rnd(.4,.8),rnd(.5,1.1),10,-3);
 // Des braises portées par le vent
 if(Math.random()<dt*26){const z=rnd(-250,240),d=cam.z-z;grain(dec+rnd(-.6,.8)*d*asp/cam.F,rnd(0,120),z,rnd(-50,-12),rnd(10,36),0,rnd(1.4,3.2),ciel.feu,-rnd(.5,1.1),rnd(2,4.5),4)}};
const NUIT={haut:.2,mil:.24,bas:.3,csol:.2,amb:.52,h1:.8,h2:.8};
const dessiner=()=>{const jour=ciel,t=temps,soir=Math.max(nuit,.42*li(.2,1,avance));if(soir>0){ciel=cp(jour);for(const c in NUIT)ciel[c]=ciel[c].map((v,i)=>v*mi(1,NUIT[c]*(i===2?1.25:1),soir));ciel.orage=mi(jour.orage,1,nuit)}
 // Les lumières : le cœur du boss, puis les éclats des coups
 lp.fill(0);lc.fill(0);let n=0;const lum=(x,y,z,r,c,k)=>{if(n>9||Math.abs(x-dec)>r+1500)return;lp.set([x-dec,y,z,r],n*4);lc.set([c[0]*k,c[1]*k,c[2]*k],n*3);n++};
 const vac=.86+.14*Math.sin(t*9)*Math.sin(t*5.3),pres=present,use=total?1-vivants/total:0;
 if(fente>0)lum(boss.x,30,boss.z+90,620,ciel.coeur,fente*.62*vac);if(epee&&etat==='tombe')for(const q of pieces.slice(0,1))lum(q[1]-20,q[2]+150,boss.z+130,430,[1.1,1.1,1.3],.8);if(pres){lum(boss.x+14*boss.e,hBoss+48*boss.e,boss.z+80,460,ciel.feu,(etat==='tombe'?.25:etat==='monte'?.14:.5)*vac*pres);lum(boss.x-60,60,boss.z+130,480,ciel.coeur,(.26+use*.5)*vac*pres*(etat==='combat'?1:.3))}
 // Une lumière douce de notre côté, pour que chaque Gaulois se lise
 for(const p of foyers)if(p[3]>2)lum(p[0],p[1]+30,p[2]+60,640,[1.5,.72,.24],.95*vac*li(.2,.8,avance));lum(dec-260,330,cam.z+60,1150,[1,.93,.84],.62);
 for(const f of feu){const k=1-f.t/f.d;lum(f.x,f.y,f.z,f.r*(1.25-k*.25),f.c,k*k)}
 const LU={uLp:lp,uLc:lc,uSoleil:sol,uCsol:ciel.csol,uAmb:ciel.amb,uBrume:ciel.bas.map((c,i)=>c*.7+ciel.mil[i]*.3)},CA={uCam:[cam.F,cam.hor,cam.y,cam.z],uCam2:[asp,cam.dx,20,4000],uCamZ:cam.z,uDec:dec,t};const on=ondes.flatMap(o=>[o[0]-dec,o[1],o[2],o[3]]);
 gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(vide);
 U(pFond,{...CA,...LU,uHaut:ciel.haut,uMil:ciel.mil,uBas:ciel.bas,uHerbe:ciel.h1,uHerbe2:ciel.h2,uOnde:on,uOrage:ciel.orage,uTaille:[fond.w,fond.h],uEclat:foudre,uEmp:[boss.x-dec,boss.z+8,100*present+1,0],uFis:[boss.x-dec,boss.z+14,60+fente*400,fente*1.5],uCoeur:ciel.coeur});plein(fond);
 gl.bindFramebuffer(gl.FRAMEBUFFER,ms.f);gl.viewport(0,0,L,H);gl.clearColor(0,0,0,1);gl.clearDepth(1);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.useProgram(pCopie.p);lier(pCopie,'a',fond.t,0);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.bindVertexArray(vP.v);{const o=new Float32Array(pieds.length*16);pieds.forEach((p,j)=>o.set([p[0]-dec,0,p[1],1,0,0,32,32,16,0,0,p[2]/32,0,0,.8,1],j*16));verser(vP,o);U(pOmbre,{...CA,uA:[32,32],uSoleil:sol,uLong:1.1,uF:.62});lier(pOmbre,'a',texDome,0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,pieds.length)}
 // Les ombres, puis les Gaulois, du plus loin au plus près
 const ordre=gens.filter(g=>g.e!=='loin').sort((a,b)=>a.z-b.z);let i=0;for(const g of ordre){let f=g.i,ax=g.ax,b=g.b;const co=g.e==='entre'||g.e==='court'||g.e==='rentre'||g.alt>0||g.cav&&g.e==='saute';if(co)f=g.i+1+(Math.floor(g.ph)%8+8)%8;else if(g.g&&(g.e==='saute'||g.e==='vole'&&g.lu>0)){const ms_=g.e==='saute'?g.imp-(g.dur-g.t)*1000:g.imp+g.t*1000;if(ms_>0&&ms_<g.du){f=g.g+Math.min(g.gn-1,Math.floor(ms_/g.du*g.gn));ax=g.gax;b=g.gb}}
  const q=D.f[f],souf=g.e==='tient'?1+Math.sin(t*2.6+g.rang)*.012:1;g.sel+=((g===survol?1:0)-g.sel)*.25;const bond=g.alt?0:co?Math.abs(Math.sin(g.ph*PI/4))*(g.cav?6:3):0,gal=g.cav&&!g.alt&&co&&g.e!=='saute'?Math.sin(g.ph*PI/4+.6)*.075*g.m:0;
  bufP.set([g.x-dec,g.y+bond,g.z,g.m,q[0],q[1],q[2],q[3],ax,b,g.r*g.m+gal*g.m,g.k*(1+g.sel*.06),g.lu*.6,g.sel,1,souf],i*16);i++}
 gl.bindVertexArray(vP.v);verser(vP,bufP,i*16);const PA={uA:[D.L,D.H]};
 U(pOmbre,{...CA,...PA,uSoleil:sol,uLong:1.5,uF:.78});lier(pOmbre,'a',planche,0);if(i)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,i);
 if(present>.05){const s=new Float32Array([boss.x-dec,hBoss,boss.z,1,0,0,CX,64,CX/2,0,0,boss.e,0,0,present,1]);verser(vP,s);U(pOmbre,{...CA,uA:[CX,64],uSoleil:sol,uLong:1.1,uF:.8});lier(pOmbre,'a',spriteBoss,0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,1);verser(vP,bufP,i*16)}
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE);gl.frontFace(gl.CCW);
 gl.bindVertexArray(vS.v);U(pVillage,{...CA,...LU});gl.drawArraysInstanced(gl.TRIANGLES,0,24,nS);if(nS2&&avance>.02){gl.bindVertexArray(vS2.v);gl.drawArraysInstanced(gl.TRIANGLES,0,24,nS2)}
 for(const T of suite?[T1,T2]:[T1]){const d=950,q=T.r,X=(q.x+q.w/2-.5)*asp*d/cam.F-dec+(T===T2?trajet():0);if(Math.abs(X)>d*asp/cam.F*1.1)continue;gl.bindVertexArray(T.v.v);U(pTitre3,{...CA,...LU,uO:[X,cam.y+(q.y-cam.hor)*d/cam.F,cam.z-d,q.w*asp*d/cam.F/T.W],uCoup:coupT,uEntree:T.entree,uTissu:1,uHt:T.H,uCoeur:ciel.coeur});gl.drawArraysInstanced(gl.TRIANGLES,0,36,T.n)}
 if(etat==='combat'||etat==='monte'||etat==='tombe'){gl.bindVertexArray(vB.v);U(pBoss,{uCo:[coupe,ronge,genre,ecrase],uRev:[etat==='monte'?revele:90,yeux,1,bande],...CA,...LU,uB:[boss.x-dec+(boss.dx||0),hBoss+(etat==='monte'?leve:0),boss.z,0],uM:[-.16+regard*.45+Math.sin(t*.5)*.03,regard*.75,penche,tassement],uM2:[1,0,0,0],uEch:boss.e,uFlash:flash*.6,uVif:ORDRE[rang]==='givre'?.7:ORDRE[rang]==='ovni'?1.6:3,uCoeur:ciel.coeur});gl.drawArraysInstanced(gl.TRIANGLES,0,36,nb)}
 if(blocs.length||epee||traits.length||ondesSon.length){let k=0;for(const b of blocs){const f=bo((b.d-b.t)*2.2);bufD.set([b.x-dec,b.y,b.z,b.s*f,b.c[0],b.c[1],b.c[2],b.em*f,b.a,b.b],k*10);k++}
  if(epee){const g=ciel.coeur,b=etat==='monte'?1+fonte*1.5:1+1.6*Math.exp(-Math.max(0,te-PLANTE)*3)*(te>PLANTE?1:0);for(const[f0,X,Y,Z,ro,ek]of pieces){const co=Math.cos(ro),si=Math.sin(ro);for(const l of FORMES[f0]){const x=X+(l[0]*co-l[1]*si)*ek,y=Y+(l[0]*si+l[1]*co)*ek;if(y<0||k>=MB)continue;const h=y/365+((l[0]*7+l[1]*13)%11)/60;let c=l[3]||g.map(v=>v*1.5);if(fonte>0){const f=1.2-fonte*1.35;if(h>f)continue;const e=bo(1-(f-h)*5);c=c.map((v,i)=>mi(v,g[i]*1.7,Math.max(e,fonte*.6)))}bufD.set([x-dec,y,Z+l[2]*ek,UE*ek,c[0]*b,c[1]*b,c[2]*b,.75,ro,0],k*10);k++}}}
  for(const o of ondesSon){const u=o.t/.55,R0=20+u*330,f=1-u;for(let i=-9;i<=9&&k<MB;i++){const a=i*.075*(1+.2*u);bufD.set([o.x-dec+Math.cos(a)*R0-10,o.y+Math.sin(a)*R0,o.z,(5+u*8)*(1-Math.abs(i)/14),...ciel.coeur.map(v=>(v*.9+.35)*f),1.1,0,0],k*10);k++}}
  for(const q of traits){const f=q.t<.06?1:Math.pow(1-(q.t-.06)/(q.d-.06),1.6);for(const c of q.c){if(k>=MB)break;bufD.set([c[0]-dec,c[1],c[2],c[3]*(.8+f*.2),...ciel.coeur.map(v=>(v*1.15+.45)*f),1.3,0,0],k*10);k++}}
  gl.bindVertexArray(vD.v);verser(vD,bufD,k*10);U(pBloc,{...CA,...LU});gl.drawArraysInstanced(gl.TRIANGLES,0,36,k)}
 gl.disable(gl.CULL_FACE);gl.bindVertexArray(vH.v);U(pHerbe,{...CA,...LU,uOnde:on,uHerbe:ciel.h1,uHerbe2:ciel.h2});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,NH);
 gl.enable(gl.BLEND);gl.bindVertexArray(vP.v);U(pPerso,{...CA,...LU,...PA});lier(pPerso,'a',planche,0);if(i)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,i);
 gl.depthMask(false);let k=0;for(const p of grains){const u=p.t/p.d,f=Math.min(1,u*7)*(1-u);bufG.set([p.x-dec,p.y,p.z,p.s*(p.a<0?1.9:1),...(p.a<0?p.c:p.c.map((c,j)=>c*(ciel.amb[j]*.9+ciel.csol[j]*.34))),p.a*f-(p.a<0?1e-4:0)],k*8);k++}
 if(k){gl.bindVertexArray(vG.v);verser(vG,bufG,k*8);U(pGrain,CA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,k)}
 gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,ms.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,net.f);gl.blitFramebuffer(0,0,L,H,0,0,L,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
 gl.bindVertexArray(vide);U(pSeuil,{d:[.5/L*2,.5/H*2]});lier(pSeuil,'a',net.t,0);plein(bl[0]);gl.useProgram(pBas.p);for(let j=1;j<bl.length;j++){U(pBas,{d:[1/bl[j-1].w,1/bl[j-1].h]});lier(pBas,'a',bl[j-1].t,0);plein(bl[j])}
 const so=[.5+sol[0]/-sol[2]*cam.F/asp,cam.hor+sol[1]/-sol[2]*cam.F];U(pRayon,{s:so});lier(pRayon,'a',bl[1].t,0);plein(ray);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);for(let j=bl.length-1;j>0;j--){U(pHaut,{d:[.5/bl[j].w,.5/bl[j].h],k:.72});lier(pHaut,'a',bl[j].t,0);plein(bl[j-1])}gl.disable(gl.BLEND);
 U(pFin,{uCsol:ciel.csol,uBlanc:blanc,uAsp:asp,uNoir:li(0,.9,t),uAnneau:anneau});lier(pFin,'a',net.t,0);lier(pFin,'b',bl[0].t,1);lier(pFin,'r',ray.t,2);plein(null);
 // Le pseudo du Gaulois sous la souris
 if(sx>=0&&survol?.e!=='court'&&survol?.e!=='saute'&&survol?.e!=='vole'&&survol?.e!=='pique')survol=sous(sx,sy);if(sx<0)survol=null;toile.style.cursor=survol?'pointer':'crosshair';
 if(survol){const e=ecran(survol.x,survol.y+survol.hh+8,survol.z);etiq.hidden=false;if(etiq.dataset.n!==survol.n){etiq.dataset.n=survol.n;etiq.firstElementChild.textContent=survol.n;etiq.lastElementChild.textContent=survol.anonyme?'Une monture du jeu':survol.v>0?`${survol.v.toLocaleString('fr-FR')} ${survol.v>1?'victoires':'victoire'}`:''}const w=etiq.offsetWidth/2+8,W=toile.clientWidth;etiq.style.transform=`translate(${bo(e[0]*W,w,W-w)}px,${(1-e[1])*toile.clientHeight}px) translate(-50%,-100%)`}else etiq.hidden=true;ciel=jour};

/* ---------- Départ ---------- */
let arret=fige(),vu=true,marche=false,perdu=false,tour=0,avant=0,lent=0,rame=0,vus=0,bloque=0;
new ResizeObserver(()=>{taille();if(L&&!marche&&!gl.isContextLost())dessiner()}).observe(toile);
taille();poserBoss('dragon');gens.forEach((g,i)=>g.arrive=arret?0:.5+h(i+2)*1.5+(cam.z-g.hz)*.0011);
const boucle=n=>{if(!marche)return;const d=(n-avant)/1000||.016,dt=Math.min(.045,d);avant=n;vivre(dt);dessiner();
 // Une machine lente dessine moins de points ; si elle peine encore, la scène se fige ; si elle n'avance pas, l'image la remplace
 if(d>.25&&++bloque>7){perdu=true;marche=false;section.classList.remove('prete');section.classList.add('sans3d');replier();return}
 if(vus++>60){lent=lent*.96+(d>.026?.04:0);rame=rame*.94+(d>.09?.06:0);if(lent>.6&&qualite>.35){qualite*=.62;lent=rame=0;vus=0;taille()}else if(rame>.7){perdu=true;marche=false;replier();return}}
 tour=requestAnimationFrame(boucle)};
const regler=()=>{arret=fige();if(arret)replier();else derouler();const v=!arret&&vu&&!document.hidden&&!perdu;if(v===marche)return;marche=v;cancelAnimationFrame(tour);if(v){avant=performance.now();tour=requestAnimationFrame(boucle)}};
// En image arrêtée, l'armée est en place et personne ne frappe : rien devant le titre
if(arret)for(let i=0;i<420;i++)vivre(1/60);
// Les deux parties n'en font qu'une : la page qu'on lisait plus bas ne bouge pas
const garderLaPage=f=>{const r=document.documentElement,bas=ouverture.nextElementSibling,passe=ouverture.getBoundingClientRect().bottom<=0,y=bas?.getBoundingClientRect().top;r.style.overflowAnchor='none';f();if(passe&&bas)scrollBy({top:bas.getBoundingClientRect().top-y,behavior:'instant'});requestAnimationFrame(()=>r.style.overflowAnchor='')};
const aller=la=>scrollTo({top:scrollY+ouverture.getBoundingClientRect().top+(la?chemin.offsetHeight:0),behavior:'instant'});
// En pause, les deux parties se lisent l'une sous l'autre ; on garde celle que l'on lisait
const replier=()=>{if(!suite)return;const la=avance>.5&&ouverture.getBoundingClientRect().bottom>0;suite=false;dec=avance=0;garderLaPage(()=>ouverture.classList.remove('suite'));if(la)vocaux.scrollIntoView({behavior:'instant'});L=0;taille();if(!gl.isContextLost())dessiner()};
const derouler=()=>{if(!possible||perdu||suite)return;const v=vocaux.getBoundingClientRect(),la=v.top<innerHeight/2&&v.bottom>0;suite=true;garderLaPage(()=>ouverture.classList.add('suite'));if(la)aller(true);L=0;taille();poserLaPage()};
if(possible){if(suite)garderLaPage(()=>ouverture.classList.add('suite'));
 // Au clavier ou par un lien, la partie choisie vient à l'écran
 vocaux.addEventListener('focusin',()=>{if(suite&&avance<.9&&vocaux.querySelector(':focus-visible'))aller(true)});section.addEventListener('focusin',()=>{if(suite&&avance>.1&&section.querySelector(':focus-visible'))aller(false)});
 const parLien=()=>{if(suite&&location.hash==='#vocaux')aller(true)};addEventListener('hashchange',parLien);parLien();
 addEventListener('scroll',relire,{passive:true});
 let mots=T2.mots().join();new MutationObserver(()=>{const m=T2.mots().join();if(!suite||m===mots)return;mots=m;L=0;taille();relire()}).observe(vocaux,{childList:true,subtree:true,characterData:true});
 L=0;taille();poserLaPage()}
dessiner();section.classList.add('prete');
new IntersectionObserver(e=>{vu=e.at(-1).isIntersecting;regler();relire()}).observe(section);
new MutationObserver(regler).observe(document.documentElement,{attributes:true,attributeFilter:['class']});matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',regler);document.addEventListener('visibilitychange',regler);
toile.addEventListener('webglcontextlost',()=>{perdu=true;regler();section.classList.remove('prete');section.classList.add('sans3d');replier()});
regler();return true}
