import type { Renderer } from '@/types/view';

export type RendererFlow = 'paginated' | 'scrolled';

type FlowTarget = Pick<Renderer, 'primaryIndex' | 'getAttribute' | 'setAttribute' | 'goTo'>;

/**
 * Switch a fixed-layout renderer between paginated and scrolled flow on the
 * page being read. The fixed layout keeps the page offsets of its last scroll
 * strip after leaving scrolled flow, so entering scrolled flow again in the
 * same session measures the new strip, still at offset 0, against them and
 * lands on the first page (a Z Fold turned from landscape to portrait a
 * second time). The page read before the switch is gone back to then, before
 * a spread change after it can report the first page as the location.
 */
export const setFixedLayoutFlow = (renderer: FlowTarget, flow: RendererFlow) => {
  if ((renderer.getAttribute('flow') ?? 'paginated') === flow) return;
  const index = renderer.primaryIndex;
  renderer.setAttribute('flow', flow);
  if (flow === 'scrolled' && index >= 0 && renderer.primaryIndex !== index) {
    void renderer.goTo({ index });
  }
};

/**
 * Set a renderer's flow. Fixed-layout books go through `setFixedLayoutFlow`
 * to stay on the page being read; reflowable ones take the attribute as is.
 */
export const setRendererFlow = (
  renderer: FlowTarget,
  flow: RendererFlow,
  isFixedLayout: boolean,
) => {
  if (isFixedLayout) setFixedLayoutFlow(renderer, flow);
  else renderer.setAttribute('flow', flow);
};
