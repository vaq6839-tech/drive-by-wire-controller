import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
// Render chain: scene (MSAA, HDR) -> ambient shadow -> motion blur -> depth of field -> bloom -> sun shafts and flare -> film grade
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}';
const DEPTH = `uniform sampler2D tD;uniform mat4 pI,vI;uniform vec2 px;
float raw(vec2 q){return texture2D(tD,q).x;}vec3 vp(vec2 q,float d){vec4 p=pI*vec4(vec3(q,d)*2.-1.,1.);return p.xyz/p.w;}vec3 vp(vec2 q){return vp(q,raw(q));}`;
const mk = (fs, u) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }));
export class Post {
  constructor(renderer, scene, cam) {
    Object.assign(this, { r: renderer, scene, cam, dof: 0, focus: 5, blur: 0, bloomK: .34, flare: 1, q: { ao: true, dof: true, blur: true, rays: true }, prev: new THREE.Matrix4(), fresh: true, letter: 0, fade: 0 });
    const H = { type: THREE.HalfFloatType, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.a = new THREE.WebGLRenderTarget(4, 4, H); this.b = new THREE.WebGLRenderTarget(4, 4, H); this.aoT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.ray = new THREE.WebGLRenderTarget(4, 4, H);
    const D = () => ({ tD: { value: this.main.depthTexture }, pI: { value: cam.projectionMatrixInverse }, vI: { value: cam.matrixWorld }, px: { value: new THREE.Vector2() } });
    this.ao = mk(DEPTH + `varying vec2 u;uniform mat4 P;uniform float rad;float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){float d=raw(u);if(d>.99999){gl_FragColor=vec4(1.);return;}vec3 p=vp(u,d);vec3 a=vp(u+vec2(px.x,0.))-p,b=p-vp(u-vec2(px.x,0.)),c=vp(u+vec2(0.,px.y))-p,e=p-vp(u-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
      float R=clamp(-p.z*.09,rad*.06,rad),s=0.,q=h(gl_FragCoord.xy)*6.283,sr=R*P[1][1]/-p.z*.5;for(int i=0;i<14;i++){float t=(float(i)+.6)/14.,g=q+float(i)*2.39996;vec2 o=vec2(cos(g)*P[0][0]/P[1][1],sin(g))*sr*t;vec3 v=vp(u+o)-p;float l=length(v);s+=max(0.,dot(n,v)/(l+1e-4)-.09)*smoothstep(R*1.6,R*.2,l);}
      gl_FragColor=vec4(vec3(clamp(1.-s/14.*2.1,0.,1.)),1.);}`, { ...D(), P: { value: cam.projectionMatrix }, rad: { value: .7 } });
    this.mb = mk(DEPTH + `varying vec2 u;uniform sampler2D tC,tA;uniform mat4 pv,carI;uniform float amt,ao,foc,apr;uniform vec2 ap;float ah(vec2 q,float z){float s=0.,w=0.;for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){vec2 o=q+(vec2(i,j)+.5)*ap;float k=exp(-abs(vp(o).z-z)*3./max(.3,-z*.12));s+=texture2D(tA,o).x*k;w+=k;}return s/max(w,1e-3);}
      void main(){float d=raw(u);vec4 c=texture2D(tC,u);vec3 p=vp(u,d);if(d<.99999&&ao>0.)c.rgb*=mix(1.,ah(u,p.z),ao*smoothstep(90.,30.,-p.z));
      if(amt>.001){vec4 w=vI*vec4(p,1.);vec3 k=(carI*w).xyz;bool car=abs(k.x)<2.75&&abs(k.z)<1.35&&k.y>-.02&&k.y<1.6;if(!car){vec4 q=pv*w;vec2 v=(u-(q.xy/q.w*.5+.5))*amt;float l=length(v);v*=min(1.,.045/max(l,1e-5));if(l>.0008){float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec3 s=c.rgb;float n=1.;for(int i=1;i<11;i++){vec2 o=u-v*((float(i)-j)/10.-.5);vec4 W=vI*vec4(vp(o),1.);vec3 K=(carI*W).xyz;if(abs(K.x)<2.75&&abs(K.z)<1.35&&K.y>.0&&K.y<1.6)continue;s+=min(texture2D(tC,o).rgb,vec3(14.));n+=1.;}c.rgb=s/n;}}}
      gl_FragColor=vec4(min(c.rgb,vec3(60.)),clamp((-p.z-foc)/-p.z*apr,-1.,1.));}`, { ...D(), foc: { value: 5 }, apr: { value: 0 }, tC: { value: null }, tA: { value: this.aoT.texture }, pv: { value: this.prev }, carI: { value: new THREE.Matrix4() }, amt: { value: 0 }, ao: { value: 1 }, ap: { value: new THREE.Vector2() } });
    this.df = mk(DEPTH + `varying vec2 u;uniform sampler2D tC;uniform float asp;
      void main(){vec4 z0=texture2D(tC,u);float c0=z0.a,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;vec3 s=z0.rgb;float w=1.;const float M=.018;for(int i=1;i<96;i++){float r=sqrt(float(i)/96.),a=float(i)*2.39996+j;vec2 o=vec2(cos(a),sin(a)*asp)*r*M;vec4 q=texture2D(tC,u+o);float c=q.a,m=abs(c);float reach=c>c0+.02?min(m,abs(c0)):m;float k=smoothstep(r-.12,r+.04,reach);vec3 t=min(q.rgb,vec3(16.));float b=1.+max(0.,dot(t,vec3(.3,.5,.2))-1.)*.55;s+=t*k*b;w+=k*b;}gl_FragColor=vec4(s/w,c0);}`, { ...D(), tC: { value: null }, asp: { value: 1 } });
    this.d2 = mk(DEPTH + `varying vec2 u;uniform sampler2D tC;uniform float foc,apr;void main(){vec4 z0=texture2D(tC,u);float c=clamp(abs(z0.a)*3.5,0.,1.);vec3 s=z0.rgb;float w=1.;if(c>.04){for(int i=0;i<16;i++){float a=float(i)*2.39996,r=(sqrt(float(i)+.5)*.78)*c;vec2 o=u+vec2(cos(a),sin(a))*r*px;vec4 e=texture2D(tC,o);float k=smoothstep(.0,.1,abs(e.a));s+=e.rgb*k;w+=k;}}gl_FragColor=vec4(s/w,1.);}`, { ...D(), tC: { value: null }, foc: { value: 5 }, apr: { value: 0 } });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .62, 1.15);
    this.ry = mk(`varying vec2 u;uniform sampler2D tC,tD;uniform vec2 s;uniform float k,asp;void main(){vec2 d=(s-u)/26.;float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec2 p=u+d*j;vec3 c=vec3(0.);float w=1.;for(int i=0;i<26;i++){vec2 q=clamp(p,0.002,.998);float sky=step(.99999,texture2D(tD,q).x);vec2 e=(q-s)*vec2(asp,1.);c+=max(min(texture2D(tC,q).rgb,vec3(6.))-.75,0.)*sky*w*exp(-dot(e,e)*14.);w*=.955;p+=d;}gl_FragColor=vec4(c/26.*k,1.);}`, { tC: { value: null }, tD: { value: this.main.depthTexture }, s: { value: new THREE.Vector2() }, k: { value: 1 }, asp: { value: 1 } });
    this.fin = mk(`varying vec2 u;uniform sampler2D tC,tR,tD;uniform vec2 s,px;uniform float t,fl,asp,fade,vig;
      vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
      float ring(vec2 p,vec2 c,float r,float w){return smoothstep(w,0.,abs(length((p-c)*vec2(asp,1.))-r));}float disc(vec2 p,vec2 c,float r){return smoothstep(r,r*.55,length((p-c)*vec2(asp,1.)));}
      void main(){vec2 e=u-.5;float r2=dot(e,e);vec2 ca=e*r2*.0045;vec3 c=vec3(texture2D(tC,u-ca).r,texture2D(tC,u).g,texture2D(tC,u+ca).b);c+=texture2D(tR,u).rgb;
      if(fl>.001){float o=0.;for(int i=0;i<12;i++){float a=float(i)*2.4,q=sqrt(float(i)/12.)*.011;vec2 z=s+vec2(cos(a)/asp,sin(a))*q;o+=step(.99999,texture2D(tD,z).x)*step(0.,z.x)*step(z.x,1.)*step(0.,z.y)*step(z.y,1.);}o=o/12.*fl;vec2 v=.5-s;
      float st=exp(-abs(u.y-s.y)*170.)*exp(-abs(u.x-s.x)*2.3);c+=o*vec3(1.,.55,.28)*st*.38;c+=o*vec3(1.,.42,.14)*disc(u,s+v*1.35,.035)*.05;c+=o*vec3(.35,.8,.7)*disc(u,s+v*1.62,.075)*.03;c+=o*vec3(.9,.35,.55)*disc(u,s+v*2.15,.05)*.045;c+=o*vec3(.4,.55,1.)*ring(u,s+v*2.5,.16,.018)*.04;c+=o*vec3(1.,.6,.3)*exp(-length((u-s)*vec2(asp,1.))*6.5)*.13;}
      c=aces(c*1.30);float l=dot(c,vec3(.25,.65,.1));c=mix(c,c*vec3(.90,1.0,1.11),smoothstep(.45,.0,l)*.75);c=mix(c,c*vec3(1.05,1.0,.93),smoothstep(.35,.9,l));c=mix(vec3(l),c,1.16);c=pow(max(c,0.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);c*=1.-vig*smoothstep(.12,.72,r2*1.55);
      float g=fract(sin(dot(gl_FragCoord.xy+fract(t)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*.022*(1.-l*.6);gl_FragColor=vec4(c*(1.-fade),1.);}`,
      { tC: { value: null }, tR: { value: this.ray.texture }, tD: { value: this.main.depthTexture }, s: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, t: { value: 0 }, fl: { value: 0 }, asp: { value: 1 }, fade: { value: 0 }, vig: { value: .5 } });
    this.sun = new THREE.Vector3(); this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  size(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h); this.a.setSize(w, h); this.b.setSize(w, h); this.aoT.setSize(w >> 1, h >> 1); this.ray.setSize(w >> 2, h >> 2); this.bloom.setSize(w, h);
    for (const f of [this.ao, this.mb, this.df, this.d2]) f.material.uniforms.px.value.set(1 / w, 1 / h); this.mb.material.uniforms.ap.value.set(2 / w, 2 / h); const a = w / h; for (const f of [this.df, this.ry, this.fin]) f.material.uniforms.asp.value = a; this.fresh = true;
  }
  draw(f, to) { this.r.setRenderTarget(to); f.render(this.r); }
  render(dt, sunDir, carM) {
    const { r, cam, q } = this, vp = this.vpNow ??= new THREE.Matrix4(); r.setRenderTarget(this.main); r.clear(); r.render(this.scene, cam);
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.fresh) { this.prev.copy(vp); this.fresh = false; }
    if (q.ao) this.draw(this.ao, this.aoT); const m = this.mb.material.uniforms; m.tC.value = this.main.texture; m.foc.value = this.focus; m.apr.value = q.dof && this.dof > .01 ? this.dof : 0; m.ao.value = q.ao ? .9 : 0; m.amt.value = q.blur ? this.blur * Math.min(1.6, .0167 / Math.max(dt, .004)) : 0; m.carI.value.copy(carM).invert(); this.draw(this.mb, this.a); this.prev.copy(vp);
    let src = this.a; if (q.dof && this.dof > .01) { const d = this.df.material.uniforms; d.tC.value = src.texture; this.draw(this.df, this.b); const e = this.d2.material.uniforms; e.tC.value = this.b.texture; this.draw(this.d2, this.a); src = this.a; }
    this.bloom.strength = this.bloomK; this.bloom.render(r, null, src, dt, false);
    const s = this.sun.copy(cam.position).addScaledVector(sunDir, 800).project(cam), on = s.z < 1 ? Math.max(0, 1 - Math.max(Math.abs(s.x), Math.abs(s.y)) * .55) : 0, x = s.x * .5 + .5, y = s.y * .5 + .5, F = this.fin.material.uniforms, Y = this.ry.material.uniforms;
    const rays = q.rays && on > .01; if (rays) { Y.tC.value = src.texture; Y.s.value.set(x, y); Y.k.value = on * .55 * this.flare; this.draw(this.ry, this.ray); } F.tR.value = rays ? this.ray.texture : this.black; F.tC.value = src.texture; F.s.value.set(x, y); F.fl.value = on * this.flare; F.t.value = (F.t.value + dt * 7.3) % 100; F.fade.value = this.fade; this.draw(this.fin, null);
  }
}
