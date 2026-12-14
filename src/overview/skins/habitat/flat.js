import { fallback } from '../coral/reef'
import { marine } from '../coral/patterns'
import { paintMarine } from '../coral/seaFallback'
import { schoolScale } from '../coral/schoolScale'

// Keep recognizable silhouettes and worker counts available after a lost GPU context.
function paintAnimal(g,f,t){
  if(f.kind>=marine.manta&&f.kind<=marine.marlin)return paintMarine(g,f)
  const wing=.5+.4*Math.sin(f.beat)
  const shape=(d,color,weight=.009)=>{
    const p=new Path2D(d)
    g.fillStyle=color;g.strokeStyle=f.tint;g.lineWidth=weight
    if(f.kind>=11&&f.kind<=17){
      g.save()
      g.globalAlpha*=.46
      g.fill(p)
      g.restore()
    }else g.fill(p)
    g.stroke(p)
  }
  const color=f.tint
  if(f.kind===10){
    for(let i=-4;i<=4;i++){
      const x=i*.049,dx=Math.cos(t*1.6+i)*.074
      g.beginPath();g.moveTo(x,-.154)
      g.bezierCurveTo(x-dx,.09,x+dx,.19,x+dx*.6,.49-.023*Math.abs(i))
      g.strokeStyle=color+'d0';g.lineWidth=.006;g.stroke()
    }
    shape('M-.31 -.13 Q-.27 -.57 0 -.53 Q.26 -.55 .31 -.13 Q0 -.01 -.31 -.13',color+'76')
  }else if(f.kind===16){
    const tail=.08*Math.sin(f.beat)
    shape('M.45 -.04 Q.41 -.13 .238 -.068 L.16 -.074 Q-.03 -.14 -.49 '+tail+' Q-.14 -.015 .12 .03 L.27 .016 Q.43 .05 .45 -.04 Z','#53ae74')
    shape('M-.12 -.03 L-.2 .068 L-.08 .095 L-.1 .06 L-.03 -.03 M.18 -.03 L.22 .077 L.32 .087 L.24 -.03','#68c782')
    shape('M.36 -.096 L.39 -.066 L.34 -.064','#161912')
  }else if(f.kind===17){
    shape('M.37 .056 C.57 -.32 -.03 -.37 -.05 -.085 Q-.4 -.087 -.46 .11 L-.3 .22 L-.04 .205 Q.17 .25 .37 .056','#83be3c')
    shape('M-.02 .05 L.15 .229 L.3 .25 L.17 .17 L.14 .04','#68ac4a')
    g.fillStyle='#fc5d32';g.beginPath();g.arc(.198,-.158,.093,0,2*Math.PI);g.fill()
    g.fillStyle='#122826';g.fillRect(.18,-.218,.036,.118)
  }else if(f.kind===21){
    shape('M-.5 .12 L.5 .1 L.31 .28 L-.28 .29 Z M-.17 .09 L-.1 -.43 L-.4 .06 Z M-.12 .06 Q.01 -.22 -.075 -.43 L.33 .05 Z',color+'51')
  }else if(f.kind===22){
    shape('M.46 0 L.06 -.44 L-.06 -.12 L-.6 0 L-.06 .08 L.1 .44 Z',color+'66')
  }else if(f.kind<=9||f.kind===18){
    const start=f.kind===8||f.kind===18?'M.49 -.021 Q.43 -.16 .18 -.13':'M.49 0 Q.41 -.111 .15 -.1'
    shape(start+' L-.03 -.09 L-.124 -.211 L-.1 -.078 Q-.24 -.042 -.35 -.03 L-.5 -.18 L-.437 0 L-.492 .122 L-.35 .03 Q0 .08 .24 .116 L.47 .051 Z',color+'88')
    shape('M.178 .013 Q-.08 .26 -.16 .251 L.06 .01',color+'b8')
  }else if(f.kind===14||f.kind===15||f.kind===20){
    for(const d of [-1,1]){
      g.save();g.scale(1,wing*d)
      shape('M0 0 C.8 -.63 -.03 -.64 -.1 -.37 C-.48 -.48 -.48 -.05 0 0',color+'df')
      g.restore()
    }
  }else{
    const coat=f.kind===12?'#141e19':color
    shape('M.34 -.08 Q.17 -.205 .05 -.103 L-.48 .15 L-.24 .12 Q.3 .11 .34 -.08',coat)
    shape('M.27 -.1 L.55 -.055 L.28 -.03','#ffd070')
    g.save();g.scale(1,Math.sin(f.beat))
    shape('M.1 -.04 Q-.17 -.44 -.48 -.44 Q-.19 0 .1 .05',f.kind===11?'#2f77b2':color)
    g.restore()
  }
}

export function simpleLayer(canvas,jungle){
  const base=fallback(canvas),g=canvas.getContext('2d')
  return {
    resize:base.resize,
    draw(items,t){
      base.draw(items.filter(f=>f.kind<8))
      for(const f of items){
        g.save()
        g.translate(f.x,f.y);g.rotate(-f.pitch)
        g.scale(Math.cos(f.yaw)<0?-1:1,1)
        const scale=f.focus==null?1:schoolScale(f)
        for(let i=0;i<f.workers;i++){
          const x=-.58*f.size-scale*6*Math.sqrt(i)*(1.6+Math.cos(i*2.4))
          const y=scale*(6*Math.sin(i*2.4)*Math.sqrt(i)+3*Math.sin(t*1.3+i))
          const marked=i===f.spot
          if(marked){
            const dx=Math.cos(f.yaw)<0?-x:x
            f.marker.set(f.x+dx*Math.cos(f.pitch)+y*Math.sin(f.pitch),f.y+y*Math.cos(f.pitch)-dx*Math.sin(f.pitch),0)
          }
          g.globalAlpha=marked?1:f.dim||f.spot>=0?.55:1
          g.fillStyle=marked||i<f.activeWorkers?'#fffaca':jungle?'#eadc75':f.tint
          g.beginPath()
          if(f.kind===marine.manta){
            const wing=scale*(marked?7:4)*(1+.22*Math.sin(3*t+i))
            g.moveTo(x+wing,y);g.lineTo(x-2*scale,y-wing);g.lineTo(x-scale,y);g.lineTo(x-2*scale,y+wing)
          }else g.ellipse(x,y,scale*(marked?6:jungle?1.6:3.6),scale*(marked?3:1.24),0,0,Math.PI*2)
          g.fill()
        }
        g.globalAlpha=f.dim?.68:1
        if(f.kind>=8){g.scale(f.size,f.size);paintAnimal(g,f,t)}
        g.restore()
      }
    },
    free(){canvas.width=canvas.height=0}
  }
}
