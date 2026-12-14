import {BufferGeometry,Float32BufferAttribute,CanvasTexture,Mesh,ShaderMaterial,Scene,OrthographicCamera,WebGLRenderer,DoubleSide} from 'three'
import {species,print} from './patterns'

const {sin,cos,PI,sqrt,abs,pow}=Math, tau=PI*2
const mix=(a,b,s)=>a+(b-a)*s
const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255)
const tint=(a,b,f)=>a.map((v,i)=>mix(v,b[i],f))
const black=rgb('#12203b'),white=rgb('#fffde3'),gold=rgb('#ffcf6f')
function anatomy(id){
  const p=species[id],fin=rgb(p.fin),edge=rgb(p.edge),base=rgb(p.base),dark=rgb(p.dark)
  const xyz=[],inks=[],uvs=[],flags=[],grow=[],chart=[],index=[]
  // 각 부위의 좌표와 성장에 따른 변위, 관절 가중치를 함께 저장한다.
  function patch(cols,rows,fn){
    const start=xyz.length/3
    for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
      const [point,ink,uv=[-1,0],flag=0,weight=0,delta=[0,0,0]]=fn(i/cols,j/rows)
      chart.push(i/cols,j/rows);xyz.push(...point);inks.push(...ink);uvs.push(...uv);flags.push(flag,weight);grow.push(...delta)
      if(i<cols&&j<rows){
        const a=start+i*(rows+1)+j,b=a+rows+1
        index.push(a,b,a+1,a+1,b,b+1)
      }
    }
  }
  function oval(x,y,z,w,h,d,c,tag=0,segments=16){
    patch(segments,12,(u,v)=>{
      const a=PI*(u-.5),q=tau*v,xx=sin(a),yy=cos(a)*sin(q),zz=cos(a)*cos(q)
      return [[x+w*xx,y+h*yy,z+d*zz],typeof c==='function'?c(xx,yy,zz):c,undefined,tag]
    })
  }
  function eye(x,y,z,r,side){
    oval(x,y,z,r*.46,r*.375,r*.38,black,6,12)
    oval(x+r*.05,y,z+side*r*.21,r*.28,r*.255,r*.19,black,6,12)
    oval(x+r*.18,y+r*.09,z+side*r*.36,r*.088,r*.07,r*.068,white,7,8)
  }
  if(id===0){
    // 등딱지는 볼록한 타원체 윗면, 배딱지는 얕은 아랫면을 쓴다.
    patch(36,44,(u,v)=>{
      const a=(u-.5)*PI,b=v*tau,x=sin(a),z=cos(a)*cos(b),y=cos(a)*sin(b)
      return [[x*.35-.061,y*(y<0?.081:.19),z*.257],y<0?rgb('#f2d897'):white,
        y<0?[-1,0]:[.5+x*.5,.5+z*.5],2]
    })
    patch(60,9,(u,v)=>{
      const a=u*tau,b=v*tau,r=1+.047*cos(b)+.014*cos(24*a)
      return [[.35*r*cos(a)-.061,.017*sin(b),.259*r*sin(a)],cos(a*24)>.76?white:sin(b)>.11?rgb('#c1b342'):gold]
    })
    const skin=(x,y,z)=>tint(rgb('#368969'),rgb('#ffe3a5'),Math.max(0,.5-y*.87))
    oval(.293,-.005,0,.15,.073,.08,skin)
    oval(.393,.038,0,.123,.082,.086,skin,0,28)
    oval(.467,.028,0,.058,.03,.057,rgb('#ffcf8b'))
    for(const s of [-1,1]){
      eye(.442,.06,s*.076,.022,s)

      for(let i=0;i<7;i++){
        const a=1.22+i*2.4,r=.28+(.51*i)/14,x=r*cos(a)*.85-.15,y=r*sin(a)*.78
        if(x>.03&&y>-.24)continue
        const z=sqrt(Math.max(.01,1-x*x-y*y))
        oval(.39+.123*x,.038+.082*y,s*.086*z,.009,.008,.006,rgb('#265c46'),0,6)
      }
      // 지느러미 뿌리를 축으로 끝부분은 한 박자 늦게 젓는다.
      for(const front of [true,false])patch(26,14,(t,v)=>{
        const theta=v*tau,thick=pow(sin(t*PI),.6),tip=front?.435:.205
        const x=(front?.18:-.29)+(front?.068*sin(t*PI)-.133*t:-.154*t)+cos(theta)*thick*(front?.095:.069)
        const y=-.04+thick*(front?.036:.022)*sin(theta)+.031*sin(PI*t)
        const z=s*((front?.127:.114)+tip*t)
        let col=tint(dark,base,.4+t*.55)
        if(cos(theta)>.75||sin(theta)<-.56)col=tint(base,gold,.7)
        else if(sin(t*30+cos(theta)*2.3)*cos(5*theta)>.23)col=tint(dark,black,.32)
        return [[x,y,z],col,undefined,front?3:4,t,[-.082*t*t,0,s*(front?.13:.033)*t]]
      })
    }
    oval(-.396,-.018,0,.071,.022,.027,dark)
  }else{
    const depth=[0,.128,.198,.153,.106,.164,.108,.10][id]
    function flank(u){
      const r=pow(Math.max(.00001,sin(PI*pow(u,1.32))),.67)
      return .18*(1-u)+r*.94
    }
    patch(44,32,(u,v)=>{
      const q=tau*v,r=flank(u),h=sin(q)*r
      return [[-.327+.797*u,depth*h+.014*sin(PI*u),cos(q)*r*(id===2?.081:.126)],white,[u,.5-sin(q)*.5],1,0,[0,.023*h,0]]
    })
    // 꼬리 끝으로 갈수록 휘어지고, 자라면서 더 넓게 갈라진다.
    patch(16,32,(u,v)=>{
      const r=2*v-1,flare=abs(r),long=id===3||id===4||id===7
      const fork=long?.155:.10
      const dx=-(.185+fork*flare*flare-.024*pow(flare,9))*u
      const dy=r*(.025+u*.118)
      const ray=Math.cos(v*50)>.56
      const color=u>.93||flare>.955?(id===1||id===3?black:edge):u>.81&&id===1?white:tint(fin,edge,ray?.5:.08)
      return [[-.30+dx,dy,.017*sin(v*PI)*sin(PI*u)],color,undefined,5,u,[-u*(.03+.085*flare*flare),r*u*.103,0]]
    })
    // 등지느러미와 배지느러미의 연조
    for(const s of [-1,1])patch(36,8,(t,u)=>{
      const k=t*.7+.046
      const sweep=Math.pow(sin(PI*t),.58), streamer=id===2?Math.exp(-pow((t-.86)*11,2)):0
      const x=-.327+k*.797-u*(.07+.117*sweep)
      const y=s*(flank(k)*depth*.68+u*(.027+sweep*(s===1?.082:.048)))
      const border=tint(id===3?black:fin,edge,(t*18%1)>.68?.38:.05)
      const c=u>.89?(id===1?black:edge):id===2&&t>.37&&t<.6?black:tint(border,dark,.14+.44*(1-u))
      return [[x,y,.009*u],c,undefined,5,u,[(-.168*sweep-(s>0?.41:.14)*streamer)*u,
        s*u*(.047*sweep+.013+(s>0?.188:.036)*streamer+flank(k)*.025),0]]
    })
    for(const s of [-1,1]){
      const k=id===2?.814:.82
      eye(-.327+k*.797,.031+depth*.1,s*flank(k)*(id===2?.077:.119),id===2?.024:.022,s)
      patch(12,12,(t,v)=>{
        const r=2*v-1,w=sin(t*PI)**.55
        return [[.182-t*.2,-.013-t*.045+r*w*.058,s*((id===2?.076:.12)+.062*t)],
          abs(r)>.93?(id===1?black:edge):tint(fin,edge,v*.54),undefined,8,t,[-.109*t,-.038*t,.016*t*s]]
      })
      if(id===2||id===3)patch(20,4,(t,v)=>{
        const y=-depth*.69-.06*t+(v-.5)*.026*(1-t)
        return [[.18-.16*t,y,s*.054],edge,undefined,5,t,[-.18*t,-.046*t*sin(t*PI),0]]
      })
    }
  }
  const g=new BufferGeometry()
  for(const [attr,list,n] of [['position',xyz,3],['chart',chart,2],['paint',inks,3],['uv',uvs,2],['joint',flags,2],['growth',grow,3]])
    g.setAttribute(attr,new Float32BufferAttribute(list,n))
  g.setIndex(index);g.computeVertexNormals()
  return g
}

