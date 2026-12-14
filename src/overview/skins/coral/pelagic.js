import {BufferGeometry, CubicInterpolant, Float32BufferAttribute, Mesh} from 'three'
import {luminousMaterial} from '../habitat/luminous.js'
import {marine} from './patterns.js'

// 길이 1을 1000등분한 단면. 몸통은 [x, 등, 배, 옆 반경], 지느러미는
// [중심선과의 거리, 앞전 x, 뒷전 x, 높이, 두께] 순서다. 수직 지느러미는 y와 z를 바꿔 읽는다.
const shapes={
  26:{ // 범고래
    body:[
      [-400,0,0,0],[-376,22,-16,25],[-317,35,-24,21],[-217,55,-47,37],
      [-72,91,-77,66],[77,114,-96,90],[194,119,-104,109],[296,110,-101,105],
      [365,95,-88,87],[420,72,-70,70],[460,43,-53,49],[489,19,-37,29],[500,-8,-8,0],
    ],
    dorsal:[[81,106,-118,0,20],[119,48,-84,0,14],[188,-2,-72,0,10],
      [253,-42,-80,0,5],[294,-79,-95,0,2],[298,-93,-93,0,0]],
    pectoral:[[61,251,120,-47,17],[105,233,100,-67,18],[144,193,66,-90,17],
      [176,152,49,-112,13],[199,114,56,-129,7],[205,82,82,-132,0]],
    fluke:[[0,-340,-408,0,14],[44,-348,-444,6,12],[92,-375,-454,14,9],
      [151,-424,-466,12,6],[192,-482,-490,7,2],[196,-500,-500,4,0]],
  },
  27:{ // 고래상어
    body:[
      [-389,0,0,0],[-347,23,-22,24],[-277,36,-30,27],[-171,63,-50,43],
      [-35,89,-74,65],[126,103,-90,90],[236,100,-90,105],[336,83,-74,115],
      [411,55,-55,116],[472,30,-40,103],[491,13,-28,74],[498,4,-21,44],[500,-9,-9,0],
    ],
    dorsal:[[65,26,-172,0,17],[111,-14,-128,0,14],[171,-58,-119,0,10],
      [195,-88,-120,0,6],[204,-111,-111,0,0]],
    pectoral:[[52,187,27,-29,17],[102,154,44,-44,15],[160,91,5,-56,10],
      [213,13,-32,-63,7],[249,-50,-65,-59,3],[252,-70,-70,-56,0]],
    fluke:[[-160,-482,-482,0,0],[-140,-449,-473,0,4],[-88,-394,-433,0,9],
      [0,-322,-392,0,14],[83,-354,-409,0,11],[170,-420,-451,0,6],
      [213,-473,-483,0,3],[225,-500,-500,0,0]],
  },
  28:{ // 돌고래
    body:[
      [-409,0,0,0],[-375,21,-18,14],[-300,25,-28,19],[-181,37,-43,31],
      [-32,64,-62,50],[106,78,-78,67],[219,80,-75,72],[292,75,-60,69],
      [339,60,-48,53],[369,29,-40,36],[384,7,-37,31],[420,1,-32,23],
      [470,1,-25,17],[494,-1,-19,11],[500,-9,-9,0],
    ],
    dorsal:[[49,83,-126,0,11],[88,20,-89,0,10],[137,-39,-92,0,6],
      [161,-91,-114,0,4],[162,-135,-135,0,0]],
    pectoral:[[38,212,125,-38,11],[88,177,89,-59,10],[119,132,55,-79,7],
      [144,71,33,-92,4],[158,9,9,-94,0]],
    fluke:[[0,-349,-412,0,10],[40,-352,-442,5,9],[99,-399,-456,11,7],
      [151,-466,-481,13,4],[166,-500,-500,10,0]],
  },
  29:{ // 벨루가
    body:[
      [-409,0,0,0],[-368,31,-20,22],[-273,51,-42,34],[-142,80,-74,59],
      [8,95,-100,89],[152,99,-107,99],[248,89,-85,94],[301,85,-73,86],
      [354,105,-73,87],[403,108,-66,77],[437,81,-59,58],[448,38,-50,47],
      [444,4,-45,40],[473,-4,-41,35],[493,-9,-32,23],[500,-21,-21,0],
    ],
    pectoral:[[60,229,111,-47,18],[107,199,95,-79,16],[153,168,70,-111,13],
      [180,134,78,-126,8],[188,106,106,-128,0]],
    fluke:[[0,-329,-412,0,13],[51,-349,-438,0,11],[112,-406,-439,2,8],
      [160,-471,-477,-6,3],[164,-500,-500,-9,0]],
  },
  [marine.marlin]:{
    // 위턱부터 부리 끝까지 같은 단면으로 연결해 옆으로 돌 때도 선이 끊기지 않는다.
    body:[
      [-392,0,0,0],[-361,12,-11,14],[-325,13,-12,12],[-246,27,-25,21],
      [-135,54,-50,35],[-12,74,-68,51],[80,78,-68,52],[141,67,-58,46],
      [182,47,-44,37],[218,22,-26,24],[243,13,-10,13],[261,11,0,8],
      [321,13,4,5],[405,15,9,3],[483,17,15,1],[500,17,17,0],
    ],
    dorsal:[[25,118,-214,0,9],[44,129,-201,0,8],[62,128,-158,0,7],
      [79,117,-105,0,6],[101,101,-35,0,5],[149,62,6,0,3],[178,27,5,0,2],[188,2,2,0,0]],
    pectoral:[[34,116,28,-26,10],[71,84,13,-42,8],[112,37,-18,-60,5],
      [149,-24,-52,-73,3],[172,-87,-87,-85,0]],
    fluke:[[-161,-496,-496,0,0],[-135,-457,-473,0,3],[-77,-392,-425,0,5],
      [-28,-355,-397,0,9],[0,-341,-391,0,13],[28,-354,-397,0,9],
      [77,-391,-424,0,5],[135,-454,-472,0,3],[168,-500,-500,0,0]],
  },
}

