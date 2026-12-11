import { useId } from 'react';
import { ART_SIZE, type Eye } from './baboonyTimGaze';

/**
 * Eyes that move, laid over a drawing of BaboonyTim: each drawn pupil is painted
 * out with white and a new one drawn, both cut to what shows through the glasses.
 * Each pupil sits where a CSS transform on an ancestor puts it: `--tim-gaze-0`
 * for the first eye, `--tim-gaze-1` for the second. With `eased` a pupil glides
 * to a new place; without, it is there at once, as it must be under a mouse.
 */
export default function BaboonyTimEyes({ eyes, eased = false }: { eyes: Eye[]; eased?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      viewBox={`0 0 ${ART_SIZE} ${ART_SIZE}`}
      aria-hidden
      data-tim-eyes
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      {eyes.map(({ pupil, glint, outline }, i) => (
        <g key={i} clipPath={`url(#tim-eye-${id}-${i})`}>
          <clipPath id={`tim-eye-${id}-${i}`}>
            <polygon points={outline} />
          </clipPath>
          <polygon points={outline} fill="#fff" />
          <g style={{ transform: `var(--tim-gaze-${i})`, transition: eased ? 'transform 0.25s ease-out' : undefined }}>
            <ellipse {...pupil} fill="#000" />
            <ellipse {...glint} fill="#fff" />
          </g>
        </g>
      ))}
    </svg>
  );
}
