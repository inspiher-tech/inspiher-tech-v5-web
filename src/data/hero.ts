import type { HeroData, SpeechData } from "@/types/site";
import {
  EVENT_FINAL_DATE_LABEL,
  EVENT_FINAL_TARGET_ISO,
  VOICE_CAPTION_TUPLES,
  VOICE_CUE_EMPHASES,
} from "./eventConfig";

export const PORTRAIT_VERTEX_SHADER = `uniform sampler2D dep;
uniform float amp;
uniform vec4 faceMap;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec2 depTop = vec2(uv.x, 1.0 - uv.y) * faceMap.xy + faceMap.zw;
  vec2 depUv = clamp(vec2(depTop.x, 1.0 - depTop.y), vec2(0.0), vec2(1.0));
  vec3 p = position;
  p.z += (texture2D(dep, depUv).r - 0.4) * amp;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

export const PORTRAIT_VERTEX_SHADER_LITE = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const PORTRAIT_FRAGMENT_SHADER_LITE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D map,lids,lashes;uniform float blink,reveal,time,brow;uniform vec2 gaze;uniform vec4 faceMap;varying vec2 vUv;
const vec2 S=vec2(1309.,1126.);uniform float mo,mw;
float curve(float x,float x0,float x4,float c0,float c1,float h){float t=clamp((x-x0)/(x4-x0),0.,1.);return mix(c0,c1,t)+h*pow(max(sin(3.14159*t),.0001),.8);}
const vec4 BOX=vec4(480.,430.,400.,110.);
vec2 box(vec2 p){return vec2((p.x-BOX.x)/BOX.z,1.-(p.y-BOX.y)/BOX.w);}
vec2 look(vec2 p,float x0,float x4,vec2 c,vec2 iris){
 if(p.x<x0||p.x>x4)return p;
 float u=curve(p.x,x0,x4,c.x,c.y,-25.),l=curve(p.x,x0,x4,c.x,c.y,11.);
 float inside=smoothstep(u,u+4.,p.y)*(1.-smoothstep(l-4.,l,p.y));
 return p-gaze*inside*(1.-smoothstep(20.,34.,distance(p,iris)));}
vec2 browMove(vec2 p){
 if(abs(brow)<.01||p.y<378.||p.y>462.)return p;
 float dl=length(vec2((p.x-558.)/68.,(p.y-425.)/24.));
 float dr=length(vec2((p.x-798.)/68.,(p.y-425.)/24.));
 float wl=exp(-dl*dl*1.8),wr=exp(-dr*dr*1.8);
 float band=smoothstep(378.,398.,p.y)*(1.-smoothstep(446.,462.,p.y));
 p.y+=brow*(wl+wr)*band;
 return p;}
void lid(inout vec3 col,vec2 p,float x0,float x4,vec2 c){
 if(blink<.001||p.x<x0-14.||p.x>x4+14.)return;
 float u=curve(p.x,x0,x4,c.x,c.y,-25.),l=curve(p.x,x0,x4,c.x,c.y,11.);
 float top=u-17.,edge=mix(u-2.,l+1.,blink),shift=l+1.-edge,on=smoothstep(0.,.14,blink);
 if(p.y>top-3.&&p.y<edge+1.5){
  float w=smoothstep(top,edge,p.y);
  vec3 skin=texture2D(lids,box(vec2(p.x,p.y+shift*w))).rgb;
  col=mix(col,skin,on*(1.-smoothstep(edge-1.,edge+1.5,p.y)));
 }
 float sd=max(p.y-edge,0.)/4.;
 col*=1.-.22*exp(-sd*sd)*step(edge,p.y)*blink*(1.-blink)*step(x0,p.x)*step(p.x,x4);
 if(p.y>edge-6.&&p.y<edge+20.){vec4 k=texture2D(lashes,box(vec2(p.x,p.y+shift)));col=mix(col,k.rgb,min(k.a*1.4,1.)*on);}
}
vec2 talk(vec2 p,out float cav,out float q,out float t){
 cav=0.;q=0.;t=0.;
 if(abs(p.x-678.)>190.||p.y<640.||p.y>935.)return p;
 float dx=p.x-678.,dy=(p.y-711.)/52.,vy=exp(-dy*dy),side=1.-smoothstep(80.,150.,abs(dx));
 p.x=678.+dx/(1.+(mw>0.?mw*.05:mw*.15)*vy*side);
 t=(p.x-678.)/81.;
 float k=max(1.-t*t,.0001),seam=709.5+2.5*min(t*t,1.),up=mo*5.5*pow(k,.8),dn=mo*23.*pow(k,.75),dt=t/1.7,jaw=mo*15.*exp(-dt*dt);
 float yu=seam-up,yl=seam+dn;
 if(p.y<yu){p.y+=up*smoothstep(668.,yu,p.y);}
 else if(p.y>=yl){float s=mix(dn,jaw,smoothstep(yl,max(yl+45.,790.),p.y))*(1.-smoothstep(845.,930.,p.y));p.y-=s;}
 else if(yl-yu>.6){q=(p.y-yu)/(yl-yu);cav=smoothstep(0.,1.6,p.y-yu)*smoothstep(0.,1.6,yl-p.y);p.y=q<.5?seam-1.5:seam+1.5;}
 return p;}
void main(){
 vec2 bustTop=vec2(vUv.x,1.-vUv.y)*faceMap.xy+faceMap.zw;
 vec2 p=bustTop*S,q=p;
 bool inBust=bustTop.x>=0.&&bustTop.x<=1.&&bustTop.y>=0.&&bustTop.y<=1.;
 bool eyes=inBust&&p.y>425.&&p.y<540.;
 if(eyes){q=look(q,505.,613.,vec2(496.,500.),vec2(553.,491.));q=look(q,743.,852.,vec2(501.,496.),vec2(801.,491.));}
 if(inBust){q=browMove(q);}
 float cav=0.,mq=0.,mt=0.;
 if(inBust){q=talk(q,cav,mq,mt);}
 vec2 qTop=(q/S-faceMap.zw)/faceMap.xy;
 vec2 uv=vec2(qTop.x,1.-qTop.y);vec4 c=texture2D(map,uv);
 if(cav>0.){vec3 m=mix(vec3(.2,.05,.085),vec3(.075,.012,.03),smoothstep(0.,.4,mq));
  float teeth=(1.-smoothstep(.24,.38,mq))*(1.-smoothstep(.42,.74,abs(mt)))*smoothstep(.1,.4,mo);
  m=mix(m,vec3(.72,.64,.67)*(1.-.3*mt*mt)*(.78+.5*mq),teeth);
  m=mix(m,vec3(.43,.15,.2),smoothstep(.55,1.,mq)*max(1.-mt*mt*1.6,0.)*.85);
  c.rgb=mix(c.rgb,m,cav);}
 if(eyes){lid(c.rgb,p,505.,613.,vec2(496.,500.));lid(c.rgb,p,743.,852.,vec2(501.,496.));}
 float side=smoothstep(.1,.45,abs(vUv.x-.5));
 c.rgb+=vec3(.95,.25,1.)*(smoothstep(.0,.5,vUv.x-.5)*side*.08);
 c.rgb+=vec3(.35,.3,1.)*(smoothstep(.0,.5,.5-vUv.x)*side*.08);
 float neon=smoothstep(.35,.75,c.b-c.g)*smoothstep(.55,.9,c.b);
 c.rgb+=c.rgb*neon*(.12+.12*sin(time*2.2+vUv.y*12.));
 float front=reveal*1.5-.2;
 float on=1.-smoothstep(front-.25,front,vUv.x);
 float sw=(vUv.x-front+.1)*11.;
 vec3 col=mix(c.rgb*.35,c.rgb,on)+vec3(.65,.35,1.)*exp(-sw*sw)*.35*(1.-step(.999,reveal));
 col*=mix(.62,1.,smoothstep(0.,.24,vUv.y));
 float a=c.a;
 if(a<.02)discard;gl_FragColor=vec4(col,a);}`;

