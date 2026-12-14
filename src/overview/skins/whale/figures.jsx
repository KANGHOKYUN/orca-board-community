import { memo, useId } from 'react'

// Each figure has a silhouette, engraved inner lines and an independent star path.
const whale={
  box:'0 0 400 240',
  form:'M18 58 C19 46 50 37 82 30 C147 15 210 43 260 89 Q281 108 302 104 Q302 111 291 116 C314 138 337 143 352 121 C350 94 302 85 313 48 C342 70 367 69 365 106 C370 77 386 82 400 64 Q393 119 370 129 C346 140 354 171 304 169 C273 169 247 149 211 146 Q151 148 109 128 C61 110 19 81 18 58 Z M140 59 Q134 32 108 9 Q150 17 177 48',
  detail:'M19 58 C29 74 86 79 128 91 Q150 98 171 94 M146 93 Q121 77 83 78 M21 55 Q65 40 118 44 M194 58 Q229 70 252 96 M245 123 C292 133 310 166 347 140 M355 127 Q363 99 315 51 M358 132 Q385 112 398 69 M350 138 C303 169 272 92 224 76 M128 92 Q136 86 143 94 Q135 99 128 92 Z',
  fin:'M164 99 C179 155 219 196 281 219 Q291 222 288 216 C259 186 254 143 208 119',
  nodes:[[23,58,1.2],[77,34],[151,36,1.72],[219,66],[279,119,1.04],[326,152],[361,123,1.24],[318,56],[397,72],[210,128,1.64],[137,92,1.05],[73,102],[226,185],[281,216],[240,160],[301,161],[118,15]],
  paths:[[0,1,2,3,4,5,6,7],[6,8],[5,15,4,9,10,11,0],[10,1],[10,2,9,3],[9,12,13,14,9],[2,16]]
}
const crane={
  box:'0 0 160 104',
  form:'M5 50 L23 39 Q32 36 39 44 L66 47 Q51 25 57 3 Q76 31 93 34 Q118 14 152 10 Q141 25 122 36 L133 33 L110 51 L120 48 L101 60 L148 88 L93 71 L127 97 Q100 89 71 68 Q63 62 64 58 L34 48 L26 46 Z',
  detail:'M65 55 Q101 18 151 11 M109 41 L145 18 M84 60 L122 34 M69 59 L95 39 M81 63 L110 51 M64 25 L78 46 M26 46 L32 43',
  nodes:[[12,47],[29,42],[70,55,1.6],[103,32],[147,13,1.1],[99,61],[135,84],[58,9],[80,35],[118,92]],
  paths:[[0,1,2,3,4,5,6],[3,5,2,8,7],[2,9]]
}
const sail={
  box:'0 0 160 104',
  form:'M27 72 Q72 86 143 63 Q130 77 111 89 Q70 96 43 86 Z M75 9 L75 69 Q48 65 21 73 Q55 41 75 9 Z M82 18 L134 60 L82 68 Q97 51 82 18 Z M80 3 Q66 1 55 11 L79 10 Z',
  detail:'M80 3 L80 79 M18 69 L78 10 L143 63 M8 54 L43 87 M71 27 Q53 45 45 65 M89 27 Q104 49 101 64 M3 90 Q26 83 52 94 T100 95 T157 91 M29 98 L68 99 M120 100 L141 98',
  nodes:[[24,70],[54,42],[78,8,1.6],[136,63,1.1],[110,87],[51,87],[78,71,1.45],[95,43],[10,57]],
  paths:[[0,1,2,3,4,5,0,6,2,7,3,6,4],[5,6],[0,8]]
}
const moth={
  box:'0 0 160 104',
  form:'M79 53 Q47 14 7 8 Q9 49 37 59 Q13 65 43 89 Q60 103 78 66 L80 84 L83 66 Q103 102 117 90 Q143 65 125 58 Q147 49 154 7 Q106 18 82 53 Z',
  detail:'M68 24 Q82 42 80 63 Q79 44 94 24 M30 56 Q46 54 76 61 Q48 28 15 14 Q25 45 66 57 M47 94 Q46 70 76 62 M129 56 Q109 54 84 61 Q112 28 146 14 Q135 45 94 57 M114 94 Q112 70 84 62 M41 65 Q47 73 58 65 M119 65 Q115 73 102 65',
  nodes:[[13,13,1.1],[48,29],[81,59,1.7],[111,31],[148,13,1.14],[123,56],[112,86],[48,85],[37,56]],
  paths:[[0,1,2,3,4,5,6,2,7,8,0],[8,2,5]]
}
const signs=[
  [[6,31],[25,13],[43,27],[62,8],[79,19]],
  [[6,12],[26,23],[43,8],[61,24],[26,23],[43,34],[61,24],[79,30]],
  [[7,28],[24,31],[40,20],[47,7],[63,14],[75,32],[40,20]],
  [[8,19],[23,7],[43,14],[54,29],[72,32],[79,16],[43,14]],
  [[9,30],[30,12],[39,25],[62,8],[75,28],[39,25]],
  [[6,12],[19,29],[39,33],[59,25],[75,7],[46,11],[39,33]]
].map(points=>{
  const nodes=[]
  const route=points.map(point=>{
    const at=nodes.findIndex(n=>n[0]===point[0])
    return at>=0?at:nodes.push([...point,nodes.length===2?1.35:.78])-1
  })
  return {box:'0 0 85 40',nodes,paths:[route]}
})

