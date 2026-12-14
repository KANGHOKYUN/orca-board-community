import { t } from '../../../i18n.ts'
import { mapText } from '../mapText.ts'
// No dependence on the eventual total. New work can extend an existing branch
// without shortening older growth when the next packet arrives.
export function branchGrowth(started) {
  return started > 0 ? started / (started + 1.8) : 0
}

export function livingBranch(h,i,clock,hover) {
  const counts=clock.agg(h.leaves)
  const started=counts.run+counts.done
  const growth=branchGrowth(started)
  return {
    key:h.key,i,h,counts,started,growth,active:counts.run,phase:(i*.618033989)%1,hot:hover===i,
    label:counts.ask?mapText.awaiting+' '+counts.ask:counts.run?mapText.running+' '+counts.run:clock.coordHub(h)?mapText.coordinating:
      counts.look||counts.unv?mapText.needsAttention:!started?mapText.notStarted:counts.done===counts.n?mapText.completed:t('진행 중', 'In progress'),
  }
}
