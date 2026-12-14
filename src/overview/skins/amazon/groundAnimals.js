import {Matrix4,Mesh,Quaternion,Vector3} from 'three'
import {luminousMaterial} from '../habitat/luminous.js'
import {groundModel,limbSizes} from './groundModel.js'

const vertexShader=`
uniform mat4 bones[16];
uniform vec3 spine[17];
attribute vec2 part;
varying vec3 N,local;
varying vec2 chart;
varying float region;
void main(){
  vec3 p=position,n=normal;
  if(part.y<0.){
    float x=clamp((p.x+.5)*16.,0.,15.999);
    int i=int(x);
    vec3 a=spine[i],b=spine[i+1];
    p+=mix(a,b,fract(x));
    n.x-=dot(n,b-a)*16.;
  }else{
    mat4 m=bones[int(part.y)];
    p=(m*vec4(p,1.)).xyz;
    n.x/=dot(m[0].xyz,m[0].xyz);
    n=mat3(m)*n;
  }
  N=normalMatrix*n;
  chart=uv;local=position;region=part.x;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragmentShader=`
uniform float heat,lit,blink,rest;
varying vec3 N,local;
varying vec2 chart;
varying float region;
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float disc(vec2 q,vec2 r){
  float d=length(q/r);
  float w=clamp(fwidth(d)*.5,.03,.4);
  return 1.-smoothstep(1.-w,1.+w,d);
}
void main(){
  vec3 n=normalize(N+vec3(.00001));
  if(n.z<0.)n=-n;
  vec3 dark=vec3(.022,.041,.049),gold=vec3(1.,.752,.218);
  vec3 cream=vec3(.933,.933,.681);
  float x=local.x,y=local.y,v=chart.y;
  float gloss=.14,exponent=24.,seam=0.;
  float r=floor(region+.5);
  vec3 c;
  #ifdef FROG
    c=mix(vec3(.035,.382,.207),vec3(.54,.848,.075),clamp(.39+.46*v+.09*sin(16.*x),0.,1.));
    if(r==0.){
      float waist=smoothstep(-.339,-.215,x)*(1.-smoothstep(.13,.213,x));
      float flank=waist*(1.-smoothstep(.29,.38,abs(v+.034)));
      float bar=sin(62.*x-1.86*v+.3*sin(85.*x));
      vec3 stripe=mix(vec3(.04,.253,.596),vec3(1.,.872,.32),smoothstep(.24,.51,bar));
      c=mix(c,stripe,flank);
      seam=.29*flank*thread(9.9*x-.29*v)+.48*waist*exp(-47.*abs(abs(v+.034)-.34));
      c=mix(c,cream,1.-smoothstep(-.54,-.38,v));
      vec2 grain=vec2(33.*x,11.*v);
      float fleck=smoothstep(.92,1.,hash(floor(grain)))*disc(fract(grain)-.5,vec2(.18));
      c=mix(c,cream,.77*fleck*smoothstep(.26,.42,v));
      float mouth=smoothstep(.206,.28,x)*(1.-smoothstep(.003,.009,abs(y-.311-.36*(x-.28)*(x-.28))));
      c=mix(c,dark,max(.79*mouth,disc(local.xy-vec2(.45,.389),vec2(.013,.009))));
    }
    if(r>=4.)c=mix(vec3(1.,.32,.029),gold,r==5.?.53:.23+.36*chart.x);
    if(r==1.)c=vec3(.388,.695,.09);
    gloss=.23;
  #else
    float band=.5+.5*cos(62.*x+1.8*v);
    c=mix(vec3(.055,.637,.546),vec3(.57,.857,.184),.34+.22*band+.28*v);
    if(r==0.){
      float tail=1.-smoothstep(-.13,.04,x);
      c*=1.-tail*.37*smoothstep(.07,.78,cos(80.*x+1.2*v));
      c=mix(c,cream,1.-smoothstep(-.57,-.33,v));
      vec2 dots=vec2(x*19.,v*2.46)+.23*sin(vec2(v*5.,x*47.));
      float size=hash(floor(dots));
      float spot=disc(fract(dots)-.5,vec2(.16+.19*size,.24+.17*size));
      c=mix(c,vec3(.87,.22,.098),spot*smoothstep(-.12,.04,v)*smoothstep(-.08,.03,x));
      seam=.63*spot*smoothstep(-.12,.04,v)+.32*thread(9.9*x+.26*v)*tail;
      float stripe=1.-smoothstep(.006,.012,abs(y-.141-.06*(x-.39)));
      c=mix(c,vec3(.771,.179,.062),stripe*smoothstep(.294,.369,x));
      float lip=smoothstep(.365,.404,x)*(1.-smoothstep(.001,.004,abs(y-.101-.093*(x-.395))));
      c=mix(c,dark,max(.76*lip,disc(local.xy-vec2(.483,.129),vec2(.005,.004))));
    }
    if(r>=4.)c=mix(c,cream,r==5.?.78:.4);
    if(r==1.)c=vec3(.801,.702,.204);
    // 아래로 갈수록 겹치는 미세한 비늘은 멀어지면 평균색으로 수렴한다.
    vec2 s=vec2(x*142.,v*18.);
    float detail=1.-smoothstep(.35,1.4,length(fwidth(s)));
    s.x+=.5*mod(floor(s.y),2.);
    c*=1.+detail*(.13*hash(floor(s))-.27*smoothstep(.38,.56,length(fract(s)-.5)));
  #endif
  if(r==2.){
    float d=length(chart);
    float radial=hash(floor(chart*46./max(.001,d)));
    #ifdef FROG
      c=mix(vec3(.721,.012,.023),vec3(1.,.263,.046),.42+.21*radial-.19*v);
      c=mix(c,vec3(.385,.661,.13),smoothstep(.945,.98,d));
      c=mix(c,dark,disc(chart,vec2(.231,.79)));
      c=mix(c,vec3(.326,.589,.112),smoothstep(.93,1.,abs(v)+blink));
    #else
      c=mix(vec3(.61,.402,.179),vec3(.998,.896,.497),radial);
      c=mix(c,dark,disc(chart,vec2(.218+.04*cos(23.*v),.91)));
    #endif
    c=mix(c,dark,smoothstep(.826,.92,d)*(1.-smoothstep(.93,.977,d)));
    gloss=.93;exponent=53.;
  }
  float rim=pow(1.-clamp(n.z,0.,1.),1.85);
  float glint=pow(max(0.,dot(n,normalize(vec3(-.31,.54,1.)))),exponent);
  float light=.725+.41*dot(n,normalize(vec3(-.32,.81,.52)));
  float energy=(.98+.08*heat+.19*lit)*(1.-.39*rest);
  vec3 edge=mix(c,vec3(.19,1.,.93),.52);
  if(r>=4.)edge=mix(c,cream,.43);
  float lines=.18*thread(5.*v+.45*sin(15.*chart.x));
  vec3 pattern=edge*lines+mix(c,cream,.42)*seam;
  float dust=motes(chart*vec2(r==0.?47.:12.,r==0.?7.:3.));
  vec4 glass=luminous(c*light,edge,pattern,rim,glint*(gloss+.54),dust,energy);
  if(r==2.)glass=vec4((c+glint*gloss)*energy,1.);
  gl_FragColor=glass;
}`

const {sin,cos,max,PI}=Math
const smooth=(x,a,b)=>{
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}

export function makeGroundAnimal(kind){
  const frog=kind===17
  const bones=Array.from({length:16},()=>new Matrix4())
  const spine=Array.from({length:17},()=>new Vector3())
  const uniforms={bones:{value:bones},spine:{value:spine},heat:{value:0},lit:{value:0},blink:{value:0},rest:{value:0}}
  const material=luminousMaterial({uniforms,defines:{FROG:frog},vertexShader,fragmentShader})
  const object=new Mesh(groundModel(frog),material)
  const axis=new Vector3(1,0,0),rot=new Quaternion(),scale=new Vector3(),dir=new Vector3()
  const root=new Vector3(),joint=new Vector3(),heel=new Vector3(),foot=new Vector3()
  const axisOfLeg=new Vector3(),bend=new Vector3(),palm=new Vector3()
  // 발목을 고정하고 두 뼈 길이로 관절을 푼다. 팔꿈치는 뒤로, 무릎은 앞으로 꺾인다.
  function flex(a,b,rear,side){
    axisOfLeg.subVectors(heel,root)
    const d=axisOfLeg.length(),along=(a*a-b*b+d*d)/(2*d)
    axisOfLeg.normalize()
    bend.set(rear?1:-1,frog&&rear?.13:.32,side*.44)
    bend.addScaledVector(axisOfLeg,-bend.dot(axisOfLeg)).normalize()
    joint.copy(root).addScaledVector(axisOfLeg,along).addScaledVector(bend,Math.sqrt(max(0,a*a-along*along)))
  }
  function link(index,from,to,length){
    dir.subVectors(to,from)
    scale.set(dir.length()/length,1,1)
    rot.setFromUnitVectors(axis,dir.normalize())
    bones[index].compose(from,rot,scale)
  }
  function update(f,time){
    const {beat=0,stride=0,jump=0,jumpPhase:p=0,phase=0,heat=0}=f
    uniforms.heat.value=heat
    uniforms.lit.value=f.light
    uniforms.rest.value=f.rest
    uniforms.blink.value=smooth(cos(time*1.29+phase),.994,1)
    const breath=sin(time*3.6+phase)
    const crouch=smooth(p,0,.147)-smooth(p,.147,.24)+.7*(smooth(p,.75,.837)-smooth(p,.837,1))
    const extend=smooth(p,.2,.4)-smooth(p,.49,.78)
    const reach=smooth(p,.2,.34)-smooth(p,.64,.78)
    for(let i=0;i<spine.length;i++){
      const x=i/16-.5
      if(frog){
        const tilt=jump*(.49-p)*1.02
        spine[i].set(-.039*crouch,.009*breath-.039*crouch+x*tilt+.036*jump,
          .016*sin(.83*time+phase)*smooth(x,.12,.4))
      }else{
        const tail=smooth(-x,-.06,.49),head=smooth(x,.26,.47)
        const sway=stride*(.017+.099*tail)*sin(beat+9*x)
        spine[i].set(0,(.003*breath+.005*stride*cos(2*beat))*(1-tail)+.008*head*sin(time*1.7+phase),
          sway+tail*.055*sin(time*1.52+phase+6*x)+head*.015*sin(time*.94+phase))
      }
    }
    for(let leg=0;leg<4;leg++){
      const rear=leg%2===1,side=leg<2?-1:1
      const [a,b,c,r]=limbSizes(frog,rear)
      let toeAngle=0
      if(frog){
        if(rear){
          root.set(-.3125,.162,.065*side).add(spine[3])
          heel.set(-.4-.487*extend,.071-.145*extend,side*(.248-.07*extend))
          const ankle=2.91*extend-.15
          foot.set(heel.x+.204*cos(ankle),heel.y-.071,heel.z+side*.204*sin(ankle))
          toeAngle=-side*2.43*extend
        }else{
          root.set(.1875,.242,.14*side).add(spine[11])
          heel.set(.242+.273*reach,.052+.135*reach,side*.268)
          foot.set(.285+.276*reach,.133*reach,side*.281)
          toeAngle=-.5*reach
        }
      }else{
        const gait=beat+(rear?PI:0)+(side>0?PI:0)
        const plant=(rear?-.028:.36)+.064*stride*sin(gait)
        const lift=.037*stride*max(0,cos(gait))
        const anchor=rear?9:13
        root.set(anchor/16-.5,.075,.041*side).add(spine[anchor])
        heel.set(plant+(rear?.017:-.025),.017+lift,side*(rear?.144:.13))
        foot.set(plant,lift,side*(rear?.162:.146))
        toeAngle=-.18*lift/.037
      }
      flex(a,b,rear,side)
      link(leg*4,root,joint,a)
      link(leg*4+1,joint,heel,b)
      palm.copy(foot)
      palm.y+=r*.19
      link(leg*4+2,heel,palm,c)
      const toes=bones[leg*4+3]
      if(rear&&frog)toes.makeRotationY(toeAngle)
      else toes.makeRotationZ(toeAngle)
      toes.setPosition(foot)
    }
  }
  return {object,update,dispose(){object.geometry.dispose();material.dispose()}}
}
