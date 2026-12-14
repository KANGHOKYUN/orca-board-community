import {rng,mark,palette,species} from './patterns'
const {sin,cos,PI,abs}=Math
const tau=PI*2
function ray(g,x,y,length,spread,angle,strength){
  g.save();g.translate(x,y);g.rotate(angle)
  g.globalAlpha=strength;g.fillStyle=palette(g,0,0,0,length,'#adfff0','#5adfff5c','#28aaff00')
  g.beginPath();g.moveTo(-spread*.36,0);g.lineTo(spread*.36,0);g.lineTo(spread,length);g.lineTo(-spread,length);g.fill()
  g.restore()
}
function halo(g,x,y,r,c,alpha,aspect=1){
  g.save();g.translate(x,y);g.scale(1,aspect)
  g.globalAlpha=alpha;const grad=g.createRadialGradient(0,0,0,0,0,r)
  grad.addColorStop(0,c);grad.addColorStop(.48,c+'66');grad.addColorStop(1,c+'00')
  g.fillStyle=grad;g.fillRect(-r,-r,r*2,r*2);g.restore()
}
function backplate(){
  const c=document.createElement('canvas')
  c.width=960;c.height=840
  const g=c.getContext('2d');g.scale(2,2)
  const rnd=rng(2391)
  g.fillStyle=palette(g,0,0,98,400,'#08314d','#041b32','#020c1d','#030919','#030815')
  g.fillRect(0,0,480,420)
  g.globalCompositeOperation='screen'
  halo(g,134,0,249,'#0a7699',.47,.64)
  halo(g,382,267,182,'#272d80',.25,.85)
  for(let i=0;i<480;i++){
    const x=rnd()*390-26,y=rnd()**3*28,ln=rnd()*24+.5
    g.globalAlpha=(.02+rnd()*.13)*(1-y/28)*Math.max(0,1-Math.abs(x-136)/190)
    mark(g,x,y+1.6*sin(x*.075),ln,.18+rnd()*.48,'#70cdf3',.034*sin(x*.024+y*.5))
  }
  g.globalAlpha=1
  for(let i=0;i<112;i++)ray(g,45+rnd()*224,-8,72+rnd()*240,1+rnd()**4*43,.05+rnd()*.49,.007+rnd()*.024)
  for(let i=0;i<28;i++)ray(g,82+rnd()*124,-4,77+rnd()*288,.26+rnd()*2.7,.24+rnd()*.12,.011+rnd()*.036)
  for(let i=0;i<1270;i++){
    const x=rnd()*480,y=rnd()*400,r=.16+rnd()**7*.92
    g.globalAlpha=rnd()*.37
    mark(g,x,y,r,r,'#96d9ff')
    if(r>.79)halo(g,x,y,r*6,'#418af9',rnd()*.15)
  }
  return c
}
function filaments(g,f,t){
  const hue=species[f.kind].base
  const sign=cos(f.yaw)
  const size=f.size
  const x=f.x-sign*size*(f.kind?.37:.38)
  const y=f.y+size*.34*sin(f.pitch)
  const len=size*(.42+f.age*.28+f.heat*.38)
  const fade=g.createLinearGradient(x,y,x-sign*len+.01,y+len*.53)
  fade.addColorStop(0,hue);fade.addColorStop(.49,hue+'78');fade.addColorStop(1,hue+'00')
  g.save()
  g.globalCompositeOperation='lighter'
  g.strokeStyle=fade
  for(let j=-6;j<=6;j++){
    g.beginPath()
    g.globalAlpha=.15+.12*sin(j*2+t*.7)+f.heat*.18
    g.lineWidth=j%3?.4:.75
    for(let i=0;i<=32;i++){
      const u=i/32, z=(.085+u*.096)*size
      const tx=x-sign*len*u*(.92+sin(j*2.59)*.25)+z*sin(u*7.3-1.8*t+f.phase+.09*j)*.28
      const ty=y+z*(j*.154+sin(7*u-2.3*t+j*.35+f.phase)*u*.48)+u*u*len*.36+u*size*.15*sin(t*.63+f.phase)
      if(i)g.lineTo(tx,ty);else g.moveTo(tx,ty)
    }
    g.stroke()
  }
  g.restore()
}
function shoal(g,x,y,dir,k){
  g.save();g.translate(x,y);g.scale(dir*k,k)
  g.fillStyle='#2964953c';g.beginPath()
  g.moveTo(8,0);g.quadraticCurveTo(4,-5,-5,-.76);g.lineTo(-9,-3);g.lineTo(-8,0);g.lineTo(-9,3);g.lineTo(-5,.63);g.quadraticCurveTo(3,4,8,0);g.fill()
  g.restore()
}
function drift(g,x,y,t){
  g.save();g.translate(x,y)
  const scale=.87+.10*sin(2.3*t)
  g.scale(scale,1.8-scale)
  halo(g,0,0,34,'#9bafff',.25)
  g.lineWidth=.6
  for(let i=-4;i<=4;i++){
    g.strokeStyle=i%2?'#8bbffba1':'#a19df88c'
    g.beginPath();g.moveTo(i*2.4,0)
    for(let j=0;j<40-abs(i)*4;j++)g.lineTo(i*2.35+sin(i*.2+j*.22-t*2.6)*2+j*.19,j)
    g.stroke()
  }
  g.fillStyle=palette(g,0,-12,0,0,'#dbceff','#8274f688','#c8b9ffd9')
  g.strokeStyle='#cbdfff';g.beginPath();g.ellipse(0,0,14,12,0,PI,tau)
  for(let h=14;h>-15;h--)g.lineTo(h,1.1*cos(h*1.24))
  g.fill();g.stroke()
  for(let j=-2;j<=2;j++){g.beginPath();g.moveTo(0,-12);g.quadraticCurveTo(j*5,-8,j*5,0);g.stroke()}
  g.restore()
}
export function seabed(canvas){
  const g=canvas.getContext('2d'),image=backplate(),rnd=rng(33)
  const dust=Array.from({length:141},()=>[rnd()*480,rnd()*404,.35+rnd()**3*1.4,rnd()*1.4+1])
  const school=Array.from({length:22},()=>[rnd()*103,rnd()*37,.24+rnd()*.48])
  return (animals,t,w,h)=>{
    g.setTransform(canvas.width/480,0,0,canvas.height/420,0,0)
    g.drawImage(image,0,0,480,420)
    for(let i=0;i<10;i++)ray(g,94+22*i+sin(.63*t+i)*16,0,300+sin(t+i)*106,9+12*sin(i)**2,.3+sin(i*.7+t*.4)*.097,.018+.012*sin(t+i))
    halo(g,152+39*sin(.64*t),1,144,'#6ecbff',.18,.16)
    for(let i=0;i<9;i++)mark(g,70+i*39+sin(t*.42+i)*16,2.9+2*sin(t*1.7+i),28+12*cos(t*.44+i),1+sin(t*2+i)*.64,'#99dcff20')
    for(let j=0;j<2;j++)school.forEach(([a,b,s],i)=>{
      const x=((j?596:165)+700+(j?-1:1)*(t*13)+a)%700-108
      shoal(g,x,(j?213:88)+b+sin(.87*t+a*.12)*4+cos(t*.36+b*.03)*11,j?-1:1,s)
    })
    drift(g,405+sin(t*.24)*44,138+17*cos(t*.36)+4*sin(2.3*t),t)
    for(const [x,y,r,s] of dust){
      const b=420-(y+t*(2+s*2))%420
      g.globalAlpha=.12+.13*(sin(x+t*s)+1)
      mark(g,(x+470+sin(y+t*.46)*13+t*1.35)%480,b,r*.8,r,'#b1f7ff')
    }
    g.globalAlpha=1
    g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    for(const f of animals){
      g.save();g.globalCompositeOperation='lighter'
      halo(g,f.x,f.y,f.size*.83,species[f.kind].base,.14+.09*f.heat,.69)
      g.restore()
      if(f.kind!==0&&f.age>.16)filaments(g,f,t)
      if(f.hot||f.heat>.1||f.flash>.04)halo(g,f.x,f.y,f.size*.84,'#58fff0',f.hot?.28:Math.min(.44,f.heat*.27+f.flash*.39),.76)
      for(const m of f.bubbles){
        g.globalAlpha=Math.min(.97,m.ttl*1.45)
        mark(g,m.x,m.y,m.r,m.r,'#88fdff33');g.strokeStyle='#b4fffbb0';g.lineWidth=.64;g.stroke()
        mark(g,m.x-m.r*.3,m.y-m.r*.4,m.r*.33,m.r*.32,'#edffff')
      }
      g.globalAlpha=1
    }
  }
}
// WebGL을 사용할 수 없을 때에도 같은 이동, 성장 단계와 선택 위치를 유지한다.
function lens(g,x,y,w,h,a,color,seed,carapace=false){
  const r=rng(seed)
  g.save()
  g.translate(x,y);g.rotate(a);g.scale(w,h)
  g.beginPath();g.arc(0,0,1,0,Math.PI*2);g.clip()
  const fill=g.createRadialGradient(-.17,.09,.11,0,0,1)
  fill.addColorStop(0,color+'22');fill.addColorStop(.72,color+'55');fill.addColorStop(.91,color+'6c');fill.addColorStop(1,'#e0fbff')
  g.fillStyle=fill;g.fillRect(-1,-1,2,2)
  g.strokeStyle=color;g.lineWidth=.009
  if(carapace){
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      g.beginPath()
      for(let k=0;k<=6;k++){const a=Math.PI*k/3;g.lineTo(.33*i+.22*cos(a),.49*(j+i%2*.5)+.286*sin(a))}
      g.stroke()
    }
  }else for(let i=-9;i<10;i++){
    g.beginPath();g.moveTo(-1,i*.055);g.quadraticCurveTo(.13,i*.121,.98,i*.027);g.stroke()
  }
  for(let i=0;i<280;i++)mark(g,r()*2-1,r()*2-1,.005,.005*w/h,'#d0f9ffab')
  g.restore()
}
export function fallback(canvas){
  const g=canvas.getContext('2d')
  return {resize(w,h,r){canvas.width=w*r;canvas.height=h*r;g.setTransform(r,0,0,r,0,0)},
    draw(items){
      g.clearRect(0,0,canvas.width,canvas.height)
      for(const f of items){
        const k=f.kind,p=species[k],s=f.size
        g.save();g.translate(f.x,f.y);g.rotate(-f.pitch)
        g.scale(s*(cos(f.yaw)>.0?1:-1)*(.34+.66*abs(cos(f.yaw))),s)
        g.globalCompositeOperation='lighter';g.globalAlpha=(1-f.rest*.63)*(f.dim?.68:1)
        if(!k){
          for(const b of [-1,1]){
            lens(g,.108,b*.29,.25,.065,b*(1.21+.59*sin(f.beat)),p.edge,1123)
            lens(g,-.29,b*.16,.139,.043,b*(-.77),p.base,4453)
          }
          lens(g,.34,-.01,.143,.09,-.14,p.base,755)
          lens(g,-.05,0,.36,.22,0,p.base,839,true)
        }else{
          for(const b of [-1,1]){
            lens(g,-.35,b*(.066+.027*sin(f.beat)),.215,.054,-b*(.52+.07*cos(f.beat)),p.edge,346)
            lens(g,-.064,b*.137,.25,.056,-b*.38,p.edge,666)
          }
          lens(g,.078,0,.38,.129+f.age*.068,0,p.base,k+35)
        }
        g.restore()
      }
    },free(){}}
}
