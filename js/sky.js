// The real sky. Sunlight is scattered through a true-scale atmosphere (kilometres, not game units),
// so the colour, the horizon and the curve of the Earth are right at every height from the pad to orbit.
import * as THREE from 'three';
import { T, touch, clamp, lerp } from './core.js';

export const LAYERS = [
  { id: 'troposphere', name: 'Troposphere', a: 0, b: 12, c: '#7cc4ff', say: 'This is where we live.', fact: 'It holds about three quarters of all the air, and almost all weather happens here. Airliners cruise near its top.' },
  { id: 'stratosphere', name: 'Stratosphere', a: 12, b: 50, c: '#5a8dff', say: 'You are above the weather now.', fact: 'The ozone layer is here. It soaks up harmful ultraviolet light, which is why the air gets warmer as you climb.' },
  { id: 'mesosphere', name: 'Mesosphere', a: 50, b: 85, c: '#7a6cf0', say: 'Watch for shooting stars.', fact: 'Most meteors burn up here. It is the coldest layer, close to −90 °C near the top, and home to the highest clouds on Earth.' },
  { id: 'thermosphere', name: 'Thermosphere', a: 85, b: 600, c: '#c06ae0', say: 'Almost nothing left to breathe.', fact: 'Auroras glow here and the space station orbits here. The few air particles are very hot, yet so far apart that it would feel freezing.' }
];
export const layerAt = km => LAYERS.find(l => km < l.b) || LAYERS[3];
// U.S. Standard Atmosphere, 1976: temperature in °C and pressure as a share of sea level.
const TT = [[0, 15], [11, -56.5], [20, -56.5], [32, -44.5], [47, -2.5], [51, -2.5], [71, -58.5], [86, -86], [91, -86], [100, -78], [110, -33], [120, 87], [150, 361], [200, 581], [300, 703], [408, 722]];
const PP = [[0, 1], [5.5, 0.5], [11, 0.2234], [20, 0.054], [32, 0.00857], [47, 0.00109], [51, 6.6e-4], [71, 3.9e-5], [86, 3.7e-6], [100, 3.2e-7], [408, 1e-11]];
const look = (tb, x, log) => { for (let i = 1; i < tb.length; i++) if (x <= tb[i][0]) { const [a, u] = tb[i - 1], [b, v] = tb[i], t = (x - a) / (b - a); return log ? Math.exp(lerp(Math.log(u), Math.log(v), t)) : lerp(u, v, t); } return tb[tb.length - 1][1]; };
export const airTemp = km => look(TT, km), airShare = km => look(PP, km, true);

