import {branchGrowth} from './growth.js'
import {atlasFrame,fromAtlas} from './atlas.ts'
// A two-plate botanical illustration. Ink and metallic leaf are cached separately
// from moving sap, hover light and wind-blown seeds.
const {PI, sin, cos, atan2, hypot, min, max, sqrt, floor, log2}=Math
const tau=2*PI
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i/(n-1),i))
const mix=(a,b,t)=>a+(b-a)*t
function source(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
function line(c,points,color,width=1,fill){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  if(fill){c.fillStyle=fill;c.fill()}
  if(color){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
}
function disc(c,x,y,r,fill,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,tau)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function foil(c,x,y,r){
  c.fillStyle='#b17728';c.beginPath()
  for(let i=0;i<8;i++){
    const a=i*PI/4,k=(i%2===0?1:.21)*r
    c.lineTo(x+cos(a)*k,y+sin(a)*k*1.4)
  }
  c.fill()
}
function haze(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color+'c9');g.addColorStop(.36,color+'63');g.addColorStop(1,color+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
function cubic(a,b,d,e){
  return seq(77,t=>{
    const r=1-t
    return [0,1].map(k=>a[k]*r**3+3*b[k]*r*r*t+3*d[k]*r*t*t+e[k]*t**3)
  })
}

// Etched, tapered branches follow the normal of the whole curve.
function wood(c,steps,root,tip,turn,shade=false){
  const segment=steps.map(([x,y],i)=>{
    const p=steps[max(i-1,0)],q=steps[min(i+1,steps.length-1)]
    const a=atan2(q[1]-p[1],q[0]-p[0])+PI*.5,t=i/(steps.length-1)
    const thick=(tip+(root-tip)*(1-t)**1.55)*(1+.058*sin(19*t+turn))
    return [x,y,cos(a)*thick,sin(a)*thick,t]
  })
  const band=f=>segment.map(([x,y,u,v,t])=>{
    const k=f+.088*sin(10*t+turn+f)*sin(t*PI)
    return [x+u*k,y+v*k]
  })
  line(c,[...band(-1),...band(1).reverse()],'#173d34',.68,shade?'#0e443c':'#235448')
  const N=max(3,floor(root*1.1))
  for(let i=0;i<N;i++){
    const f=i*2/N-1
    line(c,band(f),i===0?'#c39045':i%5===2?'#e2be72':i%2?'#8cada0':'#152f2c',i%4?.45:.78)
  }
}
function leaf(c,x,y,theta,r,color){
  const u=cos(theta)*r,v=sin(theta)*r
  c.beginPath();c.moveTo(x,y)
  c.quadraticCurveTo(x+u*.35-v*.37,y+v*.35+u*.37,x+u,y+v)
  c.quadraticCurveTo(x+u*.5+v*.23,y+v*.5-u*.23,x,y)
  c.fillStyle=color;c.fill()
}
const green=['#154d40','#1d5c4c','#327861','#648b62','#3f805f','#2f7465','#b1a051','#d9b767']
const blue=['#133f3d','#184e49','#2b6a62','#498374','#779975','#457963','#749476','#ad994f']
const honey=['#854128','#a65422','#bc651b','#c07b25','#d28d24','#e2ac43','#dfb553','#eacf74']
function spray(c,rng,x,y,a,length,depth,palette,intensity){
  const angle=a+(rng()-.5)*.5
  const u=x+length*cos(angle),v=y+length*sin(angle)
  const k=(rng()-.5)*length*.34
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+u)*.5-k*sin(angle),(y+v)*.5+k*cos(angle),u,v)
  c.strokeStyle=depth===0?'#416f5388':palette[1]
  c.lineWidth=.25+.16*depth;c.stroke()
  if(depth){
    spray(c,rng,u,v,angle-.29-rng()*.61,length*(.59+.26*rng()),depth-1,palette,intensity)
    spray(c,rng,u,v,angle+.24+rng()*.63,length*(.51+.37*rng()),depth-1,palette,intensity)
    if(depth>2&&rng()>.35)spray(c,rng,u,v,angle+(rng()-.5)*.57,length*.75,depth-1,palette,intensity)
  }
  if(depth<2){
    for(let j=0;j<4+intensity;j++){
      const f=rng(),s=angle+(rng()-.5)*2.95
      const xx=mix(x,u,f)+(rng()-.5)*5,yy=mix(y,v,f)+(rng()-.5)*5
      leaf(c,xx,yy,s,1.8+rng()*6.9,palette[floor(rng()**1.45*8)])
    }
    if(rng()>.55)disc(c,u,v,rng()*1.1+.28,'#b98930')
  }
}

const sites=[
  [-63,96],[70,96],[-168,139],[162,137],[-251,199],[236,204],[-135,229],[125,234],[-211,304],[209,301],
  [-128,76],[131,80],[-59,181],[65,174],[-195,224],[187,217],[-276,274],[264,277],[-102,306],[94,302],
]
function branch(i){
  const [x,y]=sites[i],s=Math.sign(x),lane=i>>1
  const base=[[-8,272],[16,291],[-4,324],[-11,315],[6,365]][lane%5]
  return cubic(base,[s*(lane===0?-28:22),y+95],[x*.85-s*10,y+86],[x,y])
}
function firmament(c,rng,edge){
  const center=242
  for(const r of [196,212,220,222,237])disc(c,0,center,r,null,'#ad803d83',r===220?1:.52)
  for(let i=0;i<180;i++){
    const a=tau*i/180
    const make=r=>[r*cos(a),center+r*sin(a)]
    line(c,[make(222),make(i%15?i%5?225:230:237)],'#ab7835a6',.66)
    if(i%15===0)foil(c,...make(237),3.8)
  }
  for(let j=0;j<160;j++){
    const a=rng()*tau,r=209+rng()*130,x=r*cos(a),y=center+r*sin(a)*.96
    if(y<10||y>436)continue
    if(rng()<.16)foil(c,x,y,1+rng()*2.4)
    else disc(c,x,y,rng()*.92+.35,'#9b77468e')
  }
  // Horizon, distant mountains and the fine waterline under the roots.
  for(let k=0;k<3;k++){
    const pts=[[ -edge,435]]
    for(let x=-edge;x<=edge;x+=2){
      const y=377+17*k+9*sin(x*.062+k)+15*sin(x*.019+k*1.7)+rng()*5+5*cos(x*.28)
      pts.push([x,y])
    }
    line(c,[...pts,[edge,435]],'#4466523f',.48,['#c1ceba3d','#a0b7a040','#729c8f2d'][k])
  }
  for(let i=0;i<140;i++){
    const x=(rng()-.5)*edge*2,y=431+rng()**2*73
    line(c,[[x,y],[x+rng()*45,y]],'#6a846750',.3+rng()*.68)
  }
  for(const s of [-1,1]){
    for(let j=0;j<11;j++){
      const x=(260+rng()*106)*s,y=314+rng()*52,r=2+rng()*6
      line(c,[[x-r,y-r*.5],[x-r*.44,y-r*.52],[x,y],[x+r*.34,y-r*.55],[x+r,y-r*.86]],'#31544498',.7)
    }
  }
}
function roots(c,rng){
  for(const side of [-1,1])for(let i=0;i<23;i++){
    const s=side, reach=52+243*(i/22),fall=112*(1-reach/341)
    const x=s*(reach+14*rng()),y=429+fall*rng()
    const track=cubic([(rng()-.5)*50,379+rng()*35],[s*40,465],[x*.67,402+fall*rng()*1.75],[x,y])
    for(let j=20;j<74;j+=7){
      const [u,v]=track[j],ang=rng()*2.3+.42
      spray(c,rng,u,v,ang,6+rng()*8,2,blue,-3)
    }
    wood(c,track,3+rng()*5,.22,i,true)
  }
  for(let i=-3;i<=3;i++){
    const x=i*49,y=553-abs(i)*23
    wood(c,cubic([i*5,392],[i*15+28,460],[x*.54-30,475],[x,y]),8,.48,i)
  }
}
const abs=Math.abs
// Keep twigs and individual leaves in local coordinates. The trunk stays in
// the ink plate and a branch unfurls along its own Bézier curve.
function foliage(i,running,detail){
  const rng=source(7531+i*461)
  const image=document.createElement('canvas')
  image.width=image.height=436
  const c=image.getContext('2d')
  c.translate(218,218);c.scale(1.96,1.96)
  const [x,y]=sites[i]
  const dir=atan2(y-317,x*.84)
  const ink=running?honey:i%3===0?blue:green
  for(let j=0;j<16;j++){
    const a=dir+((j/15)-.5)*3.69
    const len=(16+rng()*13)*(i<2?.83:1)
    spray(c,rng,cos(a)*4,sin(a)*4,a,len,4,ink,detail*.4)
  }
  return image
}
function unfurl(c,node){
  const {i,track,open}=node
  const k=max(1,Math.round(76*open))
  const tip=track[k]
  node.x=tip[0];node.y=tip[1]
  wood(c,track.slice(0,k+1),(.28+.72*open)*(12-.48*(i%5)),1.2,i,true)
  const [x,y]=sites[i]
  const dir=atan2(y-317,x*.84),rng=source(1231+i)
  for(let j=23;j<k;j+=7){
    const [a,b]=track[j], turn=(j%2?1:-1)*(.64+rng()*.53)
    spray(c,rng,a,b,dir+turn,(12+rng()*15)*min(1,(k-j)/13),3,i%3===0?green:blue,0)
  }
  const extent=112*open*open
  c.drawImage(node.leaves,node.x-extent,node.y-extent,2*extent,2*extent)
}

function print(c,w,h,sx,sy){
  c.clearRect(0,0,w,h)
  const rng=source(293)
  c.save();c.translate(w*.5,0);c.scale(sx,sy)
  const edge=(w*.5)/sx
  firmament(c,rng,edge)
  roots(c,rng)
  // Shaded sprays behind the illuminated branches.
  for(let j=0;j<41;j++){
    const a=tau*j/41,x=237*cos(a),y=223+113*sin(a)
    spray(c,rng,x*.63,260+(y-260)*.57,atan2(y-229,x),23+rng()*19,4,blue,0)
  }
  wood(c,cubic([-15,437],[59,351],[-62,322],[12,182]),37,8,.32)
  wood(c,cubic([33,434],[-71,368],[66,329],[-9,246]),25,6,1.13,true)
  c.restore()
}
function heartwood(c){
  const rng=source(729)
  // A braided trunk with narrow highlights and a hollow between the two stems.
  for(let k=0;k<4;k++){
    const s=k%2===0?1:-1
    const pts=cubic([s*(87-k*14),436],[s*(34+k*18),420],[-s*(85-k*4),369],[s*(k*16+7),281-k*13])
    wood(c,pts,10-k*.79,1.2,k*2)
    line(c,pts,'#ca9842',1.07)
  }
  for(let j=0;j<1120;j++){
    const a=rng()*tau,r=sqrt(rng())
    const x=312*cos(a)*r,y=202+161*sin(a)*r
    if(abs(x)<50&&y>298)continue
    if(rng()<.18)disc(c,x,y,1.36*rng(),rng()>.4?'#f8edb9':'#deaa49')
    else leaf(c,x,y,a+(rng()-.5)*2.6,1+rng()*4.6,rng()>.66?'#f5e39c95':'#19372290')
  }
  haze(c,0,386,64,'#f7be4c')
  for(const r of [9,15,22])disc(c,0,386,r,r===9?'#f5cb73':null,'#f1c063',r===15?1.3:.7)
  disc(c,0,386,5,'#fff8be')
  for(let i=0;i<12;i++){
    const a=tau*i/12
    line(c,[[cos(a)*13,386+sin(a)*13],[cos(a)*26,386+sin(a)*26]],'#fff0a5',.48)
  }
}

export function mountTree(host,base,overlay){
  const ink=base.getContext('2d'),fx=overlay.getContext('2d')
  let width=0,height=0,sx=1,sy=1,margin=0,compact=false,stamp='',items=[],nodes=[],hover=-1,selected=-1,page=0
  let request=0,last=0,time=0,reduced=false,visible=true
  let frame={x:0,y:0,zoom:1}
  function render(delta=0){
    let dirty=false
    for(const n of nodes){
      const prev=n.open
      if(reduced||abs(n.open-n.target)<.001)n.open=n.target
      else n.open=mix(n.open,n.target,1-Math.exp(-5.3*delta))
      dirty||=prev!==n.open
    }
    if(dirty)compose()

    const tip=nodes[selected]
    const target=tip?.open>=.07?{x:tip.x*sx,y:tip.y*sy-height/2}:undefined
    const next=atlasFrame(frame,target,width,height,delta,reduced)
    if(frame.x!==next.x||frame.y!==next.y||frame.zoom!==next.zoom){
      frame=next
      base.style.transform=overlay.style.transform=`translate(${frame.x}px,${frame.y}px) scale(${frame.zoom})`
    }
    fx.clearRect(0,0,width,height)
    fx.save();fx.translate(width/2,0);fx.scale(sx,sy)
    for(const n of nodes){
      if(n.open<.07)continue
      const {x,y,r,track,i,running,labelY,labelX}=n
      const bright=running||i===hover||i===selected, glow=1+.17*sin(time*2+i)
      fx.globalAlpha=items[i].background&&!bright?.72:1
      const tint=running?'#bc5a16':'#266c5d'
      if(!compact){
        const end=fromAtlas(frame,labelX*sx,labelY*sy-height/2)
        const endX=end.x/sx-Math.sign(labelX)*8,endY=(end.y+height/2)/sy
        fx.beginPath();fx.moveTo(x,y);fx.bezierCurveTo((x+endX)/2,y,endX*.87,endY,endX,endY)
        fx.strokeStyle=bright?'#b16e28':'#61867b99';fx.lineWidth=bright?1.54:.69;fx.stroke()
        disc(fx,endX,endY,2.1,tint)
      }
      if(bright){
        fx.globalCompositeOperation='screen'
        const length=max(1,Math.round(76*n.open))
        const grown=track.slice(0,length+1)
        line(fx,grown,'#f1a52ca8',3.8)
        line(fx,grown,'#fff7be',1.18)
        for(let j=0;j<4;j++){
          const at=((time*(running?.46:.24)+j/4)%1)*length
          const [u,v]=track[Math.floor(at)]
          haze(fx,u,v,11,'#ffaf23')
          disc(fx,u,v,1.8,'#fff7bd')
        }
        fx.globalCompositeOperation='source-over'
        haze(fx,x,y,r*3.05*glow,'#f6c04e')
        disc(fx,x,y,r*1.48*glow,null,'#f8c159',1)
      } else haze(fx,x,y,r*2.33,'#ffedaa')
      const radius=r*(i===hover||i===selected?1.2:1)
      disc(fx,x,y,radius+2.5,'#fdf4d0','#a07b33',1.1)
      disc(fx,x,y,radius,tint,'#f3d788',1.4)
      fx.fillStyle='#fffbe3';fx.font='bold '+max(11,12/sx)+'px Georgia';fx.textAlign='center';fx.textBaseline='middle'
      fx.fillText(String(i+page+1),x,y+.58)
    }
    for(let i=0;i<53;i++){
      const u=(time*(.035+.009*(i%4))+i*.268)%1
      const x=sin(i*14.35)*276+sin(i+u*12)*17,y=113+u*321
      fx.globalAlpha=.1+.8*sin(PI*u)
      if(i%4===0)foil(fx,x,y,2.1+.66*cos(time*.93+i))
      else leaf(fx,x,y,i+cos(u*18),3+i%5,i%2?'#c39446':'#c5822e')
    }
    fx.globalAlpha=1;fx.restore()
  }
  const baseInk=document.createElement('canvas')
  function compose(){
    ink.save()
    ink.setTransform(1,0,0,1,0,0)
    ink.clearRect(0,0,base.width,base.height)
    ink.drawImage(baseInk,0,0)
    ink.restore()
    ink.save();ink.translate(width/2,0);ink.scale(sx,sy)
    for(const n of nodes)if(n.open>.001)unfurl(ink,n)
    heartwood(ink)
    ink.restore()
  }
  function rebuild(){
    if(!width||!height)return
    const lastByKey=new Map(nodes.map(n=>[n.key,n]))
    nodes=items.map(({a,branch:h},i)=>{
      const [x,y]=sites[i],running=a.run>0,rows=Math.ceil((items.length-i%2)/2)
      const started=a.run+a.done
      const prev=lastByKey.get(h.key),target=sqrt(branchGrowth(started))
      const detail=min(5,floor(log2(started+1)))
      const leaves=prev?.running===running&&prev.i===i&&prev.detail===detail?prev.leaves:foliage(i,running,detail)
      return {x,y,i,running,key:h.key,target,open:reduced?target:prev?.open??0,detail,leaves,r:max(10,9/sx)+min(6,log2(started+1)),track:branch(i),
        labelX:Math.sign(x)*(width*.5-margin)/sx,labelY:(floor(i*.5)+.5)/rows*height/sy}
    })
    compose()
    render()
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||w===width&&h===height)return
    width=w;height=h;compact=host.parentElement.clientWidth<=615
    margin=compact?0:16+min(180,max(116,width*.196))
    sx=min((width*.5-margin)/343,height/550*1.18)
    sy=min(height/564,sx*1.31)
    const pixel=min(2.25,max(1.5,devicePixelRatio))
    const backdrop=baseInk.getContext('2d')
    for(const c of [ink,fx,backdrop]){
      c.canvas.width=Math.round(w*pixel);c.canvas.height=Math.round(h*pixel)
      c.setTransform(pixel,0,0,pixel,0,0)
    }
    print(backdrop,width,height,sx,sy)
    rebuild()
  }
  function tick(ms){
    request=0
    if(ms-last>39){const dt=last?min(80,ms-last)*.001:0;time+=dt;last=ms;render(dt)}
    sync()
  }
  function sync(){
    if(!visible||reduced||document.hidden){
      cancelAnimationFrame(request);request=0;last=0
    }else if(!request)request=requestAnimationFrame(tick)
  }
  const box=new ResizeObserver(resize),visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()})
  box.observe(host);visibility.observe(host)
  document.addEventListener('visibilitychange',sync)
  return {
    update(next,index,stop,start,pinned=-1){
      const signature=start+'|'+next.map(e=>[e.branch.key,e.a.n,e.a.done+e.a.run,Number(e.a.run>0),e.background].join(':')).join(',')
      const refresh=hover!==index||stop!==reduced||selected!==pinned
      hover=index;selected=pinned;reduced=stop;items=next;page=start
      const ready=!!width
      resize()
      if(!ready)stamp=signature
      else if(signature!==stamp){stamp=signature;rebuild()}else if(refresh)render()
      sync()
    },
    pick(px,py){
      const local=fromAtlas(frame,px-width/2,py-height/2)
      const x=local.x/sx,y=(local.y+height/2)/sy
      let best=-1,distance=Infinity
      for(const n of nodes) {
        if(n.open<.07)continue
        const d=hypot((x-n.x)*sx,(y-n.y)*sy)
        if(d<max(20,(n.r+8)*sx)&&d<distance){best=n.i;distance=d}
      }
      if(best>=0)return best
      for(const n of nodes)for(let i=30;i<=Math.round(76*n.open);i++){
        const [a,b]=n.track[i],d=hypot((x-a)*sx,(y-b)*sy)
        if(d<10&&d<distance){best=n.i;distance=d}
      }
      return best
    },
    destroy(){
      box.disconnect();visibility.disconnect();document.removeEventListener('visibilitychange',sync)
      cancelAnimationFrame(request);baseInk.width=base.width=overlay.width=0;nodes=[]
    },
  }
}
