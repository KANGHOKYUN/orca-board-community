import { t } from '../../../i18n.ts'
// 무늬는 표면의 좌표를 따라 휘어지며, 같은 물고기의 양옆에 이어진다.
export const species=[
  {name:t('바다거북', 'Sea turtle'),base:'#39e5eb',dark:'#14675d',fin:'#86f6c7',edge:'#8d92ff'},
  {name:t('흰동가리', 'Clownfish'),base:'#efa271',dark:'#d63b19',fin:'#ffad36',edge:'#ffc69c'},
  {name:t('깃대돔', 'Bannerfish'),base:'#9e83ff',dark:'#ffb41b',fin:'#ffb51b',edge:'#fd9cfc'},
  {name:t('블루탱', 'Blue tang'),base:'#3bccff',dark:'#2336ba',fin:'#ffce23',edge:'#7e91ff'},
  {name:t('안티아스', 'Anthias'),base:'#e592cb',dark:'#c6245a',fin:'#fa4f9c',edge:'#a3a2ff'},
  {name:t('나비고기', 'Butterflyfish'),base:'#ffd092',dark:'#f39318',fin:'#ffc14a',edge:'#f1a276'},
  {name:t('파랑돔', 'Blue damselfish'),base:'#6aaaff',dark:'#1377e8',fin:'#2bacee',edge:'#93ebff'},
  {name:t('보라망둑', 'Purple goby'),base:'#a786fb',dark:'#7536e4',fin:'#ba7cff',edge:'#f590fb'},
  {name:t('혹등고래', 'Humpback whale'),base:'#ffca84',edge:'#89edff'},
  {name:t('상어', 'Shark'),base:'#82c5ff',edge:'#89ddec'},
  {name:t('해파리', 'Jellyfish'),base:'#ebaeff',edge:'#c9caff'},
  {name:t('홍금강앵무', 'Scarlet macaw'),base:'#ff9270',edge:'#ffd262'},
  {name:t('큰부리새', 'Toucan'),base:'#ffce5c',edge:'#ffd996'},
  {name:t('벌새', 'Hummingbird'),base:'#60f1ae',edge:'#45dfe4'},
  {name:t('모르포나비', 'Morpho butterfly'),base:'#66cbff',edge:'#3457ef'},
  {name:t('유리날개나비', 'Glasswing butterfly'),base:'#f4d384',edge:'#ffeed9'},
  {name:t('게코도마뱀', 'Gecko'),base:'#b4ec8d',edge:'#fff5ad'},
  {name:t('붉은눈나무개구리', 'Red-eyed tree frog'),base:'#9fe9b2',edge:'#f6b25d'},
  {name:t('별고래', 'Star whale'),base:'#ffe6ae',edge:'#8eeaff'},
  {name:t('별새', 'Star bird'),base:'#ade7fe',edge:'#9bdcfa'},
  {name:t('별나비', 'Star butterfly'),base:'#f6c4ff',edge:'#c7bdff'},
  {name:t('별돛단배', 'Star sailboat'),base:'#9ff5e6',edge:'#ffe2a7'},
  {name:t('별가오리', 'Star ray'),base:'#cecdff',edge:'#ffdfb4'},
  {name:t('채팅 별자리', 'Chat constellation'),base:'#c4c9ff',edge:'#b9d9ff'},
  {name:t('만타가오리', 'Manta ray'),base:'#5ee8e8',edge:'#a39bff',follower:t('새끼 가오리', 'Baby rays')},
  {name:t('문어', 'Octopus'),base:'#ff7789',edge:'#ffce82'},
  {name:t('범고래', 'Orca'),base:'#b0dfff',edge:'#edffff'},
  {name:t('고래상어', 'Whale shark'),base:'#59bfff',edge:'#9efaff'},
  {name:t('돌고래', 'Dolphin'),base:'#6edeff',edge:'#e3ecff'},
  {name:t('벨루가', 'Beluga whale'),base:'#e9f9ff',edge:'#adaaff'},
  {name:t('복어', 'Pufferfish'),base:'#ffbf48',edge:'#ffe298'},
  {name:t('해마', 'Seahorse'),base:'#ff8b72',edge:'#ffda87'},
  {name:t('심해아귀', 'Deep-sea anglerfish'),base:'#8882ff',edge:'#7ffff5'},
  {name:t('청새치', 'Blue marlin'),base:'#52bcff',edge:'#82fff8'},
]
// Shared indices also identify the models in the canvas fallback and schools.
export const marine={manta:24,octopus:25,orca:26,whaleShark:27,dolphin:28,beluga:29,puffer:30,seahorse:31,angler:32,marlin:33}
export const kinds=[0,1,2,3,4,5,6,7,1,6]
export function rng(seed){return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)}
export function palette(ctx,x1,y1,x2,y2,...colors){
  const g=ctx.createLinearGradient(x1,y1,x2,y2)
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
  return g
}
export function mark(g,x,y,rx,ry,c,angle=0){
  g.beginPath();g.ellipse(x,y,rx,ry,angle,0,Math.PI*2);g.fillStyle=c;g.fill()
}
function shape(g,s,color,stroke,w){
  const p=new Path2D(s)
  if(color){g.fillStyle=color;g.fill(p)}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(p)}
}
export function print(kind){
  const c=document.createElement('canvas');c.width=512;c.height=256
  const g=c.getContext('2d'), p=species[kind],random=rng(97127+kind)
  g.fillStyle=palette(g,0,0,20,252,p.dark,p.base,p.base,kind===3?'#5464ff':'#fff7c8')
  g.fillRect(0,0,512,256)
  if(kind===0){
    // 등딱지의 등판과 옆판이 맞물리는 무늬
    g.fillStyle='#ffe39d';g.fillRect(0,0,512,256)
    const stone=(points,i)=>{
      const mid=points.reduce((a,[x,y])=>[a[0]+x/points.length,a[1]+y/points.length],[0,0])
      const line='M'+points.map(v=>v.join(' ')).join(' L')+'Z'
      const tint=['#1d916d','#47985c','#107763','#39ac75','#40843a'][i%5]
      shape(g,line,palette(g,mid[0]-23,mid[1]-46,mid[0]+34,mid[1]+36,'#accc61',tint,'#175548'),'#fee4a1',4)
      for(let k=0;k<20;k++){
        const s=.96-k*.042
        g.save();g.translate(...mid);g.scale(s,s);g.translate(-mid[0],-mid[1])
        shape(g,line,null,k%4?'#ffef7b27':'#093d3843',1.8);g.restore()
      }
      for(let j=0;j<35;j++)mark(g,mid[0]+random()*45-22,mid[1]+random()*46-23,random()*3,random()*2,'#f9fdac55')
    }
    for(let j=0;j<5;j++)for(let k=-1;k<=6;k++){
      const x=5+k*92+(j%2)*46,y=j*57+14
      stone([[x-46,y-20],[x,y-37],[x+46,y-20],[x+46,y+20],[x,y+37],[x-46,y+20]],k+j*3+1)
    }
    return c
  }
  if(kind===1){
    for(const [x,w] of [[66,27],[244,46],[388,28]]){
      const path='M'+(x-10)+' -20 C'+(x+9)+' 68 '+(x-65)+' 115 '+(x-16)+' 155 Q'+(x+8)+' 218 '+(x-7)+' 283'
      shape(g,path,null,'#271f2c',w+22);shape(g,path,null,'#fff7e0',w)
    }
  }else if(kind===2||kind===5){
    g.fillStyle=palette(g,0,0,0,256,'#fff2a3','#fffdea','#fff1c4','#ffc02e');g.fillRect(0,0,512,256)
    if(kind===2)shape(g,'M0 0H157Q80 105 165 256H0Z','#ffb91e')
    for(const x of kind===2?[160,375]:[392]){
      shape(g,'M'+(x-44)+' -20 Q'+(x+92)+' 113 '+(x-2)+' 286',null,'#101e3d',kind===5?51:78)
    }
    if(kind===5){
      for(let i=0;i<10;i++)shape(g,'M'+(30+i*28)+' 0 l70 124 -65 137',null,'#f09e13',9)
      mark(g,96,72,45,39,'#fff6ae');mark(g,96,72,35,29,'#1a2550')
    }
  }else if(kind===3){
    shape(g,'M-30 -10H412Q459 20 433 80Q321 95 326 165Q321 192 240 165Q118 123 -20 179L-30 -10','#0c143e')
    shape(g,'M38 58 Q224 28 329 77Q316 131 228 124Q178 76 38 58','#3466f9')
    shape(g,'M-10 90 L116 126L-10 163Z','#ffd72f')
    shape(g,'M-5 225Q194 260 370 214L287 266H-5Z','#101b49')
  }else{
    for(let i=0;i<7;i++)shape(g,'M0 '+(28+32*i)+' Q208 '+(70+i*18)+' 471 '+(2+i*39),null,i===2?p.edge:'#fcffff55',i===2?12:4)
    if(kind===7)shape(g,'M0 0H115Q62 101 182 256H0Z','#ffbe22')
  }
  for(let y=14;y<247;y+=10)for(let x=3+(y%20)*.6;x<405;x+=13){
    g.beginPath();g.arc(x,y,6.5,.64*Math.PI,1.38*Math.PI);g.lineWidth=1
    g.strokeStyle=random()>.7?'#ffffffe0':'#ffffff38';g.stroke()
  }
  for(let i=0;i<360;i++)mark(g,random()*512,random()*256,random()*1.6,random()*1.3,'#fff8df65')
  // 아가미, 주둥이와 측선
  shape(g,'M378 62 Q319 172 398 203',null,'#2a163c53',4)
  shape(g,'M474 150 Q491 166 520 149',null,'#3b2034ca',5)
  shape(g,'M24 135 Q180 101 370 112',null,'#fffbeb45',2)
  return c
}
