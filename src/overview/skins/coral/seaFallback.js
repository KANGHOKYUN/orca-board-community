import { marine } from './patterns'

// Retain species, markings and the selected pose if the graphics context is lost.
// Coordinates are relative to the projected body length, with the head at +X.
export function paintMarine(g,f){
  const {kind,beat,tint,age,focus}=f
  const {sin,cos,PI}=Math
  const wave=sin(beat)
  const gradient=g.createLinearGradient(0,-.3,0,.33)
  gradient.addColorStop(0,tint+'ab')
  gradient.addColorStop(.64,kind===marine.angler?'#332c6966':kind===marine.beluga?'#d1efff61':'#20538364')
  gradient.addColorStop(1,'#ccfbff9a')
  const paint=(d,color=gradient,edge=tint,width=.009)=>{
    const p=new Path2D(d)
    if(color){g.fillStyle=typeof color==='string'&&color.length===7?color+'91':color;g.fill(p)}
    if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke(p)}
  }
  function dot(x,y,r,color){
    g.beginPath();g.arc(x,y,r,0,PI*2);g.fillStyle=color;g.fill()
  }
  function eye(x,y,r=.019){
    dot(x,y,r*1.28,'#efffff')
    dot(x,y,r,'#052244')
    dot(x+.29*r,y-.35*r,.29*r,'#fff')
  }
  g.lineCap='round'
  if(kind===marine.manta){
    const tip=.48+.085*wave
    paint('M-.16 0 Q-.39 -.035 -.67 '+.061*wave,null,tint,.014)
    for(const d of [-1,1]){
      g.save();g.scale(1,d)
      paint('M-.28 0 Q-.12 .21 -.18 '+tip+' Q.075 .415 .23 .118 L.38 .118 L.45 .042 Q.35 .075 .31 .018 L.32 0')
      paint('M.24 .046 Q.12 .16 -.108 '+(tip-.05)+' Q-.01 .14 .24 .046','#94ffffc4',null)
      for(let j=0;j<8;j++)dot(.135-.031*j,.056+.036*(j%3),.008,'#dbffff')
      eye(.273,.102,.013)
      g.restore()
    }
  }else if(kind===marine.octopus){
    for(let i=0;i<8;i++){
      const a=i/7,b=.36*sin(i*2.19+beat)
      const x=-.27-.26*a,y=.092+.28*cos(i*1.14+beat*.52)
      const d='M.093 -.026 C-.19 '+(a-.43)+' -.21 '+b+' '+x+' '+y
      paint(d,null,i%2?'#cc4c85':'#ff806d',.049)
      paint(d,null,'#ffdd99',.008)
    }
    paint('M.079 .08 C-.05 -.085 -.04 -.4 .226 -.372 C.5 -.339 .415 -.116 .29 -.019 Q.245 .093 .079 .08', '#e97189')
    for(let i=0;i<12;i++)dot(.2+.125*cos(i*2.4),-.212+.09*sin(i*2.4),.006+.005*age,'#ffc582')
    eye(.244,-.057,.046)
  }else if(kind===marine.seahorse){
    paint('M-.07 -.445 L-.17 -.46 L-.135 -.37 L-.216 -.39 L-.17 -.27 Q-.247 -.04 -.069 .15 L.05 .035',tint)
    const curl=.039*wave
    paint('M.018 .04 C-.224 .25 -.148 .503 .071 .43 Q.197 .37 .116 .28 Q.043 .23 .01 '+(.34+curl),null,tint,.046)
    paint('M.32 -.264 L.32 -.206 L.107 -.23 Q-.017 -.159 .082 -.065 Q.171 .133 -.105 .175 Q-.262 -.002 -.135 -.23 Q-.244 -.457 -.014 -.46 Q.112 -.46 .13 -.309 Z','#e3875f','#ffcf7b')
    for(let i=0;i<8;i++)paint('M-.129 '+(-.19+i*.042)+' l.154 .025',null,'#ffcf8b',.012)
    eye(.061,-.35,.027)
  }else if(kind===marine.puffer){
    const r=.219+.166*focus
    paint('M-.18 0 L-.493 -.15 L-.465 .15 Z','#f89731')
    g.save();g.scale(1.48-.39*focus,1)
    for(let i=0;i<28;i++){
      const a=PI*i/14
      g.save();g.rotate(a)
      paint('M'+(r-.02)+' -.014 L'+(r+.018+age*.02+focus*.027)+' 0 L'+(r-.02)+' .014','#ffe695')
      g.restore()
    }
    dot(0,0,r,'#ffc652')
    for(let i=0;i<30;i++){
      const s=Math.sqrt(i/38)*r
      dot(s*cos(i*2.4),s*sin(i*2.4),.009,'#c66539')
    }
    eye(.62*r,-.3*r,.039)
    dot(r,.03,.024,'#ff9368');g.restore()
  }else if(kind===marine.angler){
    const x=.28+wave*.041
    paint('M.006 -.16 C-.109 -.51 .32 -.52 '+x+' -.265',null,'#91f8fb',.013)
    const glow=g.createRadialGradient(x,-.265,0,x,-.265,.16+.14*age)
    glow.addColorStop(0,'#eeffff');glow.addColorStop(.22,'#35fffc94');glow.addColorStop(1,'#1efde900')
    dot(x,-.265,.3,glow);dot(x,-.265,.033,'#b3fff5')
    paint('M-.23 0 L-.48 -.18 Q-.407 0 -.5 .18 Z')
    paint('M.38 -.052 Q.18 -.382 -.231 -.075 Q-.36 .051 -.147 .199 Q.214 .339 .427 .169 L.198 .123 Z')
    for(let j=0;j<7;j++)paint('M'+(.23+.025*j)+' .155 l.009 -.07 l.01 .07','#edfaff',null)
    eye(.171,-.114,.035)
  }else if(kind===marine.marlin){
    const fin='#234ab1'
    g.save()
    g.translate(-.356,0)
    g.scale(.84+.16*cos(beat),1)
    paint('M.015 0 Q-.007 -.075 -.144 -.168 Q-.04 -.057 -.035 0 Q-.04 .057 -.144 .161 Q-.007 .075 .015 0Z',fin)
    g.restore()
    paint('M.122 -.063 Q.08 -.155 .002 -.188 C.047 -.105 -.052 -.088 -.213 -.047 L-.143 -.025Z',fin)
    paint('M-.134 .039 L-.223 .087 L-.201 .029 M-.238 .012 L-.3 .048 L-.286 .008 M-.24 -.018 L-.302 -.05 L-.288 -.007Z',fin)
    paint('M-.389 0 Q-.216 -.025 -.104 -.061 Q.092 -.116 .218 -.021 L.5 -.017 L.229 .009 Q.142 .09 -.04 .065 Q-.247 .019 -.389 .009Z')
    paint('M-.318 .007 Q.009 -.016 .199 .034 Q.069 .102 -.125 .048Z','#bdefffaa',null)
    for(let j=0;j<12;j++){
      const x=.085-j*.031,h=.067-.043*(j/11)**1.7
      paint('M'+x+' 0 l.014 '+(-h),null,'#74fffec4',.003+.004*age)
    }
    paint('M.11 .026 Q.061 .081 -.088 .103 L.024 .037Z',fin)
    paint('M.16 .024 L.232 .008',null,'#06335d',.005)
    eye(.175,-.009,.012)
  }else{
    const orca=kind===marine.orca,shark=kind===marine.whaleShark
    const tail=.06*wave
    const coat=orca?'#10203b':shark?'#2a6aa1':gradient
    g.save();g.translate(-.356,tail);g.rotate(-.26*wave)
    paint(shark?'M0 0 L-.161 -.21 L-.113 -.018 L-.135 .145 Z':'M.036 0 Q-.061 -.083 -.2 -.096 L-.097 0 L-.2 .096 Q-.061 .084 .036 0',coat)
    g.restore()
    if(kind!==marine.beluga)paint('M.09 -.069 Q.023 -.206 -.075 '+(orca?'-.324':'-.225')+' L-.076 -.055 Z',coat)
    const snout=kind===marine.dolphin?'Q.313 -.134 .358 -.032 L.486 -.013 Q.55 .015 .333 .033':
      shark?'Q.42 -.126 .473 -.078 L.473 .045':'Q.484 -.166 .45 -.021 L.49 .024 Q.45 .083 .326 .091'
    paint('M-.397 '+tail+' Q-.079 -.14 .197 -.138 '+snout+' Q.066 .161 -.18 .048 Z',coat)
    paint('M.453 .026 Q.214 .07 .003 .012 L-.133 .048 Q.193 .19 .453 .026','#efffffcc',null)
    paint('M.13 .019 Q.062 .204 -.121 .224 L.046 .012',coat)
    if(orca)paint('M.19 -.052 Q.1 -.142 .311 -.091 Q.307 -.056 .19 -.052','#fff',null)
    if(shark)for(let i=0;i<10+age*50;i++)dot(.334-(i%15)*.035,-.09+Math.floor(i/15)*.031+.008*sin(i),.007,'#c8ffff')
    eye(.343,-.035,.012)
  }
}
