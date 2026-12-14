import { memo, useLayoutEffect, useRef } from 'react'

function random(seed) {
  return () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296)
}

// Warp several scales of dust into the same tidal wave. Bake only once per mount.
export function starscape(canvas) {
  const rand = random(1784)
  const table = Float32Array.from({length:65536}, () => rand() - .5)
  function noise(x,y) {
    const i = Math.floor(x), j = Math.floor(y)
    let u=x-i, v=y-j
    u*=u*(3-2*u)
    v*=v*(3-2*v)
    const a = i + j*256
    return (table[a&65535]*(1-u)+table[(a+1)&65535]*u)*(1-v)
         + (table[(a+256)&65535]*(1-u)+table[(a+257)&65535]*u)*v
  }
  function dust(x,y) {
    let sum=0, gain=1
    for(let i=0;i<7;i++){
      sum+=noise(x,y)*gain
      const a = x*1.73+y*1.13
      y = y*1.73-x*1.13+32
      x=a
      gain*=.56
    }
    return sum
  }
  const w=canvas.width=920,h=canvas.height=630
  const ctx=canvas.getContext('2d',{alpha:false})
  const bitmap=ctx.createImageData(w,h)
  const out=bitmap.data
  const bell = n=> Math.exp(-n*n)
  for(let y=0,k=0;y<h;y++) {
    const v=y/h
    for(let x=0;x<w;x++){
      const u=x/w
      const a=u*4.6+7,b=v*3
      const q = dust(a,b+7)
      const m = dust(a*1.4+.8*q,b*2+q)
      const n = dust(a*3+.75*m,b*4+1.3*q)
      const t = v-.69+.54*u+.074*Math.sin(u*7+.4)+.17*q+.062*m
      const fog = bell(t*3.55)*(.62+.56*m+.43*q)
      const silk = bell((t+.018*n)*12)*(.64+.9*n+.57*m)
      const gas = Math.max(0,(fog*.6+silk*.54)*(.95+.64*n))
      const fil = bell((t-.043*n+.018*m)*47)*Math.max(0,.32+.62*m+.65*q+.48*n)
      const bloom=bell((u-.19)*5)*bell((t-.09)*6.6)
      const iris=bell((u-.68)*4.6)
      const rose=bell((u-.85+.12*q)*6)
      const veil=1-.52*bell((u-.5)*5)*bell((v-.45)*5)-.45*bell((u-.137)*10)*bell((v-.586)*12)
      const grain=3.8*rand()
      out[k++]=4+grain+veil*(gas*(30+73*iris+118*rose)+140*fil+4*bloom)
      out[k++]=7+grain+veil*(gas*(56-23*iris+61*bloom+27*rose)+121*fil+17*bloom)
      out[k++]=20+grain+veil*(gas*(133+54*iris+42*bloom-21*rose)+144*fil+20*bloom+15*fog)
      out[k++]=255
    }
  }
  ctx.putImageData(bitmap,0,0)
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<9900;i++){
    const u=rand(), x=u*w
    const y=(i<6200 ? rand() : .69-.54*u-.074*Math.sin(u*7+.4)+(rand()+rand()+rand()-1.5)*.24)*h
    const s=rand()**7
    const r=.41+s*1.25
    ctx.fillStyle=rand()<.14?'#ffbf9a':'#b2dbff'
    ctx.globalAlpha=.09+.53*rand()
    ctx.fillRect(x,y,r,r)
    if(s>.87){
      const g=ctx.createRadialGradient(x,y,0,x,y,7)
      g.addColorStop(0,'#a6dcff')
      g.addColorStop(.25,'#4a72e277')
      g.addColorStop(1,'#2536ff00')
      ctx.fillStyle=g
      ctx.fillRect(x-7,y-7,14,14)
    }
  }
}

export const Sky = memo(function Sky({reduced}) {
  const bg=useRef(null), twinkle=useRef(null)
  useLayoutEffect(()=>{
    const el=bg.current
    starscape(el)
    return ()=>{el.width=el.height=0}
  },[])
  useLayoutEffect(()=>{
    const el=twinkle.current,ctx=el.getContext('2d')
    const w=el.width=1100,h=el.height=760
    const rand=random(164)
    const lights=Array.from({length:220},()=>[rand()*w,rand()*h,rand()**3,rand()*9])
    let frame,prev=-100
    function render(ms){
      if(!reduced)frame=requestAnimationFrame(render)
      if(ms-prev<42)return
      prev=ms
      const t=ms/1000
      ctx.clearRect(0,0,w,h)
      ctx.fillStyle='#f1f8ff'
      for(const [x,y,z,phase] of lights){
        ctx.globalAlpha=.6+.4*Math.sin(t*(.77+z*1.04)+phase)
        const s=.7+z*1.3
        ctx.fillRect(x-s/2,y-s/2,s,s)
        if(z>.76){
          ctx.globalAlpha*=.72
          ctx.fillRect(x-.5,y-4*z,1,z*8)
          ctx.fillRect(x-3*z,y-.5,z*6,1)
        }
      }
      const cycle = Math.floor(t/7)
      const f=(t%7)/1.55
      if(f<=1&&!reduced){
        const x=w*(.48+.45*((cycle*17)%7)/7)-f*410, y=15+f*206+(cycle%3)*43
        const grad=ctx.createLinearGradient(x,y,x+168,y-84)
        grad.addColorStop(0,'#f6fcff')
        grad.addColorStop(.2,'#89e7ff92')
        grad.addColorStop(1,'#718eff00')
        ctx.strokeStyle=grad
        ctx.lineWidth=1.6
        ctx.globalAlpha=.75*Math.sin(f*Math.PI)
        ctx.beginPath()
        ctx.moveTo(x,y)
        ctx.lineTo(x+168,y-84)
        ctx.stroke()
      }
    }
    render(0)
    return ()=>{cancelAnimationFrame(frame);el.width=el.height=0}
  },[reduced])
  return <div className="nm4-sky" aria-hidden="true"><canvas ref={bg}/><canvas ref={twinkle}/></div>
})