export const PORTRAIT_FRAGMENT_SHADER = "precision highp float;uniform sampler2D map,dep,lids,lashes;uniform float blink,reveal,time,light,lightY,brow;uniform vec2 gaze;uniform vec4 faceMap;varying vec2 vUv;\nconst vec2 S=vec2(1309.,1126.);uniform float mo,mw;\n// smooth almond curve between the eye corners (image pixels)\nfloat curve(float x,float x0,float x4,float c0,float c1,float h){float t=clamp((x-x0)/(x4-x0),0.,1.);return mix(c0,c1,t)+h*pow(max(sin(3.14159*t),0.),.8);}\nconst vec4 BOX=vec4(480.,430.,400.,110.);\nvec2 box(vec2 p){return vec2((p.x-BOX.x)/BOX.z,1.-(p.y-BOX.y)/BOX.w);}\n// gaze: nudge only the iris, inside the open aperture\nvec2 look(vec2 p,float x0,float x4,vec2 c,vec2 iris){\n if(p.x<x0||p.x>x4)return p;\n float u=curve(p.x,x0,x4,c.x,c.y,-25.),l=curve(p.x,x0,x4,c.x,c.y,11.);\n float inside=smoothstep(u,u+4.,p.y)*(1.-smoothstep(l-4.,l,p.y));\n return p-gaze*inside*(1.-smoothstep(20.,34.,distance(p,iris)));}\n// subtle eyebrow lift/relaxation masked above the upper eye margin\nvec2 browMove(vec2 p){\n if(abs(brow)<.01||p.y<378.||p.y>462.)return p;\n float dl=length(vec2((p.x-558.)/68.,(p.y-425.)/24.));\n float dr=length(vec2((p.x-798.)/68.,(p.y-425.)/24.));\n float wl=exp(-dl*dl*1.8),wr=exp(-dr*dr*1.8);\n float band=smoothstep(378.,398.,p.y)*(1.-smoothstep(446.,462.,p.y));\n p.y+=brow*(wl+wr)*band;\n return p;}\n// eyelid: clean closed-lid skin slides down over the eye, lashes travel on its edge\nvoid lid(inout vec3 col,vec2 p,float x0,float x4,vec2 c){\n if(blink<.001||p.x<x0-14.||p.x>x4+14.)return;\n float u=curve(p.x,x0,x4,c.x,c.y,-25.),l=curve(p.x,x0,x4,c.x,c.y,11.);\n float top=u-17.,edge=mix(u-2.,l+1.,blink),shift=l+1.-edge,on=smoothstep(0.,.14,blink);\n if(p.y>top-3.&&p.y<edge+1.5){\n  float w=smoothstep(top,edge,p.y);\n  vec3 skin=texture2D(lids,box(vec2(p.x,p.y+shift*w))).rgb;\n  col=mix(col,skin,on*(1.-smoothstep(edge-1.,edge+1.5,p.y)));\n  // soft contact shadow under a moving lid\n }\n col*=1.-.22*exp(-pow(max(p.y-edge,0.)/4.,2.))*step(edge,p.y)*blink*(1.-blink)*step(p.x,x4)*step(x0,p.x);\n if(p.y>edge-6.&&p.y<edge+20.){vec4 k=texture2D(lashes,box(vec2(p.x,p.y+shift)));col=mix(col,k.rgb,min(k.a*1.4,1.)*on);}\n}\n// speech: reshape the lips, drop the jaw and open a shaded mouth cavity\nvec2 talk(vec2 p,out float cav,out float q,out float t){\n cav=0.;q=0.;t=0.;\n if(abs(p.x-678.)>190.||p.y<640.||p.y>935.)return p;\n float dx=p.x-678.,vy=exp(-pow((p.y-711.)/52.,2.)),side=1.-smoothstep(80.,150.,abs(dx));\n p.x=678.+dx/(1.+(mw>0.?mw*.05:mw*.15)*vy*side);\n t=(p.x-678.)/81.;\n float k=max(1.-t*t,0.),seam=709.5+2.5*min(t*t,1.),up=mo*5.5*pow(k,.8),dn=mo*23.*pow(k,.75),jaw=mo*15.*exp(-pow(t/1.7,2.));\n float yu=seam-up,yl=seam+dn;\n if(p.y<yu){p.y+=up*smoothstep(668.,yu,p.y);}\n else if(p.y>=yl){float s=mix(dn,jaw,smoothstep(yl,max(yl+45.,790.),p.y))*(1.-smoothstep(845.,930.,p.y));p.y-=s;}\n else if(yl-yu>.6){q=(p.y-yu)/(yl-yu);cav=smoothstep(0.,1.6,p.y-yu)*smoothstep(0.,1.6,yl-p.y);p.y=q<.5?seam-1.5:seam+1.5;}\n return p;}\nvoid main(){\n vec2 bustTop=vec2(vUv.x,1.-vUv.y)*faceMap.xy+faceMap.zw;\n vec2 p=bustTop*S,q=p;\n bool inBust=bustTop.x>=0.&&bustTop.x<=1.&&bustTop.y>=0.&&bustTop.y<=1.;\n bool eyes=inBust&&p.y>425.&&p.y<540.;\n if(eyes){q=look(q,505.,613.,vec2(496.,500.),vec2(553.,491.));q=look(q,743.,852.,vec2(501.,496.),vec2(801.,491.));}\n if(inBust){q=browMove(q);}\n float cav=0.,mq=0.,mt=0.;\n if(inBust){q=talk(q,cav,mq,mt);}\n vec2 qTop=(q/S-faceMap.zw)/faceMap.xy;\n vec2 uv=vec2(qTop.x,1.-qTop.y);vec4 c=texture2D(map,uv);\n if(cav>0.){vec3 m=mix(vec3(.2,.05,.085),vec3(.075,.012,.03),smoothstep(0.,.4,mq));\n  float teeth=(1.-smoothstep(.24,.38,mq))*(1.-smoothstep(.42,.74,abs(mt)))*smoothstep(.1,.4,mo);\n  m=mix(m,vec3(.72,.64,.67)*(1.-.3*mt*mt)*(.78+.5*mq),teeth);\n  m=mix(m,vec3(.43,.15,.2),smoothstep(.55,1.,mq)*max(1.-mt*mt*1.6,0.)*.85);\n  c.rgb=mix(c.rgb,m,cav);}\n if(eyes){lid(c.rgb,p,505.,613.,vec2(496.,500.));lid(c.rgb,p,743.,852.,vec2(501.,496.));}\n // studio relight: normals from depth, key light follows the pointer\n vec2 depUv=clamp(vec2(bustTop.x,1.-bustTop.y),vec2(0.),vec2(1.));\n vec2 e=vec2(.018,0.);\n float dx=texture2D(dep,clamp(depUv+e.xy,vec2(0.),vec2(1.))).r-texture2D(dep,clamp(depUv-e.xy,vec2(0.),vec2(1.))).r;\n float dy=texture2D(dep,clamp(depUv+e.yx,vec2(0.),vec2(1.))).r-texture2D(dep,clamp(depUv-e.yx,vec2(0.),vec2(1.))).r;\n vec3 n=normalize(vec3(-dx*3.2,-dy*3.2,1.));\n vec3 L=normalize(vec3(light*1.1-.25,.45-lightY*.6,.85));\n float key=max(dot(n,L),0.);\n c.rgb*=.66+.46*key;\n c.rgb+=vec3(1.,.9,1.)*pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),40.)*.07;\n // coloured rim light along the silhouette and hair\n float rr=clamp(c.a-texture2D(map,uv+vec2(.016,.004)).a,0.,1.);\n float rl=clamp(c.a-texture2D(map,uv+vec2(-.016,.004)).a,0.,1.);\n float side=smoothstep(.1,.45,abs(vUv.x-.5));\n c.rgb+=vec3(.95,.25,1.)*(rr*.75+smoothstep(.0,.5,vUv.x-.5)*side*.07);\n c.rgb+=vec3(.35,.3,1.)*(rl*.7+smoothstep(.0,.5,.5-vUv.x)*side*.07);\n float neon=smoothstep(.35,.75,c.b-c.g)*smoothstep(.55,.9,c.b);\n c.rgb+=c.rgb*neon*(.14+.14*sin(time*2.4+vUv.y*14.));\n // fine film grain\n c.rgb+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.99,78.23)))*43758.55)-.5)*.035;\n // intro: a light sweeps across the face\n float front=reveal*1.5-.2;\n float on=1.-smoothstep(front-.25,front,vUv.x);\n float sw=(vUv.x-front+.1)*11.;\n vec3 col=mix(c.rgb*.35,c.rgb,on)+vec3(.65,.35,1.)*exp(-sw*sw)*.35*(1.-step(.999,reveal));\n col*=mix(.62,1.,smoothstep(0.,.24,vUv.y));\n float a=c.a;\n if(a<.02)discard;gl_FragColor=vec4(col,a);}";