// Clip the internal reflections at the silhouette so that the edges catch the light.
function Refraction({figure,id,level}) {
  const large=figure===whale
  const form=figure.form+(figure.fin||'')
  return <g clipPath={'url(#'+id+'mask)'}>
    <path d={form} fill="none" stroke="#9beaff" strokeWidth={large?13:6} strokeOpacity=".09"/>
    <path d={form} fill="none" stroke="#b5efff" strokeWidth={large?5:2} strokeOpacity=".2"/>
    <path d={form} fill="none" stroke="white" strokeWidth={large?1.6:.8} strokeOpacity=".68"/>
    {large&&<g fill="none" stroke={'url(#'+id+'wash)'}>
      {Array.from({length:14+level*3},(_,i)=>{
        const a=i/(13+level*3)
        return <path key={i} strokeWidth=".65" strokeOpacity={.22+.45*Math.cos(a*3)**4}
          d={'M10 55 C90 '+(4+91*a)+' 148 '+(1+132*a)+' 237 '+(83+34*a)+
            ' S319 '+(209-113*a)+' 368 120'}/>
      })}
      {Array.from({length:12},(_,i)=><path key={i} strokeWidth=".65" strokeOpacity=".47"
        d={'M'+(121+6*i)+' 106 Q'+(213+4*i)+' '+(142+5*i)+' 287 220'}/>)}
      <path d="M35 46 C138 4 215 49 268 100 Q315 148 354 124" stroke="#dbfaff" strokeOpacity=".6" strokeWidth="1.5"/>
      <path d="M28 50 C146 1 211 82 281 113 S353 169 370 113" stroke="white" strokeOpacity=".43" strokeWidth=".9" strokeDasharray="1 3"/>
    </g>}
    <path d={form} fill={'url(#'+id+'dust)'} stroke="none"/>
  </g>
}

function Engraving({figure,body,level,id}) {
  if(!figure.form)return null
  return <g stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
    <path d={figure.form} fill={body} strokeOpacity=".5"/>
    <Refraction {...{figure,id,level}}/>
    <path d={figure.detail} fill="none" strokeOpacity=".6" strokeWidth=".75"/>
    {figure===whale&&<>
      <g fill="none" strokeWidth=".64" strokeOpacity=".58">
        {Array.from({length:5+level},(_,i)=><path key={i} d={'M'+(23+i*.81)+' '+(65+i*1.4)+' Q'+(72+i*2)+' '+(87+i*4.7)+' '+(174+i*2.2)+' '+(109+i*3.8)}/>)}
        {Array.from({length:level},(_,i)=><path key={i} d={'M'+(63+i*14)+' '+(41-i)+' Q195 '+(10+i*8)+' 259 '+(93+i*4)}/>)}
      </g>
      <path d={figure.fin} fill={body} strokeOpacity=".9"/>
      <path d="M183 119 Q211 174 277 213 M210 136 Q239 171 266 202 M180 132 Q210 190 273 215" strokeOpacity=".55" strokeWidth=".8" fill="none"/>
    </>}
  </g>
}

