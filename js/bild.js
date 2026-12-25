// Zeichnet alles mit WebGL2. Kennt keine Gedichte, nur Listen von Zahlen.
import { EBENE_B, EBENE_H } from './karten.js';

const KOPF = '#version 300 es\nprecision highp float;\n';

const WOLKE_MALEN = `${KOPF}
in vec2 v; out vec4 o;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
// Drei bis vier versetzte, gedrehte Lappen statt eines Kreises, verzerrt und von Löchern zerfressen. Ab Form 10: lange Fetzen.
float d(vec2 p,float s){float rand=smoothstep(1.,.74,max(abs(p.x),abs(p.y)));
 vec2 w=vec2(fbm(p*1.5+s*11.3),fbm(p*1.5+s*5.7+31.))-.5;vec2 q=p+w*1.25;float f=step(9.5,s),m=0.;
 for(int i=0;i<4;i++){float k=float(i)+s*4.;float t=h(vec2(k,1.7))*6.283;float c=cos(t),e=sin(t);
  vec2 z=(vec2(h(vec2(k,3.1)),h(vec2(k,8.9)))-.5)*mix(vec2(1.05),vec2(1.3,.55),f);vec2 l=mat2(c,e,-e,c)*(q-z);
  if(f>.5){l=q-z;l.y+=sin(l.x*3.+k)*.13;}
  m=max(m,(1.-length(l/mix(vec2(.34+.26*h(vec2(k,5.3)),.2+.2*h(vec2(k,6.1))),vec2(.85,.1+.1*h(vec2(k,4.4))),f)))*mix(.75,1.,h(vec2(k,2.2))));}
 float g=fbm(q*2.6+s*3.),loch=smoothstep(.34,.62,fbm(q*1.9+s*23.+w*2.));
 return smoothstep(.0,.95,m*1.05+(g-.47)*1.7)*mix(.22,1.,loch)*rand;}
void main(){vec2 k=v*4.;vec2 z=floor(k);vec2 p=fract(k)*2.-1.;float s=z.x+z.y*4.;
 float a=d(p,s);float l=clamp(.42+(a-d(p+vec2(-.13,.19),s))*1.3+(fbm(p*3.+s)-.5)*.5,0.,1.);
 o=vec4(a,l,0.,1.);}`;

const VOLL_VS = `${KOPF}out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`;

const GRUND_FS = `${KOPF}in vec2 v;out vec4 o;uniform vec3 uA,uB,uC;uniform float uSeite;
void main(){vec2 p=(v-.5)*vec2(uSeite,1.)*(uSeite<1.?1.4:1.);
 float a=smoothstep(.95,.0,length(p-vec2(-.35,.3))),b=smoothstep(.9,.0,length(p-vec2(.45,-.25)));
 vec3 c=vec3(.016,.016,.05)+uA*.5+uB*(a*.5+b*.28)+uC*a*.1;o=vec4(c*.8,0.);}`;

// Zieht die klein gemalten Wolken weich hoch (kubisch, vier Griffe): Mit einfachem Hochziehen sieht man das Raster wandern.
// SCHLICHT: für einfache Handys genügt ein Griff.
const DECKE_FS = (schlicht) => `${KOPF}${schlicht ? '#define SCHLICHT\n' : ''}in vec2 v;out vec4 o;uniform sampler2D uT;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}

#ifdef SCHLICHT
void main(){vec4 x=texture(uT,v);x.rgb+=(h(gl_FragCoord.xy)-.5)/170.;o=x;}
#else
void main(){vec2 g=vec2(textureSize(uT,0)),p=v*g-.5,f=fract(p);p-=f;vec2 f2=f*f,f3=f2*f,e=1.-f;
 vec2 a=e*e*e/6.,b=(4.-6.*f2+3.*f3)/6.,d=f3/6.,c=1.-a-b-d,s0=a+b,s1=c+d;vec2 t0=(p-.5+b/s0)/g,t1=(p+1.5+d/s1)/g;
 vec4 x=(texture(uT,t0)*s0.x+texture(uT,vec2(t1.x,t0.y))*s1.x)*s0.y+(texture(uT,vec2(t0.x,t1.y))*s0.x+texture(uT,t1)*s1.x)*s1.y;
 x.rgb+=(h(gl_FragCoord.xy)-.5)/170.;o=x;}
#endif
`;