export const WELCOME_SPEECH: SpeechData = {"fps": 30, "o": [0, 0, 0, 19, 58, 85, 91, 87, 82, 75, 89, 91, 87, 82, 74, 68, 59, 50, 41, 26, 15, 9, 5, 0, 0, 0, 0, 0, 38, 74, 89, 96, 98, 86, 79, 93, 96, 96, 91, 73, 44, 31, 64, 88, 86, 84, 67, 44, 43, 59, 47, 41, 56, 67, 70, 52, 32, 19, 33, 67, 66, 65, 68, 72, 62, 38, 25, 21, 48, 74, 72, 48, 32, 26, 25, 32, 72, 88, 92, 90, 76, 49, 33, 56, 67, 75, 69, 48, 30, 19, 63, 87, 94, 91, 83, 75, 62, 48, 42, 35, 24, 18, 13, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 43, 72, 76, 77, 78, 59, 36, 23, 14, 54, 81, 87, 91, 78, 49, 46, 74, 89, 95, 89, 76, 48, 31, 54, 79, 82, 81, 76, 64, 55, 60, 74, 75, 72, 67, 55, 43, 35, 30, 22, 14, 0, 0, 0, 0, 0, 0, 0, 0, 0, 42, 78, 77, 55, 34, 54, 73, 68, 46, 52, 74, 75, 79, 83, 77, 56, 35, 25, 64, 86, 85, 77, 73, 65, 43, 52, 84, 89, 67, 44, 33, 38, 57, 70, 79, 88, 88, 82, 74, 49, 35, 29, 44, 70, 85, 85, 69, 68, 76, 72, 70, 57, 42, 37, 56, 63, 61, 45, 43, 41, 26, 19, 53, 81, 67, 45, 30, 34, 55, 55, 52, 54, 49, 34, 21, 49, 57, 42, 26, 16, 10, 57, 80, 84, 84, 79, 77, 78, 77, 80, 81, 69, 55, 66, 74, 81, 86, 70, 75, 72, 49, 47, 66, 76, 74, 64, 43, 30, 56, 78, 79, 85, 79, 64, 44, 26, 16, 10, 7, 11, 33, 62, 75, 64, 41, 26, 16, 11, 48, 78, 74, 68, 65, 60, 55, 46, 48, 54, 63, 68, 69, 70, 69, 65, 50, 31, 21, 35, 56, 57, 53, 46, 39, 32, 27, 19, 12, 0, 0, 0, 0, 0, 0, 0, 0, 9, 58, 82, 78, 50, 31, 22, 18, 52, 79, 93, 94, 76, 69, 89, 88, 87, 84, 82, 81, 77, 75, 65, 43, 26, 17, 11, 46, 68, 76, 79, 67, 79, 93, 94, 87, 82, 74, 47, 32, 30, 27, 63, 79, 66, 41, 38, 74, 80, 71, 50, 53, 63, 72, 68, 67, 89, 96, 93, 88, 87, 82, 77, 72, 62, 43, 48, 67, 68, 59, 57, 72, 89, 93, 68, 64, 83, 84, 85, 86, 82, 77, 74, 73, 75, 76, 79, 79, 64, 44, 64, 88, 95, 98, 94, 66, 43, 29, 53, 69, 58, 51, 70, 71, 57, 36, 22, 42, 60, 66, 68, 57, 36, 24, 37, 56, 57, 52, 37, 25, 17, 34, 54, 55, 56, 53, 45, 37, 31, 25, 18, 11, 0, 0, 0, 0, 0, 0, 0, 0, 19, 65, 88, 96, 98, 99, 99, 99, 97, 92, 87, 80, 77, 67, 43, 52, 80, 64, 44, 63, 83, 83, 79, 59, 65, 81, 72, 49, 49, 70, 79, 85, 85, 69, 45, 28, 55, 81, 85, 82, 79, 79, 71, 52, 34, 22, 15, 53, 84, 91, 85, 62, 50, 56, 72, 79, 73, 55, 36, 60, 79, 75, 63, 42, 28, 20, 14, 9, 6, 3, 20, 49, 76, 85, 89, 92, 87, 71, 60, 60, 68, 68, 68, 69, 77, 79, 80, 74, 74, 71, 67, 61, 54, 42, 26, 15, 10, 7, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 29, 62, 77, 82, 91, 91, 74, 57, 74, 78, 69, 56, 41, 26, 17, 11, 6, 4, 0, 0, 0, 9, 47, 70, 82, 77, 55, 33, 19, 54, 84, 88, 87, 74, 46, 30, 41, 72, 80, 70, 45, 28, 60, 57, 42, 26, 17, 55, 67, 66, 64, 62, 62, 63, 58, 53, 53, 54, 51, 47, 43, 36, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 46, 82, 94, 97, 85, 56, 36, 25, 72, 90, 73, 46, 30, 22, 66, 89, 94, 88, 72, 56, 56, 74, 83, 92, 95, 88, 89, 91, 90, 84, 81, 79, 77, 65, 43, 28, 50, 75, 78, 78, 80, 71, 47, 39, 58, 67, 66, 64, 58, 46, 31, 19, 13, 8, 4, 0, 0, 0, 0, 0, 25, 70, 90, 96, 98, 99, 99, 99, 93, 64, 43, 34, 58, 72, 78, 85, 91, 86, 66, 41, 25, 14, 10, 67, 89, 88, 76, 67, 46, 29, 21, 57, 76, 81, 82, 69, 44, 55, 73, 58, 38, 24, 15, 11, 62, 84, 74, 47, 32, 57, 80, 90, 86, 83, 82, 83, 80, 74, 69, 60, 37, 22, 42, 74, 76, 62, 40, 26, 17, 37, 63, 71, 63, 40, 25, 45, 67, 80, 88, 74, 47, 31, 29, 55, 85, 95, 98, 95, 88, 75, 61, 45, 27, 16, 9, 5, 3, 0, 33, 52, 45, 30, 19, 19, 58, 78, 82, 81, 59, 37, 25, 56, 77, 78, 65, 42, 27, 36, 59, 71, 69, 51, 31, 25, 36, 65, 78, 75, 73, 76, 67, 44, 28, 34, 59, 70, 67, 59, 47, 33, 21, 13, 8, 4, 0, 0, 0, 3, 32, 75, 67, 45, 67, 73, 64, 44, 27, 23, 45, 49, 43, 37, 32, 21, 12, 0, 0, 0, 0, 0, 0, 0, 0, 6, 60, 87, 95, 92, 95, 97, 94, 93, 82, 53, 34, 25, 42, 78, 83, 82, 81, 80, 80, 78, 78, 80, 72, 50, 32, 20, 54, 52, 33, 21, 43, 56, 54, 49, 40, 32, 21, 12, 7, 4, 0, 3, 37, 75, 91, 94, 91, 75, 46, 27, 19, 45, 82, 79, 59, 52, 74, 89, 89, 79, 53, 33, 23, 54, 67, 62, 57, 55, 51, 48, 44, 42, 38, 28, 17, 10, 6, 3, 0, 0, 22, 53, 72, 90, 96, 85, 56, 65, 86, 87, 87, 85, 80, 55, 34, 22, 14, 24, 58, 64, 54, 39, 24, 43, 72, 79, 85, 82, 81, 74, 53, 41, 48, 66, 74, 71, 59, 36, 23, 32, 60, 75, 73, 64, 49, 33, 21, 13, 9, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 25, 67, 89, 96, 98, 94, 87, 85, 77, 56, 51, 82, 91, 91, 89, 81, 73, 57, 38, 49, 75, 91, 79, 50, 36, 25, 16, 10, 6, 5, 42, 69, 89, 96, 98, 77, 86, 95, 93, 74, 70, 83, 89, 96, 87, 57, 46, 58, 62, 54, 45, 38, 31, 22, 13, 8, 9, 6, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 52, 80, 68, 43, 26, 18, 44, 81, 90, 96, 95, 70, 44, 28, 22, 63, 75, 64, 55, 45, 63, 68, 49, 37, 37, 36, 69, 89, 86, 82, 73, 47, 30, 49, 78, 79, 80, 84, 89, 88, 89, 92, 95, 89, 88, 89, 83, 72, 61, 47, 37, 30, 20, 0, 0, 0, 0, 0, 0, 0, 0], "w": [0, 0, 0, 8, 38, 71, 67, 39, 8, -6, -5, 15, 33, 47, 63, 75, 75, 72, 54, 47, 30, 22, 14, 0, 0, 0, 0, 0, 32, 49, 22, -20, -44, -57, -56, -39, -16, -3, -21, -37, -30, 12, -6, -20, -32, -46, -45, 12, 20, 9, 18, 32, 38, 13, -25, -28, 13, 21, 8, -7, 7, 44, 46, 38, 16, 16, 20, 26, 26, 38, 53, 46, 47, 44, 24, 12, 9, 25, 40, 37, 18, 49, 50, 17, -7, -33, -33, 14, 31, 30, 24, 60, 82, 91, 95, 91, 79, 61, 37, 23, 30, 28, 24, 19, 0, 0, 0, 0, 0, 0, 0, 0, 0, 35, 56, 34, -11, -37, -35, 14, 25, 23, 11, 15, 13, -8, -34, -43, -14, -25, -15, 37, 66, 38, 23, 36, 15, -6, -19, -29, -36, 19, 54, 36, 17, 16, 21, 17, 17, 13, 12, 17, 23, 22, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 5, 1, 17, 36, 7, -10, -24, 1, -10, -14, -27, -26, -12, -14, -21, -22, 10, 6, 13, 23, 12, -23, -43, 13, 0, -13, -15, -1, 36, 34, 28, 32, 30, 28, 43, 63, 47, 30, 20, 38, 41, 40, 23, 5, 0, -5, -2, 7, -4, -34, -41, 7, 30, -1, -24, -36, 3, 10, 1, 20, 24, 0, -16, -7, 34, 40, 25, 16, 18, 10, -19, -34, -12, 12, 1, -1, 25, 33, 29, 22, -2, -13, -18, -21, -35, -14, 11, 23, 35, 38, 42, 63, 83, 66, 24, -21, -26, -23, -30, 27, 13, 9, 46, 67, 45, 41, 43, 13, -14, -25, -19, -1, 12, 5, 21, 22, 19, 15, 13, 17, -5, -35, -48, -2, 20, 22, 20, 5, -1, 17, 39, 30, 3, 2, 20, 27, 13, 44, 74, 88, 78, 47, 14, -4, 9, 22, 10, -9, 0, 8, 2, -6, -13, -8, 1, 5, 0, 0, 0, 0, 0, 0, 0, 0, 4, 13, 10, -2, 2, 27, 17, 8, -20, -45, -58, -65, -69, -31, -34, -35, -6, 32, 65, 65, 47, 21, 4, 26, 33, 30, 24, 7, 14, 17, 1, -20, -33, -39, -36, -12, 0, -10, -4, 25, 36, 38, 22, 17, 1, 24, 2, -33, -52, -60, -41, -24, -12, -17, -35, -42, -45, -43, -42, -50, -34, -18, -15, -32, -32, -4, 2, -2, -24, 13, 34, 24, -8, -39, 3, 4, -14, -29, -36, -15, -1, 18, 28, 28, 38, 34, -6, -37, -54, 8, -25, -41, -48, -48, -50, -58, -17, 2, -3, -13, -18, -3, 5, 6, 36, 46, 40, 12, 2, -13, -37, -47, 8, 24, 18, 3, -3, 3, 32, 35, 30, 18, 11, 15, 5, -8, -13, -20, -21, -8, 9, 13, 0, 0, 0, 0, 0, 0, 0, 0, -10, -30, -34, -30, -34, -45, -33, -2, 26, 37, 29, 12, -26, -45, 15, -3, -22, -29, 23, 9, 4, 13, 10, 7, 2, 11, 27, 21, 0, -9, -13, -30, -46, -45, 9, 27, 2, 7, 23, 27, 1, -31, -47, -17, 18, 26, 25, 4, -14, -26, -35, -17, 26, 40, 29, 11, 9, -13, 24, 5, -16, -27, -41, -3, 22, 26, 24, 19, 15, 10, 9, -17, -38, -49, -57, -63, -67, -71, -63, -49, -30, -16, -30, -44, -43, -41, -35, -8, 14, 20, 8, -7, -21, -24, -19, 3, 9, 10, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, -3, -22, -39, -38, -13, 4, 5, 5, -2, -10, -19, -28, -32, 5, 16, 16, 13, 8, 0, 0, 0, 8, 42, 39, -3, -32, -29, 7, 19, -1, -9, 4, 10, -1, -2, 24, 14, -6, -6, -2, 14, 21, 0, -7, 10, 26, 26, 7, 14, 21, 8, -27, -41, -34, -23, -12, -2, 3, 3, -2, -9, 11, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 26, 58, 46, 39, 17, 53, 54, 46, 12, -8, -22, -15, 18, 26, -2, -12, -17, -27, -34, -41, -23, -22, -28, -38, -46, -50, -44, -7, 51, 70, 54, 26, -19, -27, 23, 33, 17, 10, 2, -14, -29, -40, -6, -9, -15, -16, -19, -21, -22, -10, 21, 25, 23, 17, 13, 0, 0, 0, 0, 0, -12, -29, -33, -41, -54, -36, -16, -18, -27, -33, 21, 18, 8, -7, -23, -22, -2, 2, 9, 38, 37, 30, 20, 14, 19, 24, 33, 17, 7, 23, 28, 7, -1, -7, -24, -45, -13, -21, -26, -19, 23, 30, 27, 22, 11, 11, -1, -18, 18, -3, -34, -43, -32, -10, -5, -10, -10, 8, 23, 24, 17, 17, 25, 49, 63, 75, 69, 55, 42, 28, 25, 26, 38, 51, 45, 26, 14, 6, -9, -25, 10, 30, 26, -8, -37, -55, -65, -71, -75, -77, -75, -60, -40, -19, -2, 3, 4, 0, 28, 45, 28, 37, 33, 16, 7, 13, 0, -24, -33, 15, 28, 9, 0, -6, 6, 38, 39, 25, 17, 6, -5, -24, -4, 19, 34, 44, 53, 40, 4, 2, 3, 37, 39, 19, 11, 7, -2, -9, -15, 21, 27, 24, 18, 12, 0, 0, 0, 3, -3, -9, -16, -6, 0, 32, 67, 58, 28, 32, 21, 25, 34, 33, 37, 32, 24, 0, 0, 0, 0, 0, 0, 0, 0, 5, -3, 2, 1, -21, -45, -44, -29, -21, -33, -37, 11, 26, 7, 4, 16, 16, 20, 17, 10, 5, -9, -17, -20, 23, 36, 34, -2, -21, 4, 20, -1, -14, -21, -24, -23, -14, -5, -4, 1, 1, 0, -1, -20, -35, 2, 39, 57, 66, 52, 39, 26, -5, -25, -27, -31, -13, -28, -36, -36, -44, -18, 19, 28, 7, 10, 28, 24, 10, 0, -12, -27, -35, -34, -15, -3, 4, 6, 5, 0, 0, 19, 52, 50, -2, -36, -55, -57, -38, -27, -8, 5, -4, -22, -22, 18, 26, 24, 9, -6, -17, -17, -22, -1, -13, -20, -26, -45, -49, -11, 27, 43, 13, -1, 26, 66, 84, 86, 72, 55, 30, 2, -13, -24, -30, -33, 5, 20, 20, 17, 13, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -5, -31, -23, -21, -34, -47, -57, -62, -61, -58, -35, -20, 25, 66, 84, 56, 8, 6, 34, 14, -13, -16, -1, 41, 48, 43, 35, 26, 18, 13, -7, -36, -53, -63, -68, -67, -46, -37, -42, -51, -35, 6, 29, 19, 1, 47, 47, 2, 13, 35, 44, 45, 42, 37, 27, 17, 11, 10, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -6, -7, -7, 29, 35, 31, 5, -24, -27, -22, -34, -45, -37, 7, 21, 3, 8, 47, 47, 37, 23, 5, -5, 10, 2, -16, -23, -23, -17, -23, -34, -32, 11, -7, -16, -30, -35, -21, -15, -18, -43, -56, -60, -54, -47, -40, -27, -16, -19, -13, -19, -20, -4, 0, 0, 0, 0, 0, 0, 0, 0], "caps": VOICE_CAPTION_TUPLES, "emphases": VOICE_CUE_EMPHASES};

