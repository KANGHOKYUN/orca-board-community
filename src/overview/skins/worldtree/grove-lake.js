import {followPointer} from '../habitat/pointer.js'

const {sin,cos,PI,min,max}=Math

function glow(c,x,y,r,color){
  const haze=c.createRadialGradient(x,y,0,x,y,r)
  haze.addColorStop(0,color)
  haze.addColorStop(1,'transparent')
  c.fillStyle=haze
  c.fillRect(x-r,y-r,2*r,2*r)
}

function disc(c,x,y,r,color){
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,2*PI)
  c.fill()
}

// Cache the distant shore and its reflection together. Only the light on the
// water, the insects and the camera offset need to change between frames.
function landscape(c,w,h,shore){
  let seed=793
  const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
  const sky=c.createLinearGradient(0,0,0,shore)
  sky.addColorStop(0,'#030516')
  sky.addColorStop(.42,'#0c1031')
  sky.addColorStop(.82,'#0a1640')
  sky.addColorStop(1,'#273366')
  c.fillStyle=sky
  c.fillRect(0,0,w,h)
  // 별구름은 원경에 한 번만 그려 둔다. 중심부는 어둡게 두어 가지가 드러나게 한다.
  c.save()
  c.globalCompositeOperation='lighter'
  for(let i=0;i<560;i++){
    const u=random(),v=.68-.36*u+.09*sin(9*u)
    const x=w*u,y=shore*(v+(random()-.5)*.32)
    glow(c,x,y,h*(.012+.125*random()**2),i%3?'#5941e81a':'#2eace018')
  }
  glow(c,.38*w,shore*.67,h*.42,'#02689057')
  glow(c,.73*w,shore*.53,h*.43,'#672fbc4c')
  c.restore()
  for(let j=0;j<w*h/340;j++){
    const x=w*random(),y=shore*random(),r=.23+random()**6*1.03
    c.globalAlpha=(1-.6*y/shore)*(.46+.54*random())
    if(r>1.04)glow(c,x,y,8,'#a5d8ffae')
    disc(c,x,y,r,'#eafffa')
  }
  c.globalAlpha=1
  const x=w*.5,r=min(h*.086,w*.06)
  for(let i=0;i<3;i++){
    const shade=c.createLinearGradient(0,shore-h*.35,0,shore)
    shade.addColorStop(0,'#02052077')
    shade.addColorStop(1,['#334171','#192955','#080e2a'][i])
    c.fillStyle=shade
    c.beginPath()
    c.moveTo(0,shore)
    for(let u=0;u<=w;u++){
      const a=u/h+i*9
      const slope=.5+.22*sin(a*9)+.16*cos(a*17)+.08*sin(a*33)+.031*sin(a*91)+.011*cos(a*183)
      const ridge=shore-h*(.19-.057*i)*slope*(.39+Math.abs(u/w-.5))
      c.lineTo(u,ridge-random()*.95)
    }
    c.lineTo(w,shore)
    c.fill()
    if(i===1){
      const mist=c.createLinearGradient(0,shore-h*.29,0,shore)
      mist.addColorStop(0,'#27647600')
      mist.addColorStop(.56,'#193f880d')
      mist.addColorStop(1,'#9284dd80')
      c.fillStyle=mist
      c.fillRect(0,shore-h*.29,w,h*.29)
    }
  }
  c.save()
  c.translate(0,2*shore)
  c.scale(1,-1)
  const {canvas}=c
  c.drawImage(canvas,0,0,canvas.width,canvas.height*shore/h,0,0,w,shore)
  c.restore()
  const lake=c.createLinearGradient(0,shore,0,h)
  lake.addColorStop(0,'#0a164194')
  lake.addColorStop(.38,'#081837be')
  lake.addColorStop(1,'#020618f9')
  c.fillStyle=lake
  c.fillRect(0,shore,w,h-shore)
  for(let i=0;i<w*1.6;i++){
    const v=random(),u=i%5?random()*w:x+(random()-.5)*r*(1.4+4*v)
    c.globalAlpha=random()*(1-v)*(i%5?.14:.53)
    c.fillStyle=i%5?'#778eff':'#82fcff'
    c.fillRect(u,shore+(h-shore)*v,random()*(v*25+3),.35+v)
  }
  c.globalAlpha=1
}

