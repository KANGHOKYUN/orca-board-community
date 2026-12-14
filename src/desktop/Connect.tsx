import { t as tr, locale } from '../i18n'
import { LanguageSwitch } from '../LanguageSwitch'
import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Empty, EmptyHeader, EmptyDescription, EmptyTitle } from '../ui/empty'
import { Spinner } from '../ui/spinner'
import { Button } from '../ui/button'
import './connect.css'

const guidance = {
  missing: [tr('Orca를 찾을 수 없습니다', 'Orca was not found'), tr('Orca를 설치하고 실행한 뒤 다시 연결하세요. 다른 위치에 설치했다면 Orca 폴더를 선택하세요.', 'Install and launch Orca, then reconnect. If you installed it elsewhere, choose its folder.')],
  wrongFolder: [tr('설치 폴더를 확인하세요', 'Check the installation folder'), tr('프로젝트 폴더가 아닌 Orca 앱이 설치된 폴더를 선택하세요.', 'Select the folder containing the installed Orca app.')],
  offline: [tr('Orca에서 응답이 없습니다', 'Orca is not responding'), tr('이 PC에서 Orca 앱을 열고 준비되면 다시 연결하세요.', 'Start Orca on this computer and reconnect when it is ready.')],
  incompatible: [tr('Orca 연결을 확인하세요', 'Check your Orca connection'), tr('Orca 앱을 실행하고 다시 연결하세요. 문제가 계속되면 Orca를 업데이트하세요.', 'Open Orca and reconnect. If the issue persists, update Orca.')],
  storage: [tr('기록 저장소를 열 수 없습니다', 'Cannot open the history database'), tr('사용자 폴더의 쓰기 권한과 디스크 여유 공간을 확인한 뒤 다시 연결하세요.', 'Check write access to your home folder and available disk space, then reconnect.')],
}

type Issue = keyof typeof guidance

export function Connect({ start }: { start: () => void }) {
  const [issue, setIssue] = useState<Issue>()
  const [pending, setPending] = useState(true)
  async function connect(choose: boolean) {
    setPending(true)
    try {
      await invoke('connect', { choose, locale })
    } catch (error) {
      if (error !== 'cancelled')
        setIssue(typeof error === 'string' && Object.hasOwn(guidance, error) ? error as Issue : 'incompatible')
      setPending(false)
      return
    }
    start()
  }
  useEffect(() => { void connect(false) }, [])
  const [title, description] = issue && !pending ? guidance[issue] : ['Orca Board', tr('이 PC의 Orca에 연결합니다.', 'Connecting to Orca on this computer.')]
  return (
    <Empty className="min-h-dvh" aria-live="polite" aria-busy={pending}>
      <LanguageSwitch />
      <EmptyHeader>
        <img className="mb-2 w-12" src="/orca.svg" alt="" />
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription className="break-keep">{description}</EmptyDescription>
      </EmptyHeader>
      {pending ? <Spinner /> : (
        <div className="flex gap-2">
          {issue !== 'storage' && <Button variant="outline" onClick={() => void connect(true)}>{tr('Orca 폴더 선택', 'Choose Orca folder')}</Button>}
          <Button onClick={() => void connect(false)}>{tr('다시 연결', 'Reconnect')}</Button>
        </div>
      )}
    </Empty>
  )
}
