import { transition } from '../organic'

// All coordinates on the plate are relative to the vertical axis, in 400 units of height.
const tau = Math.PI * 2
const {sin, cos, min, max, floor, sqrt, hypot, atan2} = Math
function random(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
}
const indigo = ['#092c40', '#225767', '#5f9d9e', '#cbf1df']
const lagoon = ['#0a393f', '#206564', '#60aa9b', '#dafada']
const copper = ['#732310', '#b94518', '#ef8637', '#fff298']
const brass = ['#713819','#ac6530','#da9946','#fff5bd']

function spot(c,x,y,r,color,alpha=1) {
  c.globalAlpha=alpha
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.fill()
}
function wash(c,x,y,r,color,a) {
  const grad=c.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,color)
  grad.addColorStop(1,color+'00')
  spot(c,x,y,r,grad,a)
}
function stroke(c,points,width,color,alpha=1) {
  c.globalAlpha=alpha
  c.strokeStyle=color
  c.lineWidth=width
  c.beginPath()
  c.moveTo(...points[0])
  for(let i=1;i<points.length;i++) c.lineTo(...points[i])
  c.stroke()
}
function ring(c,x,y,r,color,w,a=1,start=0,end=tau) {
  c.beginPath()
  c.arc(x,y,r,start,end)
  c.globalAlpha=a
  c.strokeStyle=color
  c.lineWidth=w
  c.stroke()
}

// Ink filaments. Each successive length of a stroke is finer and a little less regular.
function arbor(c,rnd,ink,x,y,angle,length,depth,w,opacity,paths,stem=[]) {
  const bend=(rnd()-.5)*1.1
  const pts=[[x,y]]
  for(let j=1;j<=5;j++){
    const a=angle+bend*(j/5-.35)+(rnd()-.5)*.49
    x+=cos(a)*length/5
    y+=sin(a)*length/5
    pts.push([x,y])
  }
  stroke(c,pts,w,ink[rnd()>.73 ? 1:0],opacity*(.68+rnd()*.32))
  const path=paths ? stem.concat(pts.slice(1)) : null
  if(rnd()<.26) spot(c,x,y,w*.6+rnd()*.6,ink[1],opacity)
  if(depth<=0 || y<10 || Math.abs(x)>215 || y>383) {
    if(paths && paths.length<400 && rnd()<.14) paths.push(path)
    return
  }
  const turn=angle+bend*.63
  const split=.43+rnd()*.77
  const balance=.16+rnd()*.68
  arbor(c,rnd,ink,x,y,turn+split*balance,length*(.6+rnd()*.29),depth-1,max(.29,w*.72),opacity*.94,paths,path)
  arbor(c,rnd,ink,x,y,turn-split*(1-balance),length*(.58+rnd()*.31),depth-1,max(.28,w*.76),opacity*.94,paths,path)
}

// A curved tract of interwoven fibrils from the basal cell to one workspace.
function tract(node,rnd) {
  const {x,y,s}=node
  const line=[]
  const phase=rnd()*tau
  const sweep=(rnd()-.5)*36
  for(let j=0;j<=100;j++){
    const t=j/100, u=1-t
    const drift=sin(t*Math.PI)
    const wave=drift*(7*sin(10*t+phase)+2.2*sin(t*29+phase)+.8*sin(t*50))
    line.push([
      3*u*u*t*s*6 + 3*t*t*u*(x*.75+sweep) + x*t*t*t + wave,
      321*u*u*u + 3*u*u*t*(236+y*.17) + 3*u*t*t*(y+24) + y*t*t*t + sin(8*t+phase)*drift*5
    ])
  }
  return line
}

function axon(c,node,rnd) {
  const {line,ink,size}=node
  for(let j=0;j<30;j++){
    const radius=(rnd()-.5)*(j<10?32:11)*size
    const phase=rnd()*tau
    const thread=line.map(([x,y],k)=>{
      const t=k/100
      const spread=sin(t*Math.PI)**.62
      const twist=radius*spread*(.65+.35*cos(phase+t*11))+(rnd()-.5)*.75
      return [x+twist,y+twist*(sin(phase+t*4)+.5)]
    })
    stroke(c,thread,j<10?.48:.66,ink[j%3],j<10?.42:.62)
    if(j%3===1) {
      const [x,y]=thread[10+floor(86*rnd())]
      spot(c,x,y,.45+rnd(),ink[0],.62)
    }
  }
  stroke(c,line,1.5*size,ink[0],.91)
  stroke(c,line,.57,ink[2],.86)
}