const ECKE = 'vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;';

// Jede Wolke bringt ihre eigene Lage im Raum mit (aX, aY), sie dreht sich also nicht mit der Kamera.
const WOLKE_VS = `${KOPF}
layout(location=0) in vec4 aOrt;layout(location=1) in vec4 aX;layout(location=2) in vec4 aY;layout(location=3) in vec3 aA;layout(location=4) in vec3 aB;
uniform mat4 uM;out vec2 v;out float a;out vec3 A,B;
void main(){${ECKE}gl_Position=uM*vec4(aOrt.xyz+aX.xyz*e.x+aY.xyz*e.y,1.);
 float n=aX.w;v=(vec2(mod(n,4.),floor(n/4.))+(e*.5+.5)*.98+.01)*.25;a=aOrt.w;A=aA;B=aB;}`;
const WOLKE_FS = `${KOPF}in vec2 v;in float a;in vec3 A,B;out vec4 o;uniform sampler2D uT;
void main(){vec4 t=texture(uT,v);float d=t.r*a;o=vec4(mix(A,B,t.g*t.g*1.15)*d,d*.86);}`;

const KARTE_VS = `${KOPF}
layout(location=0) in vec4 aOrt;layout(location=1) in vec4 aR;layout(location=2) in vec4 aU;
layout(location=3) in vec4 aMass;layout(location=4) in vec4 aVoll;layout(location=5) in vec4 aTitel;layout(location=6) in vec4 aRest;
uniform mat4 uM;uniform vec3 uFarbe[30];
out vec2 q,vS,vVoll,vTM;out vec4 vT;out vec3 A,B,C;flat out float vL,vAsp,vFein;out float vAuf,vA,vPlatte,vGlanz;
void main(){${ECKE}q=e*(aMass.xy*.5+26.);vS=aMass.xy;vL=aMass.z;vPlatte=aMass.w;vA=aR.w;vAuf=aU.w;
 vVoll=aVoll.xy;vAsp=aVoll.z;int i=int(aVoll.w+.5)*3;A=uFarbe[i];B=uFarbe[i+1];C=uFarbe[i+2];vT=aTitel;vTM=aRest.xy;vGlanz=aRest.z;vFein=aRest.w;
 gl_Position=uM*vec4(aOrt.xyz+(aR.xyz*q.x+aU.xyz*q.y)*aOrt.w,1.);}`;
const KARTE_FS = `${KOPF}precision highp sampler2DArray;
in vec2 q,vS,vVoll,vTM;in vec4 vT;in vec3 A,B,C;flat in float vL,vAsp,vFein;in float vAuf,vA,vPlatte,vGlanz;out vec4 o;
uniform sampler2DArray uK;uniform sampler2D uT,uG;
void main(){vec2 h=vS*.5;vec2 z=abs(q)-h+18.;float d=length(max(z,0.))+min(max(z.x,z.y),0.)-18.;float w=max(fwidth(d),.001);
 float drin=1.-smoothstep(-w*.6,w*.6,d);vec2 p=vec2(q.x+h.x,h.y-q.y);float y=p.y/vS.y;
 vec3 g=mix(B*.85,A*.75,clamp(y*1.15,0.,1.))+vec3(.055)*(1.-y)*(1.-y);
 vec2 f=vec2(p.x/vS.x,p.y/vS.x/vAsp);
 vec2 k=clamp(f,0.,1.)*vVoll;vec2 t=mix(texture(uK,vec3(k,max(vL,0.)),-.6).rg*step(0.,vL),texture(uG,k,-.6).rg,vFein)*drin;
 float kurz=step(vS.y+3.,vAsp*vS.x);t*=1.-kurz*smoothstep(vS.y-62.,vS.y-14.,p.y);t*=smoothstep(.3,.85,vAuf);
 vec2 l=vec2(q.x,-q.y)/vTM+.5;vec2 ld=step(vec2(0.),l)*step(l,vec2(1.));
 float ti=texture(uT,vT.xy+clamp(l,0.,1.)*vT.zw,-.5).r*ld.x*ld.y*(1.-smoothstep(.1,.6,vAuf))*drin;
 if(!gl_FrontFacing){t=vec2(0.);ti=0.;}
 float a=drin*vPlatte;vec3 c=g*a;
 float rand=1.-smoothstep(.5,.9+w*1.3,abs(d+.8));c+=mix(C,vec3(1.),.25)*rand*vPlatte*(.28+.4*(1.-y))*(.7+vGlanz);
 c+=C*exp(-max(d,0.)*.16)*(1.-drin)*vPlatte*(.10+.5*vGlanz)*smoothstep(26.,8.,d);
 float m=clamp(t.r+ti,0.,1.);vec3 s=mix(vec3(.97,.97,1.),C*1.05,t.r>.02?clamp(t.g/max(t.r,.02),0.,1.):0.);
 c=mix(c,s,m);a=a+m*(1.-a);o=vec4(c,a)*vA;}`;

