import { t } from '../../i18n.ts'

// Keep status labels consistent across the short map captions and accessible names.
export const mapText = {
  runs: t('런', 'Runs'),
  workers: t('워커', 'Workers'),
  chats: t('채팅', 'Chats'),
  running: t('실행', 'Running'),
  coordinating: t('지휘 중', 'Coordinating'),
  awaiting: t('답 대기', 'Awaiting reply'),
  unknown: t('미확인', 'Unreviewed'),
  unverified: t('확인 불가', 'Unverified'),
  needsAttention: t('확인 필요', 'Needs attention'),
  failed: t('실패', 'Failed'),
  stopped: t('중단', 'Stopped'),
  completed: t('완료', 'Completed'),
  waiting: t('대기 중', 'Waiting'),
  notStarted: t('시작 전', 'Not started'),
  recentOnly: t('최근 런 40개만 표시', 'Showing the 40 most recent runs'),
  heading: (view: string) => view === 'gone'
    ? t('보관된 워크스페이스', 'Archived workspaces')
    : t('현재 워크스페이스', 'Current workspaces'),
  activity: (count: number) => count
    ? t(`${count}개 실행 중`, `${count} running`)
    : t('실행 없음', 'Nothing running'),
}