const vertexShader=`
attribute vec3 paint,growth;
attribute vec2 chart;
varying vec2 tex;
attribute vec2 joint;
uniform float phase,age,busy,kind;
varying vec3 N,C,local,world;
varying vec2 st;
varying float part;
void main(){
  vec3 p=position+growth*age;
  float t=joint.x;
  float w=joint.y;
  if(kind<.5){
    if(t==3.||t==4.){
      float cycle=phase-(t==3.?0.:1.6)-w*.68;
      float s=sign(p.z);
      float reach=abs(p.z)-(t==3.?.127:.114);
      float a=sin(cycle)*(.68+.29*busy)-.24;
      p.y+=sin(a)*reach;
      p.z-=s*reach*(1.-cos(a));
      p.x+=cos(cycle+.48)*w*(t==3.?.122:.04);
    }
  }else{
    float f=clamp((.22-p.x)*1.18,0.,1.);
    float bend=sin(phase-4.9*f)*f*f*(.175+busy*.106);
    p.z+=bend;
    p.x+=abs(bend)*.34;
    if(t==8.){p.z+=sign(p.z)*w*(.036+.049*sin(phase*1.3));p.y+=w*.034*cos(phase*1.3);}
    if(t==5.)p.y+=w*.016*sin(phase*.62+3.*p.x);
  }
  part=t; tex=chart; N=normalMatrix*normal; st=uv; C=paint;local=position;
  vec4 pos=modelMatrix*vec4(p,1.);world=pos.xyz;
  gl_Position=projectionMatrix*viewMatrix*pos;
}`
const fragmentShader=`
uniform sampler2D motif;
uniform vec3 hue,hueB;
uniform float seconds,age,busy,lit,kind,rest;
varying vec3 N,C,local,world;
varying vec2 st,tex;
varying float part;
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float wire(float x,float w){
  float r=abs(fract(x+.5)-.5);
  return 1.-smoothstep(w,w+min(.24,.91*fwidth(x)),r);
}
float flecks(vec2 p){
  vec2 uv=p*vec2(71.,37.);
  vec2 id=floor(uv);
  vec2 pt=fract(uv)-vec2(.22+.56*hash(id),.22+.56*hash(id+33.));
  float z=hash(id+100.);
  return (1.-smoothstep(.025,.15+fwidth(uv.x)*.14,length(pt)))*step(.68,z)*(.38+.95*z);
}
void main(){
  vec3 n=normalize(N+vec3(.0001)); if(n.z<0.)n=-n;
  float rim=pow(1.-clamp(n.z,0.,1.),1.92);
  float line=0.,body=0.,dots=0.,u=tex.x,v=tex.y;
  float ray=sin(6.*local.x+4.*local.y-.43*seconds);
  float sw=sin(11.*u+sin(local.x*22.)+seconds*.41);
  float ir=clamp(.26+.39*ray+.45*rim+.26*n.y,0.,1.);
  vec3 tint=mix(hue,hueB,ir);
  if(part>.5 && part<1.5){
    // 가는 광섬유 같은 근절과 비늘의 빛
    float l=st.x,y=st.y-.5;
    float h=abs(y);
    float bend=.02*sin(23.*l+seconds*.86)+.06*sin(6.*l);
    float spine=abs(y+bend);
    float ribs=wire(l*(14.+9.*age)-2.5*spine+.21*sin(13.*l+6.*y),.02);
    float scale=wire((l*34.+h*7.+.25*sin(65.*h)),.019);
    float stream=wire(st.y*13.+sin(12.*l+6.*y)*.49+sw*.26,.034);
    body=.145+.18*exp(-5.*spine)+.22*abs(y)+.07*ray;
    body+=.14*texture2D(motif,st).b;
    line+=.38*exp(-95.*spine)+.085*stream+.155*ribs*(1.-smoothstep(.64,.89,l));
    line+=scale*.12*(.3+age);
    line+=.57*exp(-152.*abs(h-.461))+.39*exp(-96.*abs(h-.433-.034*sw));
    line+=.48*exp(-128.*abs(l-.785+.09*(.93-4.*y*y)))*(1.-smoothstep(.27,.47,h));
    dots=flecks(st)*(.48+.95*age);
    if(kind>1.5&&kind<2.5)line+=.45*wire(l*4.6+.21*sin(st.y*3.4),.024);
    if(kind>.5&&kind<1.5)line+=.44*wire(l*2.86+.09*sin(st.y*5.1),.033);
  }else if(part>1.5&&part<2.5){
    vec2 uv=st*vec2(5.6,3.85);
    vec2 cell=vec2(1.,1.73205);
    vec2 a=mod(uv,cell)-.5*cell,b=mod(uv-.5*cell,cell)-.5*cell;
    vec2 c=abs(dot(a,a)<dot(b,b)?a:b);
    float hex=max(c.x,dot(c,vec2(.5,.866)));
    float r=length(st-.5);
    line=.67*smoothstep(.432,.5,hex)+.22*wire(hex*8.+.11*sw,.043)+.57*smoothstep(.46,.496,r);
    body=.24+.13*sin(hex*6.+seconds*.33)+.12*ray;
    dots=flecks(st)*.98;
  }else if(part>2.5&&part<4.5){
    body=.21+.05*sw;
    line=.65*wire(7.*cos(v*6.283)+.6*u+.35*sw,.045)*u+.22*wire(u*8.+.18*sw,.034);
    dots=flecks(tex)*1.25;
  }else if(part>4.5&&part<5.5||part>7.5){
    bool tail=local.x<-.27;
    float radius=tail?u:v;
    float s=tail?v:u;
    if(part>7.5){s=v;radius=u;}
    float wave=sin(s*11.+seconds*.75+radius*2.)*.27;
    float comb=wire(s*(14.+8.*age)+wave*radius,.021);
    float fil=wire(s*6.+.28*sw*radius,.029);
    body=.1+.21*radius+.04*sw;
    line=.53*comb+.19*fil+.64*smoothstep(.906,.995,radius)+.55*smoothstep(.455,.5,abs(s-.5));
    dots=flecks(tex)*.62;
    rim*=.4;
    tint=mix(tint,hueB,.53);
  }else{
    body=.255+.12*sw;line=.27*wire(u*12.+.16*sin(18.*v),.035);dots=flecks(tex)*.86;
  }
  float spec=pow(max(0.,dot(n,normalize(vec3(-.29,.52,1.)))),22.);
  float caustics=sin(world.x*.145+world.y*.037+sin(world.y*.127+seconds)+seconds*.8)
                +cos(world.y*.137+sin(world.x*.135+seconds*.42));
  float key=.71+.22*n.y+.16*sin(seconds*.71+world.x*.059);
  float bright=(.68+age*.15+.2*busy+.24*lit);
  float ink=(body*key+line*.72+rim*1.25+spec*.40+dots*.94+.52*smoothstep(1.73,2.,caustics))*bright;
  if(part<.5)ink*=.76;
  vec3 col=vec3(.006,.026,.074)+tint*ink+.44*tint*(body+rim)+mix(tint,vec3(.94,1.,1.),.8)*pow(max(0.,ink-.39),1.5);
  if(part>5.9&&part<7.1)col=part>6.5?vec3(.95,1.,1.):vec3(.016,.046,.112)+tint*rim;
  col=mix(col,vec3(.02,.116,.22),rest*.61);
  gl_FragColor=vec4(col,clamp(.67+ink*.51,.66,1.));
}`
export function makeFish(id){
  const texture=new CanvasTexture(print(id))
  texture.flipY=false
  const uniforms={}
  for(const k of ['motif','hue','hueB','phase','age','busy','kind','seconds','lit','rest'])uniforms[k]={value:0}
  uniforms.motif.value=texture;uniforms.hue.value=rgb(species[id].base);uniforms.hueB.value=rgb(species[id].edge)
  uniforms.kind.value=id
  const object=new Mesh(anatomy(id),new ShaderMaterial({vertexShader,fragmentShader,uniforms,side:DoubleSide,transparent:true,forceSinglePass:true}))
  object.frustumCulled=false
  return {
    object,
    update(f,t){
      uniforms.phase.value=f.beat;uniforms.age.value=f.age;uniforms.busy.value=f.heat
      uniforms.lit.value=+f.hot;uniforms.seconds.value=t;uniforms.rest.value=f.rest
    },
    dispose(){texture.dispose();object.geometry.dispose();object.material.dispose()}
  }
}

export function shoal(canvas){
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if(!context)return null
  const render=new WebGLRenderer({canvas,context,antialias:true,alpha:true})
  const camera=new OrthographicCamera(0,480,420,0,.1,1100),scene=new Scene(),bodies=new Map()
  camera.position.z=600
  return {
    resize(w,h,dpr){
      camera.right=w;camera.top=h;camera.updateProjectionMatrix()
      render.setSize(Math.round(w*dpr),Math.round(h*dpr),false)
    },
    draw(fish,t){
      for(const [key,body] of bodies)if(!fish.some(f=>f.key===key)){
        scene.remove(body.object);body.dispose();bodies.delete(key)
      }
      for(const f of fish){
        if(!bodies.has(f.key)){
          const fishMesh=makeFish(f.kind)
          bodies.set(f.key,fishMesh);scene.add(fishMesh.object)
        }
        const body=bodies.get(f.key),b=body.object
        body.update(f,t)
        b.scale.setScalar(f.size)
        b.position.set(f.x,camera.top-f.y,f.z)
        b.rotation.set(f.roll,f.yaw,f.pitch,'ZYX')
      }
      render.render(scene,camera)
    },
    free(){
      bodies.forEach(b=>b.dispose());bodies.clear();render.dispose()
    }
  }
}