const SCHILD_VS = `${KOPF}
layout(location=0) in vec4 aOrt;layout(location=1) in vec4 aR;layout(location=2) in vec4 aU;layout(location=3) in vec4 aUv;layout(location=4) in vec3 aF;
uniform mat4 uM;out vec2 v;out float a;out vec3 F;
void main(){${ECKE}v=aUv.xy+(vec2(e.x,-e.y)*.5+.5)*aUv.zw;a=aOrt.w;F=aF;
 gl_Position=uM*vec4(aOrt.xyz+aR.xyz*e.x*aR.w+aU.xyz*e.y*aU.w,1.);}`;
const SCHILD_FS = `${KOPF}in vec2 v;in float a;in vec3 F;out vec4 o;uniform sampler2D uT;
void main(){float m=texture(uT,v,-.6).r*a;o=vec4(F*m,m);}`;

const PUNKT_VS = `${KOPF}layout(location=0) in vec4 aOrt;layout(location=1) in vec4 aF;uniform mat4 uM;uniform vec2 uG;out vec4 F;
void main(){gl_Position=uM*vec4(aOrt.xyz,1.);gl_PointSize=clamp(uG.y>0.?aOrt.w*uG.y/gl_Position.w:aOrt.w*uG.x,1.,64.);F=aF;}`;
const PUNKT_FS = `${KOPF}in vec4 F;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;
 float a=(pow(max(1.-d,0.),2.2)*.55+smoothstep(.36,.14,d))*F.a;o=vec4(mix(F.rgb,vec3(1.),smoothstep(.3,.0,d)*.7)*a,0.);}`;

const FLIEGER_VS = `${KOPF}layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aK;
uniform mat4 uM,uL;uniform vec4 uAus;out vec3 N,K;
void main(){N=mat3(uL)*aN;K=aK;vec4 p=uM*(uL*vec4(aP,1.));p.xy=(p.xy-uAus.xy*p.w)/uAus.zw;gl_Position=p;}`;
// Papier: vorn weiß, hinten in der Farbe der Region, an den Knicken ein Hauch dunkler
const FLIEGER_FS = `${KOPF}in vec3 N,K;out vec4 o;uniform vec4 uF;
void main(){vec3 n=normalize(N);if(!gl_FrontFacing)n=-n;float l=.5+.5*dot(n,normalize(vec3(-.45,.8,.55)));
 vec3 p=gl_FrontFacing?vec3(1.,.985,.96):mix(uF.rgb,vec3(1.),.12);vec3 c=mix(p*(uF.rgb*.3+.16),p,.12+.88*l*l);
 vec3 k=smoothstep(vec3(0.),fwidth(K)*1.15,K);o=vec4(c*mix(.8,1.,min(k.x,min(k.y,k.z))),1.);}`;
