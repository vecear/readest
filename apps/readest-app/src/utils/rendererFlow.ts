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
 *
 * `spread`, when given, is the spread mode the book lays out in, and it is
 * only written while the flow is paginated. The fixed layout regroups its
 * hidden paginated view and loads that spread and its neighbors on every
 * spread change, scrolled flow included: a Z Fold turned to portrait loaded
 * pages nobody saw, and turning back loaded the landscape spread twice, once
 * under the portrait grouping and again under its own. Left alone while
 * scrolled, the spread is written on leaving scrolled flow, after the flow,
 * and when it did not change the spread frames are shown again as they were.
 */
export const setFixedLayoutFlow = (renderer: FlowTarget, flow: RendererFlow, spread?: string) => {
  if ((renderer.getAttribute('flow') ?? 'paginated') !== flow) {
    const index = renderer.primaryIndex;
    renderer.setAttribute('flow', flow);
    if (flow === 'scrolled' && index >= 0 && renderer.primaryIndex !== index) {
      void renderer.goTo({ index });
    }
  }
  if (flow === 'paginated' && spread && renderer.getAttribute('spread') !== spread) {
    renderer.setAttribute('spread', spread);
  }
};

/**
 * Set a renderer's flow. Fixed-layout books go through `setFixedLayoutFlow`
 * to stay on the page being read and to catch up on a spread change left
 * pending while scrolled; reflowable ones take the attribute as is.
 */
export const setRendererFlow = (
  renderer: FlowTarget,
  flow: RendererFlow,
  isFixedLayout: boolean,
  spread?: string,
) => {
  if (isFixedLayout) setFixedLayoutFlow(renderer, flow, spread);
  else renderer.setAttribute('flow', flow);
};