function gem(c,rnd,x,y,r,ink,root=false) {
  // Translucent membrane, stippled periphery, then a refracting nucleus.
  wash(c,x,y,r*2.25,ink[2],.52)
  for(let j=0;j<22;j++) {
    const f=(.79+rnd()*.36)*r
    const phase=rnd()*tau
    const pts=[]
    for(let k=0;k<=72;k++){
      const a=k*tau/72
      const d=f*(1+.042*sin(4*a+phase)+.043*cos(3*a)+.028*sin(7*a))
      pts.push([x+d*cos(a),y+d*sin(a)*(root?1.15:1)])
    }
    stroke(c,pts,.43,ink[j%3],.42)
  }
  const shell=c.createRadialGradient(x-r*.3,y-r*.41,0,x,y,r)
  shell.addColorStop(0,'#fffcdf')
  shell.addColorStop(.47,ink[3])
  shell.addColorStop(.78,ink[1])
  shell.addColorStop(1,ink[0])
  spot(c,x,y,r,shell,.9)
  for(let j=0;j<r*26;j++){
    const a=rnd()*tau,d=r*(.49+rnd()**1.5*.62)
    spot(c,x+d*cos(a),y+d*sin(a),.16+.51*rnd(),j%3===0?'#fffede':ink[0],rnd()*.77)
  }
  const core=root?brass:ink
  const marble=c.createRadialGradient(x-r*.13,y-r*.18,0,x,y,r*.56)
  marble.addColorStop(0,core[2])
  marble.addColorStop(.56,core[1])
  marble.addColorStop(.84,core[0])
  marble.addColorStop(1,core[2])
  spot(c,x,y,r*.55,marble)
  ring(c,x,y,r*.57,'#ffffce',.83)
  ring(c,x,y,r*.84,ink[3],.98,.84,3.57,4.94)
  spot(c,x-r*.19,y-r*.23,r*.124,'#ffffee')
  spot(c,x+r*.2,y+r*.23,r*.07,ink[3],.89)
}

function basal(c,rnd) {
  for(let j=0;j<77;j++) {
    const s=j%2?1:-1
    const spread=rnd()**1.6
    const extent=.69+.29*rnd()
    const pts=[]
    for(let k=0;k<=55;k++){
      const t=extent*k/55
      const d=3*sin(t*7)+2*cos(t*13)+sin(t*20)
      pts.push([d+s*(17*(1-t)**4 + spread*193*t**1.6),324+76*t-spread*39*t+sin(t*12+j)*t*3])
    }
    stroke(c,pts,.33+rnd()*.55,indigo[j%3],.3+rnd()*.39)
    if(j%3===0) arbor(c,rnd,indigo,...pts[40],s>0?.3:2.9,9,3,.56,.73)
    if(j%6===0) spot(c,...pts[55],1.05,brass[1],.64)
  }
  for(let j=0;j<70;j++) {
    const s=j%2?1:-1
    const dx=s*(12+rnd()*10)
    const top=210+rnd()*75
    const pts=[]
    for(let k=0;k<=50;k++){
      const t=k/50
      pts.push([dx*(1-t)**2+s*t*t*52*rnd()*.11+sin(t*9)*2,326+(top-326)*t])
    }
    stroke(c,pts,.55,indigo[j%3],.35)
  }
  gem(c,rnd,0,321,19,indigo,true)
  for(let j=0;j<98;j++) {
    const a=tau*j/98
    const r=25+rnd()*6
    stroke(c,[[cos(a)*23,321+sin(a)*26],[cos(a)*r,321+sin(a)*(r+3)]],.56,brass[1],.55)
  }
}

// Place secondary cells on an arc, paired to the two margins.
function layout(items) {
  const anchors=[[53,83],[119,115],[155,176],[149,245],[104,301]]
  return items.map(({a,background},i)=>{
    const rows=Math.ceil((items.length-i%2)/2)
    const row=floor(i/2)
    const s=i%2?1:-1
    const pos=rows===1 ? 1.23 : rows===2 ? .66+row*2.65 : row*4/(rows-1)
    const m=floor(pos), f=pos-m
    const [x,y]=anchors[m].map((v,j)=>v+(anchors[min(4,m+1)][j]-v)*f)
    const size=min(1.7,.81+.157*Math.log2(a.n+1))*(background?.72:1)
    const ink=a.run?copper:i%4===1 || i%4===2 ? lagoon : indigo
    const node={x:items.length===1 ? 0 : s*(x+s*3),y:items.length===1 ? 195:y+s*(row%2?6:-5),
      s,size,r:8.65*size,ink,i,ty:400*(row+.5)/rows,paths:[],zoom:0}
    node.line=tract(node,random(9345+i*421))
    return node
  })
}