export const HERO_DATA: HeroData = {
  ariaLabel: "Code the unwritten.",
  kickerLead: "CODE THE",
  kickerMotto: "HEARTEN · EMPOWER · REINFORCE",
  headline: "UNWRITTEN.",
  pillVersion: "V5.0",
  pillLabel: "Agentic AI Competition",
  introCopy: "An Agentic AI coding competition for people ready to build beyond the prompt.",
  playLabel: "Play welcome",
  stopLabel: "Stop welcome",
  roadmapCta: {
    label: "View roadmap",
    href: "#roadmap",
  },
  organizedByLabel: "PROUDLY ORGANIZED BY",
  organizerLogoSrc: "/images/organizers-sltc-wie.webp",
  organizerLogoAlt:
    "SLTC IEEE Student Branch and IEEE Women in Engineering Student Branch Affinity Group of SLTC",
  countdownTitle: "Countdown to Finals",
  countdownTargetIso: EVENT_FINAL_TARGET_ISO,
  countdownDateLabel: EVENT_FINAL_DATE_LABEL,
  countdownPhaseLabel: "Phase 03 · Agentrix",
  welcomeAudioSrc: "/audio/welcome-voice.mp3",
  speech: WELCOME_SPEECH,
  portrait: {
    bustSrc: "/images/heroine-bust.webp",
    mobileChestSrc: "/images/heroine-chest-mobile.webp",
    bustAlt: "Cybernetic heroine with violet circuit lines and dragon hairpins",
    depthSrc: "/textures/heroine-depth.png",
    lidsSrc: "/textures/heroine-lids.png",
    lashSrc: "/textures/heroine-lash.png",
    vertexShader: PORTRAIT_VERTEX_SHADER,
    fragmentShader: PORTRAIT_FRAGMENT_SHADER,
    vertexShaderLite: PORTRAIT_VERTEX_SHADER_LITE,
    fragmentShaderLite: PORTRAIT_FRAGMENT_SHADER_LITE,
  },
};