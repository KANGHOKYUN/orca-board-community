// 무리의 반경이 √마릿수에 비례하므로, 평소엔 마릿수가 늘어도 꼬리 뒤 길이에
// 한계가 생기게 한다. 선택 시 대장의 초점 전환과 함께 원래 간격으로 펼친다.
export function schoolScale({size,workers,focus=0}){
  const compact=Math.min(.76,.48+.002*size)/Math.sqrt(1+workers/28)
  return compact+(1-compact)*focus
}