export const Figure=memo(function Figure({shape,level,running,reduced}){
  const id='nm4'+useId().replace(/[^a-z0-9]/gi,'')
  const hero=shape===0,small=shape>=4
  const figure=[whale,crane,moth,sail][shape]||signs[(shape-4)%6]
  const {nodes,paths}=figure
  const path=paths.map(route=>'M'+route.map(j=>nodes[j].slice(0,2).join(' ')).join(' L')).join(' ')
  const size=hero?1.3:small?.73:1
  return <svg className="nm4-figure" viewBox={figure.box} aria-hidden="true" fill="none">
    <defs>
      <radialGradient id={id+'flare'}>
        <stop stopColor="white"/>
        <stop offset=".1" stopColor="currentColor" stopOpacity=".93"/>
        <stop offset=".31" stopColor="currentColor" stopOpacity=".31"/>
        <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
      </radialGradient>
      {figure.form&&<>
        <clipPath id={id+'mask'}><path d={figure.form}/>{hero&&<path d={figure.fin}/>}</clipPath>
        <pattern id={id+'dust'} width="63" height="51" patternUnits="userSpaceOnUse">
          <path stroke="#edffff" strokeOpacity=".68" strokeLinecap="round" strokeWidth="1.2"
            d="M12 40h.1 M31 35h.1 M18 37h.1 M27 22h.1 M52 12h.1 M45 19h.1 M48 16h.1 M58 46h.1"/>
        </pattern>
        <linearGradient id={id+'wash'} x2="1" y2=".45">
          <stop stopColor="#f0faff"/><stop offset=".4" stopColor="#5ac8ff"/>
          <stop offset=".75" stopColor="#c1bfff"/><stop offset="1" stopColor="#ffe4b8"/>
        </linearGradient>
      </>}
      <linearGradient id={id+'body'} x1=".65" y1=".08" x2=".34" y2=".92">
        <stop stopColor="#b3edff" stopOpacity=".46"/>
        <stop offset=".21" stopColor="#5b9af0" stopOpacity=".24"/>
        <stop offset=".48" stopColor="#0a1743" stopOpacity=".48"/>
        <stop offset=".68" stopColor="#72baff" stopOpacity=".14"/>
        <stop offset="1" stopColor="currentColor" stopOpacity=".4"/>
      </linearGradient>
    </defs>
    {hero&&running&&<g stroke="currentColor" opacity=".8" strokeWidth="1.2" fill="none">
      {Array.from({length:level+2},(_,i)=>
        <path className="nm4-stream" key={i} strokeDasharray="1 32 2 25 1 38" strokeLinecap="round"
          d={'M'+(70-i*6)+' '+(123+i*3)+' Q216 '+(249+i*5)+' 368 '+(145+i*4)}/>)}
    </g>}
    <Engraving id={id} figure={figure} level={level} body={'url(#'+id+'body)'}/>
    <path d={path} stroke="currentColor" strokeWidth={size*3.2} strokeOpacity=".12" strokeLinejoin="round"/>
    <path d={path} stroke="currentColor" strokeWidth={size*1.03} strokeLinejoin="round"/>
    {running&&<path className="nm4-beam" d={path} stroke="white" strokeWidth={size*1.36} strokeDasharray="12 87"/>}
    {nodes.map(([x,y,r=0.72],i)=>{
      const s=r*size
      return <g key={i} transform={'translate('+x+' '+y+') scale('+s+')'}>
        <circle r={small?12:17} fill={'url(#'+id+'flare)'}/>
        <circle r="2.05" fill="#fff"/>
        {r>1&&<g className="nm4-cross" style={{animationDelay:-.43*i+'s'}}>
          <path d="M0 -14 L.67 -1 L11 0 L.67 1 L0 14 L-.67 1 L-11 0 L-.67 -1Z" fill="white"/>
          <circle r="5" stroke="currentColor" strokeWidth=".4" strokeOpacity=".7"/>
        </g>}
      </g>
    })}
    {running&&!reduced&&paths.slice(0,hero?3:1).map((route,i)=>
      <g key={i}>
        <circle r={size*11} fill={'url(#'+id+'flare)'}/><circle r={size*2.1} fill="#fff"/>
        <animateMotion dur={3.8+.74*i+'s'} repeatCount="indefinite" path={'M'+route.map(j=>nodes[j].slice(0,2).join(' ')).join(' L')}/>
      </g>
    )}
  </svg>
})

export const Dial=memo(function Dial(){
  return <svg className="nm4-dial" viewBox="-160 -160 320 320" stroke="currentColor" fill="none" aria-hidden="true">
    <circle r="142" strokeWidth=".6" strokeOpacity=".46"/>
    <circle r="136" strokeWidth=".6" strokeDasharray="1 4"/>
    <path d="M-128 0 A128 128 0 0 1 128 0 M-130 0 A130 130 0 0 0 130 0" strokeWidth=".6" strokeOpacity=".35"/>
    {Array.from({length:24},(_,i)=><g key={i} transform={'rotate('+15*i+')'}>
      <path d="M0 -139 V-146" strokeWidth=".8"/>
      {i%6===0&&<path fill="currentColor" d="M0 -151 L3 -142 L0 -133 L-3 -142Z"/>}
    </g>)}
  </svg>
})