const STEMPEL_FS = `${KOPF}in vec2 v;out vec4 o;uniform sampler2D uT;uniform vec2 uS;void main(){o=texture(uT,v*uS.x)*uS.y;}`;
const SPUR_VS = `${KOPF}layout(location=0) in vec4 aP;uniform mat4 uM;out float a;void main(){a=aP.w;gl_Position=uM*vec4(aP.xyz,1.);}`;
const SPUR_FS = `${KOPF}in float a;out vec4 o;uniform vec4 uF;void main(){o=vec4(mix(uF.rgb,vec3(1.),.4)*a*uF.a,0.);}`;

export class Bild {
  // sparsam = Handy, schlicht = Handy, dessen Leistung wir nicht kennen
  constructor(leinwand, sparsam, schlicht = false) {
    this.leinwand = leinwand; this.schlicht = schlicht;
    this.sparsam = sparsam;
    this.ebenen = sparsam ? 28 : 56;
    const gl = leinwand.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 fehlt');
    this.gl = gl;
    this.bauen();
  }

  bauen() {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    this.p = {
      malen: this.programm(VOLL_VS, WOLKE_MALEN), grund: this.programm(VOLL_VS, GRUND_FS), decke: this.programm(VOLL_VS, DECKE_FS(this.schlicht)),
      wolke: this.programm(WOLKE_VS, WOLKE_FS), karte: this.programm(KARTE_VS, KARTE_FS),
      schild: this.programm(SCHILD_VS, SCHILD_FS), punkt: this.programm(PUNKT_VS, PUNKT_FS),
      flieger: this.programm(FLIEGER_VS, FLIEGER_FS), stempel: this.programm(VOLL_VS, STEMPEL_FS), spur: this.programm(SPUR_VS, SPUR_FS),
    };
    this.leer = gl.createVertexArray();
    this.netz = {
      wolke: this.puffer([4, 4, 4, 3, 3], 1), karte: this.puffer([4, 4, 4, 4, 4, 4, 4], 1), schild: this.puffer([4, 4, 4, 4, 3], 1),
      punkt: this.puffer([4, 4], 0), spur: this.puffer([4], 0), flieger: this.puffer([3, 3, 3], 0),
    };
    // Das Papier entsteht für sich, mit Tiefe und glatten Kanten, und wird dann ins Bild gesetzt.
    const N = this.sparsam ? 384 : 640, w = { N, t: this.textur(N, N, gl.RGBA8, false), viel: gl.createFramebuffer(), da: false };
    w.f = this.rahmen(w.t); gl.bindFramebuffer(gl.FRAMEBUFFER, w.viel);
    for (const [art, ort] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const x = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, x);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), art, N, N); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, ort, gl.RENDERBUFFER, x);
    }
    this.werk = w;
    // Viele hauchdünne Schichten übereinander: Mit nur 256 Helligkeitsstufen rundet jede anders, und der Nebel flimmert. Deshalb feinere Stufen, wo es geht.
    this.wolkenArt = gl.RGBA8;
    if (!this.schlicht && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) {
      const t = this.textur(4, 4, gl.RGBA16F, false), f = this.rahmen(t); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) this.wolkenArt = gl.RGBA16F;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t);
    }
    // Wolkenformen malt die Grafikkarte einmal beim Start.
    this.wolken = this.textur(1024, 1024, gl.RGBA8, true);
    const f = this.rahmen(this.wolken);
    gl.viewport(0, 0, 1024, 1024); gl.disable(gl.BLEND);
    gl.useProgram(this.p.malen.id); gl.bindVertexArray(this.leer); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    gl.bindTexture(gl.TEXTURE_2D, this.wolken); gl.generateMipmap(gl.TEXTURE_2D);
    // Platz für die Texte der aufgeklappten Karten.
    this.karten = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.karten);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 3, gl.RG8, EBENE_B, EBENE_H, this.ebenen);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fein = this.sparsam ? this.textur(1, 1, gl.RG8, false) : this.textur(EBENE_B * 2, EBENE_H * 2, gl.RG8, true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.klein = null;
  }

  programm(vs, fs) {
    const gl = this.gl, id = gl.createProgram();
    for (const [art, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(id, s);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(id));
    const u = {}, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const w = gl.getActiveUniform(id, i).name; u[w.replace('[0]', '')] = gl.getUniformLocation(id, w); }
    return { id, u };
  }

  puffer(teile, teiler) {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer(), n = teile.reduce((a, b) => a + b);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    let ab = 0;
    teile.forEach((t, i) => {
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, t, gl.FLOAT, false, n * 4, ab * 4); gl.vertexAttribDivisor(i, teiler); ab += t;
    });
    return { vao, vbo, n, gross: 0 };
  }

  laden(name, daten, laenge = daten.length) {
    const gl = this.gl, m = this.netz[name];
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    // Neu anlegen statt überschreiben: So muss die Grafikkarte nie auf den letzten Durchgang warten.
    gl.bufferData(gl.ARRAY_BUFFER, daten, gl.DYNAMIC_DRAW, 0, laenge);
    return laenge / m.n;
  }

  textur(b, h, art, mips) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(b, h))) + 1 : 1, art, b, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  rahmen(t) {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return f;
  }

  bogen(bild) {
    const gl = this.gl, t = this.textur(bild.width, bild.height, gl.R8, true);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, bild);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  karteLaden(ebene, bilder) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.karten);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    bilder.forEach((b, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, ebene, b.width, b.height, 1, gl.RG, gl.UNSIGNED_BYTE, b));
  }

  feinLaden(bild) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.fein); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RG, gl.UNSIGNED_BYTE, bild); gl.generateMipmap(gl.TEXTURE_2D);
  }

  groesse(b, h, r) {
    const B = Math.max(1, Math.round(b * r)), H = Math.max(1, Math.round(h * r));
    if (this.leinwand.width !== B || this.leinwand.height !== H) { this.leinwand.width = B; this.leinwand.height = H; }
    this.r = r;
    // Wolken sind weich: Sie werden immer klein gemalt und dann hochgezogen. Das spart auf Handys am meisten.
    const lang = this.schlicht ? 400 : this.sparsam ? 448 : 720, k = Math.min(1, lang / Math.max(B, H));
    const kb = Math.round(B * k), kh = Math.round(H * k);
    if (!this.klein || this.klein.b !== kb || this.klein.h !== kh) {
      const gl = this.gl;
      if (this.klein) for (const x of this.klein.x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
      this.klein = { b: kb, h: kh, x: [0, 1].map(() => { const t = this.textur(kb, kh, this.wolkenArt, false); return { t, f: this.rahmen(t) }; }) };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  an(name) { this.gl.useProgram(this.p[name].id); return this.p[name].u; }
  tex(einheit, art, t) { this.gl.activeTexture(this.gl.TEXTURE0 + einheit); this.gl.bindTexture(art, t); }

  wolkenMalen(n, daten, zahl, kam, grund) {
    const gl = this.gl, k = this.klein;
    gl.bindFramebuffer(gl.FRAMEBUFFER, k.x[n].f); gl.viewport(0, 0, k.b, k.h);
    if (grund) {
      const u = this.an('grund'); gl.bindVertexArray(this.leer); gl.disable(gl.BLEND);
      gl.uniform3fv(u.uA, grund[0]); gl.uniform3fv(u.uB, grund[1]); gl.uniform3fv(u.uC, grund[2]); gl.uniform1f(u.uSeite, k.b / k.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
    } else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (zahl) {
      const u = this.an('wolke'); this.laden('wolke', daten, zahl * 18); this.tex(0, gl.TEXTURE_2D, this.wolken);
      gl.uniformMatrix4fv(u.uM, false, kam.m);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, zahl);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.leinwand.width, this.leinwand.height);
  }

  beginn() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.leinwand.width, this.leinwand.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  decke(n) { const gl = this.gl; this.an('decke'); gl.bindVertexArray(this.leer); this.tex(0, gl.TEXTURE_2D, this.klein.x[n].t); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  punkte(daten, zahl, m, perspektive = 0) {
    if (!zahl) return;
    const gl = this.gl, u = this.an('punkt'); this.laden('punkt', daten, zahl * 8);
    gl.uniformMatrix4fv(u.uM, false, m); gl.uniform2f(u.uG, this.r, perspektive * this.r); gl.drawArrays(gl.POINTS, 0, zahl);
  }

  kartenMalen(daten, zahl, kam, farben, titel) {
    if (!zahl) return;
    const gl = this.gl, u = this.an('karte'); this.laden('karte', daten, zahl * 28);
    this.tex(0, gl.TEXTURE_2D_ARRAY, this.karten); this.tex(1, gl.TEXTURE_2D, titel); this.tex(2, gl.TEXTURE_2D, this.fein); gl.uniform1i(u.uG, 2);
    gl.uniform1i(u.uK, 0); gl.uniform1i(u.uT, 1); gl.uniform3fv(u.uFarbe, farben); gl.uniformMatrix4fv(u.uM, false, kam.m);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, zahl);
    gl.activeTexture(gl.TEXTURE0);
  }

  schilder(daten, zahl, m, bogen) {
    if (!zahl) return;
    const gl = this.gl, u = this.an('schild'); this.laden('schild', daten, zahl * 19); this.tex(0, gl.TEXTURE_2D, bogen);
    gl.uniformMatrix4fv(u.uM, false, m);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, zahl);
  }

  // Vor dem eigentlichen Bild aufrufen: faltet das Papier in ein eigenes kleines Bild.
  papierMalen(m, lage, farbe, papier, radius) {
    const gl = this.gl, w = this.werk, B = this.leinwand.width, H = this.leinwand.height, x = lage[12], y = lage[13], z = -lage[14]; w.da = z > 4; if (!w.da) return;
    const ry = (radius / z) * m[5] * 1.06, px = Math.ceil(ry * H / 2) * 2, n = Math.min(w.N, px), cx = Math.round(((x / z) * m[0] * 0.5 + 0.5) * B), cy = Math.round(((y / z) * m[5] * 0.5 + 0.5) * H);
    Object.assign(w, { px, n, x: cx - px / 2, y: cy - px / 2 }); if (w.x > B || w.y > H || w.x + px < 0 || w.y + px < 0 || px > H * 3) { w.da = false; return; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, w.viel); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, n, n); // nur löschen, was auch gebraucht wird
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = this.an('flieger'); this.laden('flieger', papier.daten, papier.zahl);
    gl.uniformMatrix4fv(u.uM, false, m); gl.uniformMatrix4fv(u.uL, false, lage); gl.uniform4fv(u.uF, farbe);
    gl.uniform4f(u.uAus, (cx / B) * 2 - 1, (cy / H) * 2 - 1, px / B, px / H); gl.drawArrays(gl.TRIANGLES, 0, papier.zahl / 9);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, w.viel); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, w.f);
    gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  papierSetzen() {
    const gl = this.gl, w = this.werk; if (!w.da) return;
    const u = this.an('stempel'); gl.bindVertexArray(this.leer); this.tex(0, gl.TEXTURE_2D, w.t); gl.uniform2f(u.uS, w.n / w.N, 1);
    gl.viewport(w.x, w.y, w.px, w.px); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.viewport(0, 0, this.leinwand.width, this.leinwand.height);
  }

  // linien = einzelne Striche (Boost), sonst ein durchgehendes Band (Flügelspuren)
  spur(daten, zahl, m, farbe, linien) {
    if (zahl < 2) return;
    const gl = this.gl, u = this.an('spur'); this.laden('spur', daten, zahl * 4);
    gl.uniformMatrix4fv(u.uM, false, m); gl.uniform4fv(u.uF, farbe); gl.drawArrays(linien ? gl.LINES : gl.TRIANGLE_STRIP, 0, zahl);
  }
}