function branches(c,node,sparse) {
  const {x,y,s,size,ink,paths,line,i}=node
  const rnd=random(745+i*872)
  const angle=atan2(y-299,x)
  wash(c,x,y,67*size,ink[2],.27)
  for(let j=0;j<16*size+sparse*10;j++) {
    const k=18+floor(rnd()*70)
    const [u,v]=line[k]
    const a=atan2(line[k+1][1]-v,line[k+1][0]-u)+(rnd()<.5?1:-1)*(.29+rnd()*1.2)
    arbor(c,rnd,ink,u,v,a,7+rnd()*11,3+floor(rnd()*2),.64+rnd()*.49,.38+rnd()*.46)
  }
  const n=floor(9+size*6+sparse*12)
  for(let j=0;j<n;j++){
    const a=angle+((j+rnd())/n-.5)*(2.91+sparse*1.65)
    const len=11+rnd()*11+sparse*(9+11*rnd())
    const depth=4+floor(rnd()*2+size*.5)
    arbor(c,rnd,ink,x,y,a,len,depth,.85+rnd()*.71,.48+rnd()*.47,paths,[[x,y]])
  }
  axon(c,node,rnd)
  // Translucent stain and minute synaptic beads nestled in the finer branches.
  for(let j=0;j<paths.length;j+=7) {
    const path=paths[j]
    const [u,v]=path[floor(path.length*(.41+.58*rnd()))]
    const r=.55+1.47*rnd()**2*size
    const pigment=j%3===0 ? brass : ink
    wash(c,u,v,4*r,pigment[2],.48)
    spot(c,u,v,r,pigment[0],.72)
    spot(c,u-r*.22,v-r*.22,r*.67,pigment[2],.9)
    spot(c,u-r*.34,v-r*.34,r*.31,'#fffede',.97)
  }
}

function printPlate(c,nodes,edge,compact,start) {
  const rnd=random(8069)
  c.lineCap='round'
  c.lineJoin='round'
  const w=c.canvas.width,h=c.canvas.height
  const paper=c.createImageData(w,h)
  for(let p=0;p<paper.data.length;p+=4) {
    paper.data[p]=74
    paper.data[p+1]=49
    paper.data[p+2]=11
    paper.data[p+3]=rnd()**4*13
  }
  c.putImageData(paper,0,0)
  // Faint construction arcs and granules underneath the preparation.
  c.setLineDash([1,4])
  for(const rad of [116,202,270]) ring(c,0,310,rad,indigo[0],.67,.32,3.04,6.4)
  c.setLineDash([])
  for(let i=0;i<2900;i++){
    const x=(rnd()-.5)*451, y=rnd()*400
    const a=rnd()
    spot(c,x,y,.14+a**7*1.39,i%5?indigo[1]:brass[1],rnd()*.38)
  }
  for(const node of [...nodes].sort((a,b)=>Number(a.ink===copper)-Number(b.ink===copper))){
    branches(c,node,max(0,(5-nodes.length)/4))
  }
  basal(c,rnd)
  for(const node of nodes){
    const {x,y,r,s,ink,ty,i}=node
    if(!compact) {
      const pts=[[x,y],[x+s*25,ty],[edge*s,ty]]
      stroke(c,pts,2.25,'#fffbea',.86)
      stroke(c,pts,.74,ink[1],.84)
      spot(c,edge*s,ty,1.8,ink[0])
    }
    gem(c,rnd,x,y,r,ink)
    if(compact){
      c.globalAlpha=1
      c.font='italic bold 19px Georgia, serif'
      c.textAlign='center'
      c.lineWidth=4
      c.strokeStyle='#fbf8ee'
      c.fillStyle=ink[0]
      const label=String(i+start+1).padStart(2,'0')
      c.strokeText(label,x+s*(r+15),y+6)
      c.fillText(label,x+s*(r+15),y+6)
    }
  }
  c.globalAlpha=1
}

function fire(c,path,t,ink,power) {
  const n=path.length-1
  const to=floor(n*t)
  const tail=path.slice(max(0,to-Math.ceil(n*.23)),to+1)
  const [x,y]=tail.at(-1)
  stroke(c,tail,2.2,ink[2],.74*power)
  stroke(c,tail,.94,'#fffde6',power)
  wash(c,x,y,10,ink[2],power)
  wash(c,x,y,5,'#fff6ae',power)
  spot(c,x,y,1.5,'#fffef3',power)
}

