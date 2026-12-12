/**
 * The icons the vendored ink layer uses (its tool row and the lasso's selection bar), each from its own module:
 * `lucide-react`'s index would bring every icon into the page editor's web view (Metro keeps the whole barrel).
 * scripts/sync-ink.mjs points the layer's `lucide-react` imports here. An icon the layer starts to use is added
 * here (the sync's typecheck says which).
 */
export type { LucideIcon } from 'lucide-react';
export { default as Check } from 'lucide-react/icons/check';
export { default as ChevronDown } from 'lucide-react/icons/chevron-down';
export { default as Eraser } from 'lucide-react/icons/eraser';
export { default as EyeOff } from 'lucide-react/icons/eye-off';
export { default as GripVertical } from 'lucide-react/icons/grip-vertical';
export { default as Lasso } from 'lucide-react/icons/lasso';
export { default as Minimize2 } from 'lucide-react/icons/minimize-2';
export { default as MoreHorizontal } from 'lucide-react/icons/ellipsis';
export { default as PanelBottom } from 'lucide-react/icons/panel-bottom';
export { default as PanelLeft } from 'lucide-react/icons/panel-left';
export { default as PanelRight } from 'lucide-react/icons/panel-right';
export { default as PanelTop } from 'lucide-react/icons/panel-top';
export { default as Pointer } from 'lucide-react/icons/pointer';
export { default as Redo2 } from 'lucide-react/icons/redo-2';
export { default as Trash2 } from 'lucide-react/icons/trash-2';
export { default as Type } from 'lucide-react/icons/type';
export { default as Undo2 } from 'lucide-react/icons/undo-2';