function anatomy(kind){
  const {body,dorsal,pectoral,fluke}=shapes[kind]
  const positions=[],parts=[],uv=[],indices=[]
  // 지느러미까지 한 번에 그린다. 단면의 시작점과 끝점을 이어 법선도 연속으로 유지한다.
  function sweep(rows,part,sides,vertical=false,side=1){
    const n=rows.length-1
    const path=new CubicInterpolant(rows.map((_,i)=>i),rows.flat(),rows[0].length)
    const start=parts.length,steps=n*5
    for(let i=0;i<=steps;i++){
      const u=i/steps
      const [axis,top,bottom,radius,thickness]=path.evaluate(n*u)
      for(let j=0;j<sides;j++){
        const a=2*Math.PI*j/sides,v=Math.cos(a),s=Math.sin(a)
        const chord=(top+bottom+(top-bottom)*v)*.5
        if(part===0){
          // 고래상어의 넓적한 앞머리와 등 양쪽의 세로 융기.
          const head=kind===27?Math.max(0,Math.min(1,(axis-230)/180)):0
          const ridge=kind===27?Math.max(0,1-Math.abs(axis+60)/300)*3*Math.cos(16*a)*s*s:0
          positions.push(axis,chord,s*(radius*(1+.31*head*v*v)+ridge))
        }else{
          const depth=side*axis,d=radius+thickness*s*(1+.34*v)
          if(vertical)positions.push(chord,depth,d)
          else positions.push(chord,d,depth)
        }
        parts.push(part)
        uv.push(u,v)
        if(i===steps)continue
        const a0=start+i*sides+j,b0=start+i*sides+(j+1)%sides
        indices.push(a0,b0,a0+sides,b0,b0+sides,a0+sides)
      }
    }
  }
  sweep(body,0,48)
  if(dorsal)sweep(dorsal,3,16,true)
  const verticalTail=kind===marine.whaleShark||kind===marine.marlin
  if(verticalTail)sweep(fluke,2,20,true)
  if(kind===marine.whaleShark){
    sweep([[30,-192,-273,0,9],[62,-225,-251,0,5],[79,-263,-263,0,0]],3,12,true)
    sweep([[22,-204,-264,0,9],[52,-235,-258,0,5],[66,-268,-268,0,0]],3,12,true,-1)
  }else if(kind===marine.marlin){
    sweep([[10,-246,-310,0,5],[35,-268,-289,0,3],[49,-304,-304,0,0]],3,12,true)
    sweep([[10,-229,-300,0,5],[34,-252,-281,0,3],[48,-298,-298,0,0]],3,12,true,-1)
    sweep([[38,-126,-222,0,6],[62,-161,-197,0,3],[87,-223,-223,0,0]],3,12,true,-1)
  }
  for(const side of [-1,1]){
    sweep(pectoral,1,20,false,side)
    if(kind===27)sweep([[21,-82,-174,-38,7],[63,-118,-170,-58,5],[99,-176,-176,-61,0]],4,12,false,side)
    if(!verticalTail)sweep(fluke,2,20,false,side)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('part',new Float32BufferAttribute(parts,1))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.scale(.001,.001,.001)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.08
  return geometry
}

const vertexShader=`
attribute float part;
uniform float kind,beat,heat;
varying float region;
varying vec2 chart;
varying vec3 local,N;
mat2 spin(float angle){
  float c=cos(angle),s=sin(angle);
  return mat2(c,s,-s,c);
}
// Joint rotations run from tail to shoulder so the flukes follow the peduncle.
void flex(inout vec2 p,inout vec2 n,float joint,float amplitude){
  mat2 turn=spin(amplitude*(1.-smoothstep(joint-.09,joint+.095,position.x)));
  vec2 origin=vec2(joint,0.);
  p=turn*(p-origin)+origin;
  n=turn*n;
}
void main(){
  local=position; region=part; chart=uv;
  vec3 p=position,n=normal;
  bool shark=kind==27.;
  bool marlin=kind==${marine.marlin}.;
  bool lateral=shark||marlin;
  if(part==1.){
    float side=sign(p.z);
    vec2 pivot=vec2(side*(marlin?.04:shark?.075:.063),lateral?-.033:-.045);
    float swing=(lateral?.065:kind==29.?.24:.15)*sin(.62*beat-.75*uv.x+.41*side);
    mat2 flap=spin(side*swing);
    p.zy=flap*(p.zy-pivot)+pivot;
    n.zy=flap*n.zy;
  }
  vec2 spine=lateral?p.xz:p.xy,normal2=lateral?n.xz:n.xy;
  float phase=beat-(lateral?3.25:2.42);
  float drive=(.86+.32*heat)*(marlin?.74:kind==29.?.87:kind==28.?1.12:1.);
  flex(spine,normal2,-.354,drive*.39*sin(phase-1.26));
  flex(spine,normal2,-.228,drive*.245*sin(phase));
  flex(spine,normal2,-.048,drive*.184*sin(phase+1.05));
  flex(spine,normal2,.165,drive*.07*sin(phase+2.));
  if(lateral){p.xz=spine;n.xz=normal2;}
  else{p.xy=spine;n.xy=normal2;}
  N=normalMatrix*n;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragmentShader=`
uniform float kind,seconds,phase,age,heat,lit,rest,focus;
varying float region;
varying vec2 chart;
varying vec3 local,N;
const vec3 ice=vec3(.82,.974,1.),aqua=vec3(.23,.89,1.),ink=vec3(.009,.024,.074);
float fill(float d){
  float aa=max(.0002,.6*fwidth(d));
  return 1.-smoothstep(-aa,aa,d);
}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// Grow a field of luminous spots along the shark's back. Never remap a dot as it brightens.
float stars(vec2 p){
  vec2 id=floor(p);
  float seed=hash(id);
  vec2 d=fract(p)-.5+.28*(vec2(seed,hash(id+17.))-.5);
  float filled=smoothstep(seed-.09,seed+.08,.44+.66*age);
  float radius=(.095+.06*seed)*(.65+.49*age);
  float edge=length(d)-radius;
  float aa=clamp(.5*length(fwidth(p)),.002,.43);
  float pulse=.83+.17*sin(1.7*seconds+phase+seed*30.);
  return filled*pulse*((1.-smoothstep(-aa,aa,edge))+.26*exp(-dot(d,d)*21.));
}
void main(){
  vec3 n=normalize(N+vec3(1.e-6));
  if(n.z<0.)n=-n;
  float x=local.x,y=local.y,z=abs(local.z);
  float v=chart.y;
  float rim=pow(1.-clamp(n.z,0.,1.),2.);
  float light=max(0.,dot(n,normalize(vec3(-.28,.85,.66))));
  float spec=pow(max(0.,dot(n,normalize(vec3(-.17,.42,1.)))),39.);
  float drift=.75*seconds+phase;
  float wave=sin(31.*x+16.*z+1.4*sin(17.*y+drift))+cos(23.*y+27.*z+.7*drift+sin(x*21.-drift));
  float pool=smoothstep(1.22,1.99,wave)*smoothstep(-.62,.8,n.y);
  float shimmer=sin(59.*x+28.*z+1.3*wave-.68*drift)+cos(45.*y+71.*z+.78*drift+wave);
  pool+=.21*smoothstep(1.56,1.95,abs(shimmer))*smoothstep(-.18,.9,n.y);
  bool body=region<.5;
  vec3 coat,accent=aqua;
  float glow=0.,smile=0.,mark=0.;
  vec2 eye;
  if(kind==26.){
    // The white flank blaze hooks towards the belly. The real eye sits ahead of the eye patch.
    coat=mix(ink,vec3(.07,.18,.31),.28+.57*light);
    eye=(local.xy-vec2(.361,-.006))/vec2(.011,.009);
    if(body){
      float flank=-.058-.008*sin(18.*x)+.034*smoothstep(.19,.435,x);
      float belly=fill(y-flank)*smoothstep(-.28,-.115,x);
      float hook=length(vec2((x+.137)/.121,(y+.021+2.07*(x+.191)*(x+.191))/.019));
      vec2 patchUV=local.xy-vec2(.273,.029);
      float patchDist=length(vec2(patchUV.x/.069,(patchUV.y+.183*patchUV.x)/.029));
      mark=max(max(belly,fill(hook-1.)),fill(patchDist-1.));
      float saddle=length(vec2((x+.123)/.071,(v-.89+3.1*(x+.102))/.45));
      coat=mix(coat,vec3(.33,.51,.66),.84*fill(saddle-1.));
      float lip=y+.031+.012*sin((x-.36)*19.);
      smile=fill(abs(lip)-.0029)*smoothstep(.36,.379,x);
      glow=.29*fill(abs(patchDist-1.)-.074)+.26*fill(abs(y-flank)-.002);
    }else if(region==2.)mark=.64*fill(y+.001);
    coat=mix(coat,ice,mark);
  }else if(kind==27.){
    coat=mix(vec3(.065,.20,.32),vec3(.045,.49,.60),.17+.65*light);
    eye=(local.xy-vec2(.428,.004))/vec2(.010,.008);
    accent=vec3(.51,1.,.88);
    if(body){
      float lat=atan(y,max(.00001,z));
      float belly=1.-smoothstep(-.74,-.47,v);
      float rib=cos(x*92.+.57*sin(3.*lat+18.*x));
      float bands=.17*pow(.5+.5*rib,6.)*(1.-smoothstep(.15,.34,x));
      float keel=pow(.5+.5*cos(16.*lat),9.)*(1.-smoothstep(.09,.27,x));
      vec2 grid=vec2(25.*x+.129*sin(lat*3.),lat*(1.1+1.44*smoothstep(-.34,-.1,x)));
      // The cylindrical coordinates converge at the nose, so finish the spots before the lip.
      glow=(.92*stars(grid)+bands+.19*keel)*(1.-belly)*(1.-smoothstep(.41,.476,x));
      coat=mix(coat,ice*.89,belly);
      for(int j=0;j<5;j++){
        float g=float(j);
        float slits=x-.191-.023*g+.018*(1.-v*v*2.);
        float slit=fill(abs(slits)-.0037*(1.-1.9*v*v))*fill(abs(v+.04)-.56+.029*g);
        coat=mix(coat,ink,.85*slit);
        glow*=1.-slit;
      }
      float lip=y+.007+.70*z*z;
      smile=fill(abs(lip)-.007)*smoothstep(.423,.469,x);
    }else glow=.83*stars(vec2(x,region==1.?z:y)*34.);
  }else if(kind==${marine.marlin}.){
    accent=vec3(.26,.92,1.);
    eye=(local.xy-vec2(.175,.009))/vec2(.011,.011);
    if(body){
      float bill=smoothstep(.211,.261,x);
      float flank=1.-smoothstep(-.25,.66,v);
      coat=mix(vec3(.018,.044,.32),vec3(.025,.39,.74),flank);
      coat=mix(coat,ice,1.-smoothstep(-.63,-.02,v));
      coat=mix(coat,vec3(.38,.8,1.),bill);
      // The iridescent bars follow the flank and brighten with the school.
      float bars=cos(166.*x+.83*v+.34*sin(24.*x));
      float fade=smoothstep(-.335,-.24,x)*(1.-smoothstep(.076,.127,x));
      glow=(.38+.6*age)*smoothstep(.67,1.,bars)*fade*smoothstep(-.38,.43,v);
      glow+=.34*fill(abs(v+.07-.11*cos(11.*x))-.049)*fade+.47*bill;
      float gill=x-.124-.48*abs(y);
      smile=fill(abs(gill)-.0027)*fill(abs(v)-.65);
      smile+=fill(abs(y+.02-.23*(x-.17))-.0026)*smoothstep(.153,.184,x)*(1.-smoothstep(.241,.26,x));
    }else{
      coat=mix(vec3(.025,.039,.28),vec3(.035,.4,.89),.35+.55*light);
      glow=.36*thread((v+chart.x*.83)*9.)+.34*pow(abs(v),5.);
    }
  }else if(kind==28.){
    coat=mix(vec3(.035,.27,.48),vec3(.13,.66,.84),.23+.64*light);
    eye=(local.xy-vec2(.31,.007))/vec2(.012,.010);
    if(body){
      float line=v-.38+.21*cos(x*12.)+.15*sin(x*18.);
      float side=1.-smoothstep(-.12,.06,line);
      coat=mix(coat,vec3(.46,.85,.95),.87*side);
      coat=mix(coat,ice,1.-smoothstep(-.69,-.25,v));
      float mask=y+.014-.021*cos(10.*(x-.322));
      coat=mix(coat,vec3(.014,.16,.29),fill(abs(mask)-.014)*smoothstep(.15,.31,x)*(1.-smoothstep(.33,.402,x)));
      float lip=y+.016+.005*sin((x-.354)*23.)-.009*exp(-pow(abs(x-.338)*54.,2.));
      smile=fill(abs(lip)-.0025)*smoothstep(.32,.34,x);
      glow=.23*fill(abs(line)-.036)+.09*fill(abs(line-.13)-.016);
    }
  }else{
    // A pearl-white melon, a faint pink cheek and a low, finless dorsal ridge.
    accent=vec3(.65,.79,1.);
    coat=mix(vec3(.45,.58,.82),vec3(.94,.99,1.),.41+.57*light);
    eye=(local.xy-vec2(.367,.001))/vec2(.013,.011);
    if(body){
      float blush=length((local.xy-vec2(.349,-.025))/vec2(.057,.027));
      coat=mix(coat,vec3(1.,.63,.71),.61*exp(-blush*blush));
      float lip=y+.021+.012*sin((x-.391)*21.)-.011*exp(-pow(abs(x-.389)*52.,2.));
      smile=fill(abs(lip)-.0032)*smoothstep(.377,.392,x);
      float brow=y-.023-.011*cos((x-.373)*50.);
      coat*=1.-.135*fill(abs(brow)-.004)*fill(abs(x-.369)-.026);
    }else coat*=vec3(.61,.78,.98);
  }

  if(body){
    float flow=v*5.+.47*sin(12.*x+v)+.18*sin(29.*x+v*.6);
    float spine=v-.07+.14*sin(11.*x);
    glow+=.14*thread(flow)+.072*thread(flow*1.8+.21*sin(x*36.));
    glow+=.29*fill(abs(spine)-.021)*(1.-smoothstep(.21,.4,x));
  }else{
    float edge=pow(abs(v),8.);
    glow+=.41*edge+.22*thread((v+.37*chart.x)*6.);
  }
  float energy=(.93+.065*age+.06*heat+.16*lit)*(1.-.43*rest);
  vec3 edge=mix(accent,ice,.27+.2*n.y);
  float dust=motes(chart*vec2(body?57.:17.,body?6.:4.))*(.69+.44*age);
  vec3 pattern=accent*glow*(.89+.21*heat+.25*focus)+ice*(.22*pool+.15*mark);
  vec4 glass=luminous(coat*(.71+.28*light+.13*n.y),edge,pattern,rim,spec,dust,energy);
  glass=mix(glass,vec4(ink,1.),.94*smile);
  if(body){
    float r=length(eye);
    vec3 col=mix(vec3(.13,.20,.28),kind==29.?vec3(.43,.77,.93):vec3(.89,.64,.29),fill(r-1.1));
    col=mix(col,ink,fill(r-.86));
    col+=ice*fill(length(eye-vec2(.27,.36))-.31);
    glass=mix(glass,vec4(col*energy,1.),fill(r-1.35));
  }
  gl_FragColor=glass;
}`

export function makePelagic(kind){
  const geometry=anatomy(kind)
  const uniforms={kind:{value:kind}}
  for(const key of ['seconds','phase','beat','heat','age','lit','rest','focus'])uniforms[key]={value:0}
  const material=luminousMaterial({vertexShader,fragmentShader,uniforms})
  const object=new Mesh(geometry,material)
  return {
    object,
    update(f,t){
      uniforms.seconds.value=t
      uniforms.phase.value=f.phase
      uniforms.beat.value=f.beat
      uniforms.heat.value=f.heat
      uniforms.age.value=f.age
      uniforms.lit.value=f.light
      uniforms.rest.value=f.rest
      uniforms.focus.value=f.focus??0
    },
    dispose(){geometry.dispose();material.dispose()}
  }
}