export function moonLake(ctx){
  const sheet=document.createElement('canvas')
  let w,h,scale,spot,shore
  function resize(width,height,dpr,size){
    w=width;h=height;scale=size
    ctx.canvas.width=Math.round(w*dpr)
    ctx.canvas.height=Math.round(h*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    sheet.width=Math.ceil(w*1.12*dpr)
    sheet.height=Math.ceil(h*1.12*dpr)
    const c=sheet.getContext('2d',{alpha:false})
    c.setTransform(dpr,0,0,dpr,0,0)
    shore=h*.57+scale*.42
    landscape(c,w*1.12,h*1.12,shore)
  }
  function ripples(time,tilt,rootX,rootY,radius){
    ctx.save()
    ctx.translate(rootX,rootY)
    ctx.scale(radius/scale,radius/scale*(.185+.29*tilt*tilt))
    glow(ctx,0,0,scale*1.55,'#6255e68b')
    glow(ctx,0,0,scale*.81,'#37d5fe88')
    for(let i=0;i<19;i++){
      const t=(time*.08+i*.618)%1
      ctx.strokeStyle=`rgba(124,201,255,${(1-t)*.56})`
      ctx.lineWidth=2+sin(i*9)
      ctx.beginPath()
      ctx.arc(0,0,scale*(.52+t*.97),i*3,i*3+1.37)
      ctx.stroke()
    }
    ctx.restore()
  }
  function draw(time,view,rootX,rootY=h,radius=0){
    const drift=sin(view.yaw),tilt=sin(view.pitch)
    const level=max(.25*h,min(1.05*h,rootY-.36*radius-h*.04*tilt))
    // Preserve the shape of the moon and keep both sheet edges off screen.
    const fit=max(1,level/shore,(h-level)/(h*1.12-shore))
    const width=w*1.12*fit
    ctx.drawImage(sheet,(w-width)*.5+.042*w*drift,level-shore*fit,width,h*1.12*fit)
    if(radius>0){
      // 뿌리가 내려앉은 자리와 같은 기준점에서 후광과 물결을 투영한다.
      const y=rootY-radius*(1.01-.36*tilt*tilt)
      glow(ctx,rootX,y,radius*1.29,'#0c5ea858')
      ctx.save()
      ctx.translate(rootX,y)
      for(const ring of [.94,.974,1.18]){
        const r=radius*ring
        ctx.lineWidth=ring===.974?1:.59
        ctx.strokeStyle=ring===.974?'#82d9ff66':'#b48eff63'
        ctx.beginPath()
        ctx.arc(0,0,r,0,2*PI)
        ctx.stroke()
        for(let i=0;i<12;i++){
          const a=i*2.4+ring*16+time*.014/ring+drift*.07
          const px=r*cos(a),py=r*sin(a)
          if(i%4===0)glow(ctx,px,py,11,'#60adffba')
          disc(ctx,px,py,i%4?.75:1.65,i%4?'#90d5ffc0':'#dffeff')
        }
      }
      ctx.restore()
      ripples(time,tilt,rootX,rootY,radius)
    }
    spot=followPointer(spot,view.pointer,time)
    if(spot)glow(ctx,spot.x,spot.y,scale*.62,'#82ccff4a')
    const extent=min(w*.59,scale*2.55)
    for(let i=1;i<145;i++){
      const z=.5+.5*sin(i*43.91),t=i*9+time*(.15+.18*z)
      const x=w*.5+extent*(cos(8.41*i)*.91+.049*sin(t)+drift*(z-.5)*.32)
      const y=h*.48+scale*(sin(i*71.52)*.87+.094*cos(t*1.4)+tilt*(z-.5)*.43)
      const r=.35+1.04*z*z
      ctx.globalAlpha=.15+.8*(.5+.5*cos(3.4*t))**2
      glow(ctx,x,y,r*8,i%3?'#289dffaf':'#df83ffbf')
      disc(ctx,x,y,r,'#e4fffd')
    }
    ctx.globalAlpha=1
  }
  return {resize,draw,dispose(){sheet.width=sheet.height=0}}
}
