// Stands in for Blackbook's key-based Desmos frame: uses the copy zeroBloat already has, in its own plain look.
import type { CalculatorEngine } from '../src/types/testRoom';
import { host } from './host';

interface Calc { getState?(): unknown; setState?(s: unknown): void; resize(): void; destroy(): void }
interface DesmosApi { GraphingCalculator(el: HTMLElement, o?: object): Calc; ScientificCalculator(el: HTMLElement, o?: object): Calc }
const api = () => (window as unknown as { Desmos?: DesmosApi }).Desmos;

export function createDesmosEngine(): CalculatorEngine {
  return {
    name: 'Desmos',
    async mount(el, mode, saved) {
      if (!api()) {
        const src = await host().desmos();
        if (src) { const s = document.createElement('script'); s.textContent = src; document.head.appendChild(s); }
      }
      const D = api();
      const box = document.createElement('div');
      box.style.cssText = 'width:100%;height:100%';
      el.appendChild(box);
      if (!D) {
        const own = host().calculator(box, mode, saved);
        return { getState: () => (own.getState() ?? null) as never, resize: () => own.resize(), destroy: () => { own.destroy(); box.remove(); } };
      }
      const calc = mode === 'graphing' ? D.GraphingCalculator(box, { border: false }) : D.ScientificCalculator(box, { border: false });
      if (saved !== null) try { calc.setState?.(saved); } catch { /* an old state is not worth failing over */ }
      return { getState: () => (calc.getState?.() ?? null) as never, resize: () => calc.resize(), destroy: () => { calc.destroy(); box.remove(); } };
    },
  };
}