// Fine buds grow on the effects layer. Changing the playback time never reseeds the ink.
function buds(c,node,t,alpha=1) {
  const {x,y,r,ink,growth,i}=node
  for(let j=0;j<growth;j++){
    const a=i*.82+j*2.4
    const reach=r+5+sqrt(j)*3
    const scale=min(1,growth-j)*alpha
    const u=x+cos(a)*reach,v=y+sin(a)*reach
    const color=j%3===0?brass:ink
    const size=(1.65+.25*sin(t*1.6+j))*scale
    stroke(c,[[x+r*cos(a),y+r*sin(a)],[u,v]],.88,color[0],.74*scale)
    spot(c,u,v,size+.54,'#fffcdd',scale)
    spot(c,u,v,size,color[0],scale)
    spot(c,u,v,.72*size,color[2],scale)
    spot(c,u-size*.3,v-size*.3,.33*size,'#fffeda',scale)
  }
}

function illuminate(c,nodes,items,hover,t,edge,compact) {
  c.lineCap='round'
  c.lineJoin='round'
  for(const {x,y,i,r,s,ty,paths,line,ink} of nodes){
    const count=items[i].a.run
    const selected=i===hover
    const beat=(t*(count?2.85:.97)+i*1.64)
    const phase=(1+cos(beat))*.5
    if(selected) {
      if(!compact) stroke(c,[[x,y],[x+s*25,ty],[edge*s,ty]],1.7,ink[0],.9)
      const tract=line.slice(8,-7)
      stroke(c,tract,5,'#fffcea',.72)
      stroke(c,tract,2.7,ink[1],.96)
      ring(c,x,y,r+6,ink[0],1.2,.88)
      ring(c,x,y,r+9,ink[0],.5,.78)
      for(let j=0;j<paths.length;j+=4) stroke(c,paths[j].slice(6),.93,ink[1],.67)
    }
    if(count || selected) {
      const wave=(i*.618+t*.66)%1
      ring(c,x,y,r+3+wave*17,ink[1],1.1,.78*(1-wave))
      wash(c,x,y,r*2.65,ink[2],.29*phase)
      const sparks=selected?6:min(9,count+3)
      for(let j=0;j<sparks && paths.length;j++){
        const progress=t*.87+j*.724+i*.443
        const path=paths[(floor(progress)*11+j*31)%paths.length]
        fire(c,path,progress%1,ink,.94*sin((progress%1)*Math.PI))
      }
    }
    if(items[i].background&&!selected)continue
    const freq=count?.5+min(10,count)*.019:selected?.52:.124
    const num=count?min(5,2+Math.ceil(sqrt(count))):selected?2:1
    for(let j=0;j<num;j++){
      const u=(t*freq+i*.197+j/num+.34)%1
      fire(c,line,u,ink,(count||selected?1:.67)*min(1,8*u,8*(1-u)))
    }
    wash(c,x,y,r*.86,ink[3],.14+phase*(count?.74:.43))
    spot(c,x,y,r*(.09+.14*phase),'#fffadd',.41+phase*.59)
  }
  wash(c,0,321,11,'#ffe494',.37+sin(t*1.49)*.25)
}

// Redraw just the chosen arbor once at lens resolution. This keeps fine strands sharp
// and leaves neighbouring cells and index lines outside the circular field.
function specimen(node,count) {
  const slide=document.createElement('canvas')
  slide.width=slide.height=504
  const c=slide.getContext('2d')
  c.setTransform(6,0,0,6,252-6*node.x,252-6*node.y)
  c.lineCap='round'
  c.lineJoin='round'
  branches(c,{...node,paths:[]},max(0,(5-count)/4))
  gem(c,random(8069+node.i),node.x,node.y,node.r,node.ink)
  return slide
}

function lens({x,y,zoom}) {
  return {u:x*(1-zoom),v:y+(200-y)*zoom,radius:18+84*zoom}
}

function magnify(c,node,t,sx,sy) {
  const {x,y,zoom,ink}=node
  const {u,v,radius}=lens(node)
  const scale=1+1.65*zoom
  const fit=min(sx,sy)
  c.save()
  c.translate(u,v)
  c.scale(fit/sx,fit/sy)
  wash(c,0,4,radius+28,ink[0],.65*zoom)
  spot(c,0,0,radius+4,'#fffbea',zoom)
  ring(c,0,0,radius+4,brass[1],1.2,.8*zoom)
  ring(c,0,0,radius+1,ink[0],1,.92*zoom)
  c.beginPath()
  c.arc(0,0,radius,0,tau)
  c.clip()
  c.scale(scale,scale)
  c.translate(-x,-y)
  c.globalAlpha=zoom
  c.drawImage(node.slide,x-42,y-42,84,84)
  buds(c,node,t,zoom)
  wash(c,x,y,node.r*.8,ink[3],zoom*(.26+.14*sin(t*1.9)))
  c.restore()
}