const SITE = [28.6, -80.6], R = 6371, D = Math.PI / 180;
export class Atmosphere extends THREE.Mesh {
  constructor({ sun, storm = 0, night = false }) {
    super(new THREE.SphereGeometry(20000, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, defines: { N: touch ? 12 : 20 },
      uniforms: { h: { value: 0.05 }, sun: { value: sun.clone().normalize() }, tilt: { value: new THREE.Matrix3() }, ecef: { value: new THREE.Matrix3() }, site: { value: new THREE.Vector2() }, day: { value: T.earth }, ngt: { value: T.night }, cld: { value: T.clouds }, wat: { value: T.water }, elv: { value: T.elev }, coast: { value: T.coast }, nz: { value: T.noise }, t: { value: 0 }, storm: { value: storm }, dark: { value: night ? 1 : 0 }, gain: { value: 1 }, px: { value: 0.001 } },
      vertexShader: `varying vec3 dir;void main(){dir=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;gl_Position.z*=.999999;}`,
      fragmentShader: `precision highp float;
      uniform float h,t,storm,dark,gain,px;uniform vec3 sun;uniform mat3 tilt,ecef;uniform vec2 site;uniform sampler2D day,ngt,cld,wat,elv,coast,nz;varying vec3 dir;
      const float R=6371.,PI=3.14159265;const vec3 bR=vec3(5.8e-3,13.5e-3,33.1e-3),bO=vec3(.65e-3,1.88e-3,.085e-3);const float bM=3.6e-3;
      // Optical depth towards the Sun without marching (Chapman approximation)
      float ch(float X,float u,float c){float k=sqrt(X+u);if(c>=0.)return k/(k*c+1.)*exp(-u);float x0=sqrt(max(1.-c*c,0.))*(X+u);if(x0<X-3.)return 60.;return 2.*sqrt(x0)*exp(X-x0)-k/(1.-k*c)*exp(-u);}
      vec3 toSun(float hh,float mu){float r=max(ch(R/8.,max(hh,0.)/8.,mu),0.)*8.,m=max(ch(R/1.2,max(hh,0.)/1.2,mu),0.)*1.2;float oz=max(0.,1.-abs(hh-25.)/15.)*15./max(mu+.12,.06);return exp(-min(vec3(60.),bR*r+bM*1.1*m+bO*oz));}
float fp;vec4 X(sampler2D s,vec2 u,float k){return textureLod(s,u,log2(max(fp*k,.001)));}
      vec4 cloud(vec2 q,vec2 uv,float near){float c=X(cld,uv,.102).r;vec4 a=X(nz,q/1400.,.73),b=X(nz,q/370.+.31,2.77),d=X(nz,q/92.+.17,11.1);float f=a.r*.42+b.r*.33+d.g*.25;
        if(h<150.){float w=1.-smoothstep(60.,150.,h);f+=(X(nz,q/23.,44.5).r-.5)*.22*w+(X(nz,q/6.1+.5,168.).g-.5)*.13*w*step(h,70.);}
        float cov=clamp(c*1.35+storm*.55*near+.13,0.,1.);float v=smoothstep(1.-cov-.12,1.-cov+.34,f);return vec4(v,f,c,0.);}
      void main(){
        vec3 d=normalize(tilt*normalize(dir));float r0=R+h,b=d.y*r0,c=h*(2.*R+h),q2=b*b-c;bool gnd=b<0.&&q2>0.;float A=100.,cA=(h-A)*(2.*R+h+A),qA=b*b-cA;vec3 col=vec3(0.),Tv=vec3(1.);float t0=0.,t1=0.;
        if(qA>0.){float s=sqrt(qA);t0=max(0.,-b-s);t1=max(0.,-b+s);}
        float tg=gnd?-b-sqrt(q2):0.;if(gnd)t1=tg;
        float mu=dot(d,sun),pR=.0597*(1.+mu*mu),g=.76,pM=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(max(1.+g*g-2.*g*mu,1e-4),1.5));
        vec3 sR=vec3(0.),sM=vec3(0.),ms=vec3(0.);float oR=0.,oM=0.,oO=0.,L=t1-t0;
        if(L>0.){float pv=0.;for(int i=0;i<N;i++){float x=(float(i)+1.)/float(N);float e=h<A?x*x:x;float tt=t0+L*e,dt=L*(e-pv),tm=tt-dt*.5;pv=e;float hh=sqrt(max(r0*r0+tm*tm+2.*tm*b,0.))-R;hh=max(hh,0.);
          float dR=exp(-hh/8.)*dt,dM=exp(-hh/1.2)*dt,dO=max(0.,1.-abs(hh-25.)/15.)*dt;vec3 P=vec3(d.x*tm,r0+d.y*tm,d.z*tm)/(R+hh);float m=dot(P,sun);vec3 Tl=toSun(hh,m)*exp(-(bR*(oR+dR*.5)+bM*1.1*(oM+dM*.5)+bO*(oO+dO*.5)));
          sR+=Tl*dR;sM+=Tl*dM;ms+=exp(-(bR*(oR+dR*.5)))*dR*smoothstep(-.14,.25,m);oR+=dR;oM+=dM;oO+=dO;}
          Tv=exp(-(bR*oR+bM*1.1*oM+bO*oO));}
        vec3 sky=(sR*bR*pR+sM*bM*pM)*12.5+ms*bR*vec3(.55,.62,.7)*.34;
        if(gnd){
          vec3 P=vec3(d.x*tg,r0+d.y*tg,d.z*tg)/R,E=normalize(ecef*P);float lat=asin(clamp(E.z,-1.,1.)),lon=atan(E.y,E.x);vec2 uv=vec2(lon/(2.*PI)+.5,lat/PI+.5),q=vec2(lon*.878,lat)*R,s=q-site;
          fp=tg*px/sqrt(max(-dot(P,d),.03));float dg=1.-smoothstep(1500.,5200.,tg),near=exp(-dot(s,s)/250000.),ms2=dot(P,sun);vec3 ls=toSun(.0,ms2);
          vec3 al=X(day,uv,.102).rgb;al=pow(al,vec3(.86))*1.35;float w=X(wat,uv,.051).r;vec4 n1=X(nz,q/310.,3.3),n2=X(nz,q/61.+.2,16.8);
          float fine=(1.-smoothstep(120.,420.,h))*dg;al*=mix(1.,.62+.5*n1.g+.32*n2.r,fine*(1.-w)*.9);al=mix(al,vec3(.012,.035,.075)*(1.+.5*n1.r),w*.75);
          float cw=(1.-smoothstep(36.,58.,length(s)))*(1.-smoothstep(150.,300.,h));if(cw>0.){vec2 cu=vec2(s.x,-s.y)/124.;vec3 cc=X(coast,vec2(.5+cu.x,.5-cu.y),16.5).rgb;al=mix(al,cc,cw);w=mix(w,smoothstep(.01,.05,cc.b-cc.r),cw);}
          float e1=X(elv,uv,.051).r,e2=X(elv,uv+vec2(sun.x,-sun.z)*.0006,.051).r;al*=1.+clamp((e1-e2)*7.,-.45,.6)*(1.-w);
          float nd=max(ms2,0.);vec3 lit=ls*nd*2.5+vec3(.16,.26,.42)*.3*smoothstep(-.12,.3,ms2);vec3 gr=al*lit;
          vec3 V=-d,H=normalize(sun+V);vec3 wn=normalize(P+vec3(n2.r-.5,0.,n2.g-.5)*.10+vec3(n1.g-.5,0.,n1.b-.5)*.05);float sp=pow(max(dot(wn,H),0.),130.)*2.6+pow(max(dot(P,H),0.),24.)*.12;float fr=.03+.97*pow(1.-max(dot(P,V),0.),5.);gr+=w*(ls*sp*1.5*smoothstep(-.02,.1,ms2)+vec3(.10,.20,.36)*fr*nd*.6);
          vec3 nl=X(ngt,uv,.102).rgb;float ct=clamp(nl.r*1.3-nl.b*.72-.012,0.,1.);gr+=vec3(1.,.7,.36)*ct*(1.2+6.5*n2.g*n2.g*1.6)*(1.-smoothstep(-.1,.06,ms2));
          vec4 k=cloud(q,uv,near);vec2 sd=normalize(vec2(sun.x,-sun.z)+1e-4);vec4 k2=cloud(q+sd*(6.+h*.03),uv,near);float sh=cloud(q+sd*11.,uv,near).x;gr*=1.-sh*.5*nd;
          float th=clamp(.62+(k.y-k2.y)*2.6-(k2.x-k.x)*.35,.22,1.25);vec3 cc=ls*(nd*2.05+.12)*th+vec3(.2,.3,.46)*.3*smoothstep(-.1,.3,ms2);cc=mix(cc,cc*vec3(.55,.58,.64),storm*near*.7);cc+=dark*vec3(.012,.015,.022);
          col=mix(gr,cc,k.x*.96);col=col*mix(Tv,vec3(1.),.22)+sky*mix(.8,.46,smoothstep(20.,150.,h));
        }else{col=sky;
          float ht=b<0.?sqrt(max(r0*r0-b*b,0.))-R:h;float nt=1.-smoothstep(-.12,.1,sun.y);
          // Airglow: a thin green line near 95 km, seen edge-on from above
          if(h>90.)col+=vec3(.18,.5,.24)*exp(-(ht-95.)*(ht-95.)/25.)*.16*(.25+nt);
          if(h>90.&&nt>.05&&ht>88.){float az=atan(d.x,-d.z);float nn=texture2D(nz,vec2(az*1.7+t*.004,.3)).r,nq=texture2D(nz,vec2(az*9.+t*.01,ht*.0006+.6)).g;float bd=smoothstep(.45,.75,nn)*exp(-az*az*1.1);float y=(ht-100.)/130.;col+=nt*bd*(vec3(.12,1.,.42)*exp(-pow(max(y,0.)*3.2,1.2))+vec3(.8,.12,.4)*exp(-(y-.75)*(y-.75)*6.2)*.35)*smoothstep(-.08,.03,y)*(.35+1.1*nq)*.5;}
          // Noctilucent clouds, the highest on Earth, near 83 km
          if(h>30.&&h<84.&&d.y>0.){float c8=(h-83.)*(2.*R+h+83.);float t8=-b+sqrt(max(b*b-c8,0.));vec2 q8=site+vec2(d.x,-d.z)*t8;float v=texture2D(nz,q8/vec2(1500.,800.)).r*texture2D(nz,q8/vec2(420.,260.)+.3).b;col+=vec3(.42,.72,1.)*pow(v,2.)*.3*smoothstep(30.,55.,h)*exp(-t8/420.)*smoothstep(20.,120.,t8);}
          float sd=smoothstep(.99996,.999985,mu);col+=vec3(1.,.95,.88)*sd*30.*Tv;
          col+=dark*vec3(.004,.007,.016)*exp(-h/20.)*(1.+2.*pow(1.-clamp(d.y,0.,1.),4.));
        }
        float mk=storm*exp(-h/7.);if(mk>.01){vec3 ov=mix(vec3(.30,.34,.38),vec3(.10,.12,.15),clamp(d.y*1.5,0.,1.))*(1.-dark*.93);vec4 n=texture2D(nz,d.xz/(d.y+.16)*.09+t*.0008);ov*=.72+.6*n.r;col=mix(col,ov,min(1.,mk*1.05));}
        if(!(col.r>=0.&&col.g>=0.&&col.b>=0.))col=vec3(0.);gl_FragColor=vec4(min(col*gain,vec3(60.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }));
    this.frustumCulled = false; this.renderOrder = 10; /* after solid things, so hidden sky costs nothing */ this.u = this.material.uniforms; this.m4 = new THREE.Matrix4(); this.sunP = sun.clone().normalize(); this.sunW = this.sunP.clone(); this.set(0.05, 0, 0);
  }
  // Height in km, distance flown in km, and how far the rocket has pitched over (radians).
  set(km, down, pitch) {
    const u = this.u; u.h.value = Math.max(0.02, km); const az = 58 * D, lat = (SITE[0] + down * Math.cos(az) / 111.2) * D, lon = (SITE[1] + down * Math.sin(az) / (111.2 * Math.cos(SITE[0] * D))) * D, sa = Math.sin(lat), ca = Math.cos(lat), so = Math.sin(lon), co = Math.cos(lon);
    u.ecef.value.set(-so, ca * co, sa * co, co, ca * so, sa * so, 0, sa, -ca); u.site.value.set(SITE[1] * D * 0.878 * R, SITE[0] * D * R);
    this.m4.makeRotationX(-pitch); u.tilt.value.setFromMatrix4(this.m4); this.sunW.copy(this.sunP).applyMatrix4(this.m4.clone().transpose()); this.up = new THREE.Vector3(0, 1, 0).applyMatrix4(this.m4.clone().transpose()); this.dip = Math.acos(R / (R + Math.max(0.02, km)));
  }
  // 1 when the Sun is above the horizon, 0 when the Earth hides it
  sunUp() { return clamp((Math.asin(this.sunP.y) + this.dip + 0.006) / 0.02); }
}
