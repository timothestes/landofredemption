import { ART_SIZE } from './baboonyTimGaze';
import { TONGUE } from './baboonyTimTease';

/** BaboonyTim's tongue, sticking out, laid over FUNNY_FACE. Coloured like the tongue in his drawings. */
export default function BaboonyTimTongue() {
  return (
    <svg
      viewBox={`0 0 ${ART_SIZE} ${ART_SIZE}`}
      aria-hidden
      data-tim-tongue
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <path d={`${TONGUE.outline} Z`} fill="#F4A6A0" />
      <path d={TONGUE.outline} fill="none" stroke="#000" strokeWidth={7} strokeLinecap="round" />
      <path d={TONGUE.groove} stroke="#D9706C" strokeWidth={5} strokeLinecap="round" />
    </svg>
  );
}