export function mountPlate(el,base,overlay) {
  const c=base.getContext('2d')
  const fx=overlay.getContext('2d')
  let w=0,h=0,sx,sy,edge,compact,frame=0,last=-1000,time=0
  let items=[],nodes=[],hover=-1,pinned=-1,still=false,stamp='',start=0,visible=true
  function draw(dt=0) {
    if(!w || !nodes.length) return
    fx.clearRect(-w/(2*sx),0,w/sx,400)
    const move=transition(dt,still)
    for(const node of nodes){
      const growth=items[node.i].growth.buds
      node.growth=move(node.growth ?? growth,growth)
      node.zoom=move(node.zoom,Number(node.i===pinned))
      buds(fx,node,time)
    }
    illuminate(fx,nodes,items,hover<0?pinned:hover,time,edge,compact)
    for(const node of nodes){
      if(node.zoom>.01){
        node.slide ??= specimen(node,nodes.length)
        magnify(fx,node,time,sx,sy)
      } else node.slide=null
    }
  }
  function loop(now) {
    frame=0
    if(!visible || still) return
    if(now-last>=32){
      const dt=min(.08,(now-last)/1000)
      time+=dt
      last=now
      draw(dt)
    }
    frame=requestAnimationFrame(loop)
  }
  function sync() {
    if(still || !visible) {
      cancelAnimationFrame(frame)
      frame=0
    } else if(!frame) frame=requestAnimationFrame(loop)
  }
  function resize(force=false) {
    const rect=el.getBoundingClientRect()
    if(!rect.width || !rect.height || !items.length) {
      w=h=0
      return
    }
    if(!force && rect.width===w && rect.height===h) return
    w=rect.width
    h=rect.height
    compact=w<=615
    sy=h/400
    const margin=compact?0:16+min(180,max(116,w*.196))
    sx=min((w/2-margin)/211,sy*1.23)
    edge=(w/2-margin)/sx
    for(const ctx of [c,fx]){
      const dpr=ctx===c?2:min(2,window.devicePixelRatio)
      ctx.canvas.width=Math.ceil(w*dpr)
      ctx.canvas.height=Math.ceil(h*dpr)
      ctx.setTransform(sx*dpr,0,0,sy*dpr,w*dpr/2,0)
    }
    const previous=nodes
    nodes=layout(items)
    for(const node of nodes){
      node.zoom=previous[node.i]?.zoom ?? 0
      node.growth=previous[node.i]?.growth
    }
    printPlate(c,nodes,edge,compact,start)
    draw()
  }
  const sizeObserver=new ResizeObserver(()=>resize())
  sizeObserver.observe(el)
  const visibility=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
    sync()
  })
  visibility.observe(el)
  return {
    update(next,index,reduced,offset,selected=-1) {
      const key=offset+'|'+next.map(({a,background})=>a.n+':'+Number(a.run>0)+':'+Number(background)).join(',')
      const changed=hover!==index || pinned!==selected || still!==reduced ||
        next.some(({a},i)=>a.run!==items[i]?.a.run || a.done!==items[i]?.a.done)
      if(offset!==start)nodes=[]
      items=next
      hover=index
      pinned=selected
      still=reduced
      start=offset
      if(stamp!==key){
        stamp=key
        resize(true)
      } else if(changed) draw()
      sync()
    },
    pick(px,py) {
      const x=(px-w/2)/sx,y=py/sy
      const selected=nodes[pinned]
      if(selected && selected.zoom>.01){
        const {u,v,radius}=lens(selected)
        if(hypot((x-u)*sx,(y-v)*sy)<radius*min(sx,sy))return pinned
      }
      let best=-1,dist=Infinity
      for(const node of nodes){
        const d=hypot(x-node.x,y-node.y)
        if(d<node.r+19 && d<dist) {dist=d; best=node.i}
      }
      if(best>=0) return best
      for(const node of nodes) {
        if(!compact && Math.abs(y-node.ty)<10 && x*node.s>node.s*node.x+24) return node.i
        for(let j=18;j<100;j+=2) {
          const [u,v]=node.line[j]
          const d=hypot(x-u,y-v)
          if(d<10 && d<dist){dist=d; best=node.i}
        }
      }
      return best
    },
    destroy(){
      sizeObserver.disconnect()
      visibility.disconnect()
      visible=false
      cancelAnimationFrame(frame)
      base.width=overlay.width=0
      nodes=[]
      items=[]
    }
  }
}
