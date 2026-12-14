// The board server serves only bundled scripts, styles, fonts and SVG assets.
import sea from './previews/sea.webp?inline'
import space from './previews/space.webp?inline'
import forest from './previews/forest.webp?inline'
import atom from './previews/atom.webp?inline'
import cortex from './previews/cortex.webp?inline'
import dendrite from './previews/dendrite.webp?inline'
import tree from './previews/tree.webp?inline'
import type { SkinId } from './choices'

export const previews: Record<SkinId, string> = {
  deep: sea, '4b': space, amazon: forest, '2': atom, '8': cortex, '9': dendrite, '9b': tree,
}
