import { lazy, useState } from 'react'
import './glass/style.css'
import './whale/style.css'
import './cortex/style.css'
import './dendrite/style.css'
import './coral/style.css'
import './voyage/style.css'
import './worldtree/style.css'
import './habitat/style.css'
import './amazon/style.css'
export { Figure } from './whale/figures'

// Only the selected renderer creates a scene. Share the camera and playback
// controls across the three habitats without loading the other animal models.
function habitatView(load) {
  return lazy(async () => {
    const [{ default: ReefMap }, { roster }, habitat] = await Promise.all([
      import('./coral/map'),
      import('./coral/directory'),
      load(),
    ])
    function Habitat(props) {
      const [species] = useState(() => new Map())
      const reef = roster(species, props.scope, habitat)
      return <ReefMap {...props} habitat={habitat} reef={reef} />
    }
    return { default: Habitat }
  })
}

export const views = {
  deep: habitatView(() => import('./coral/deep').then(m => m.deepSea)),
  '4b': habitatView(() => import('./voyage/map').then(m => m.stars)),
  amazon: habitatView(() => import('./amazon/jungle').then(m => m.amazon)),
  '2': lazy(() => import('./glass/map')),
  '8': lazy(() => import('./cortex/map')),
  '9': lazy(() => import('./dendrite/map')),
  '9b': lazy(() => import('./worldtree/map')),
}
