import type { CSSProperties } from 'react';

import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/**
 * Layout: [ volume rocker | circular navigator | channel rocker ]
 *
 * Both side rockers fill the available space and are cut to follow the
 * navigator's circular edge. Mute is a small square on the volume seam.
 */
const GAP = 3;
const MUTE = 40;
const HOLE = MUTE + GAP * 2;
const EDGE_R = 6;
const SEAM_R = 5;
const SEAM = 4;
const BAND = HOLE + 2 * EDGE_R;
const HALF_SEAM = SEAM / 2;

const svgUrl = (w: number, h: number, d: string) =>
  \`url("data:image/svg+xml,\${encodeURIComponent(\`<svg xmlns='http://www.w3.org/2000/svg' width='\${w}' height='\${h}'><path fill='#000' fill-rule='evenodd' d='\${d}'/></svg>\`)}")\`;

const NOTCH_TILE = svgUrl(
  HOLE,
  BAND,
  \`M0 0H\${HOLE}V\${BAND}H0z\` +
    \`M0 \${EDGE_R}H\${HOLE - 9}A9 9 0 0 1 \${HOLE} \${EDGE_R + 9}V\${BAND - EDGE_R - 9}A9 9 0 0 1 \${HOLE - 9} \${BAND - EDGE_R}H0z\` +
    \`M0 0V\${EDGE_R}H\${EDGE_R}A\${EDGE_R} \${EDGE_R} 0 0 1 0 0z\` +
    \`M0 \${BAND}V\${BAND - EDGE_R}H\${EDGE_R}A\${EDGE_R} \${EDGE_R} 0 0 0 0 \${BAND}z\`,
);

const SEAM_H = 2 * SEAM_R + SEAM;
const SEAM_TILE = svgUrl(
  SEAM_R,
  SEAM_H,
  \`M0 0H\${SEAM_R}V\${SEAM_H}H0z\` +
    \`M0 0V\${SEAM_R}H\${SEAM_R}A\${SEAM_R} \${SEAM_R} 0 0 1 0 0z\` +
    \`M0 \${SEAM_H}V\${SEAM_H - SEAM_R}H\${SEAM_R}A\${SEAM_R} \${SEAM_R} 0 0 0 0 \${SEAM_H}z\`,
);
const SOLID = 'linear-gradient(#000,#000)';
const maskLayers = {
  image: [NOTCH_TILE, SOLID, SOLID, SEAM_TILE, SOLID, SOLID, SOLID].join(','),
  size: [
    \`\${HOLE}px \${BAND}px\`,
    \`100% calc(50% - \${BAND / 2}px)\`,
    \`100% calc(50% - \${BAND / 2}px)\`,
    \`\${SEAM_R}px \${SEAM_H}px\`,
    \`\${SEAM_R}px calc(50% - \${SEAM_H / 2}px)\`,
    \`\${SEAM_R}px calc(50% - \${SEAM_H / 2}px)\`,
    \`calc(100% - \${HOLE + SEAM_R}px) 100%\`,
  ].join(','),
  position: [
    '0 50%',
    '0 0',
    '0 100%',
    \`\${HOLE}px 50%\`,
    \`\${HOLE}px 0\`,
    \`\${HOLE}px 100%\`,
    '100% 0',
  ].join(','),
};

const notchMask: CSSProperties = {
  maskImage: maskLayers.image,
  WebkitMaskImage: maskLayers.image,
  maskSize: maskLayers.size,
  WebkitMaskSize: maskLayers.size,
  maskPosition: maskLayers.position,
  WebkitMaskPosition: maskLayers.position,
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
};

const OUTLINE_W = HOLE + SEAM_R + 7;
const OUTLINE_TOP =
  \`M0.5 0A\${EDGE_R - 0.5} \${EDGE_R - 0.5} 0 0 0 \${EDGE_R} \${EDGE_R - 0.5}H\${HOLE - 9}A9.5 9.5 0 0 1 \${HOLE + 0.5} \${EDGE_R + 9}\` +
  \`V\${BAND / 2 - HALF_SEAM - SEAM_R}A\${SEAM_R - 0.5} \${SEAM_R - 0.5} 0 0 0 \${HOLE + SEAM_R} \${BAND / 2 - HALF_SEAM - 0.5}H\${OUTLINE_W}\`;
const OUTLINE_BOTTOM =
  \`M0.5 \${BAND}A\${EDGE_R - 0.5} \${EDGE_R - 0.5} 0 0 1 \${EDGE_R} \${BAND - EDGE_R + 0.5}H\${HOLE - 9}A9.5 9.5 0 0 0 \${HOLE + 0.5} \${BAND - EDGE_R - 9}\` +
  \`V\${BAND / 2 + HALF_SEAM + SEAM_R}A\${SEAM_R - 0.5} \${SEAM_R - 0.5} 0 0 1 \${HOLE + SEAM_R} \${BAND / 2 + HALF_SEAM + 0.5}H\${OUTLINE_W}\`;

const SIDE_BUTTON =
  '!h-full !w-full !rounded-md !border !border-light-outline-variant !bg-light-surface-container-high text-light-on-surface hover:!bg-light-surface-container-highest dark:!border-dark-outline-variant dark:!bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:!bg-dark-surface-container-highest';

const ARROW_BUTTON =
  '!rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest';

export function DPad() {
  const remote = useRemote();

  const sectionStyle = {
    '--d': 'clamp(96px, min(34vw, 17dvh), 136px)',
    gridTemplateColumns: 'minmax(0,1fr) var(--d) minmax(0,1fr)',
  } as CSSProperties;

  const cut = (side: 'left' | 'right'): CSSProperties => {
    const mask = \`radial-gradient(circle at \${side === 'left' ? '100%' : '0%'} 50%, transparent calc(var(--d) / 2 + \${GAP}px), #000 calc(var(--d) / 2 + \${GAP + 0.75}px))\`;
    return {
      maskImage: mask,
      WebkitMaskImage: mask,
      [side === 'left' ? 'marginRight' : 'marginLeft']: 'calc(var(--d) / -2)',
    };
  };

  return (
    <section
      aria-label="Navigation, volume and channel controls"
      className="grid w-full items-stretch gap-0 overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container p-1 dark:border-dark-outline-variant dark:bg-dark-surface-container"
      style={sectionStyle}
    >
      <div className="relative min-w-0">
        <div className="h-full" style={cut('left')}>
          <div
            className="grid h-full grid-rows-2 gap-1 [&_button]:pl-[46px] [&_button]:pr-[calc(var(--d)/2)]"
            style={notchMask}
          >
            <IconButton icon="volume_up" iconSize={22} label="Volume up" capability="volume" repeat onPress={() => remote.action('volume_up')} className={SIDE_BUTTON} />
            <IconButton icon="volume_down" iconSize={22} label="Volume down" capability="volume" repeat onPress={() => remote.action('volume_down')} className={SIDE_BUTTON} />
          </div>
        </div>
        <svg
          aria-hidden="true"
          width={OUTLINE_W}
          height={BAND}
          viewBox={\`0 0 \${OUTLINE_W} \${BAND}\`}
          className={'pointer-events-none absolute z-10 fill-none stroke-current text-light-outline-variant dark:text-dark-outline-variant' + (remote.capabilities.volume ? '' : ' opacity-40 grayscale')}
          style={{ left: 0, top: \`calc(50% - \${BAND / 2}px)\` }}
        >
          <path d={OUTLINE_TOP} strokeWidth="1" />
          <path d={OUTLINE_BOTTOM} strokeWidth="1" />
        </svg>
        <div className="absolute top-1/2 z-20 -translate-y-1/2" style={{ left: GAP }}>
          <IconButton
            icon="volume_off"
            iconSize={20}
            label="Mute"
            capability="volume"
            onPress={() => remote.action('mute')}
            className="!h-10 !w-10 !rounded-md !border !border-light-outline-variant !bg-light-surface-container-highest dark:!border-dark-outline-variant dark:!bg-dark-surface-container-highest"
          />
        </div>
      </div>

      <div
        className="z-10 grid grid-cols-3 grid-rows-3 rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high"
        style={{ width: 'var(--d)', height: 'var(--d)' }}
      >
        <IconButton icon="keyboard_arrow_up" iconSize={24} label="Up" repeat capability="dpad" onPress={() => remote.action('up')} className={'col-start-2 row-start-1 ' + ARROW_BUTTON} />
        <IconButton icon="keyboard_arrow_left" iconSize={24} label="Left" repeat capability="dpad" onPress={() => remote.action('left')} className={'col-start-1 row-start-2 ' + ARROW_BUTTON} />
        <IconButton label="OK" capability="dpad" variant="filled" onPress={() => remote.action('ok')} className="col-start-2 row-start-2 !rounded-full">
          <span className="font-label text-label-lg">OK</span>
        </IconButton>
        <IconButton icon="keyboard_arrow_right" iconSize={24} label="Right" repeat capability="dpad" onPress={() => remote.action('right')} className={'col-start-3 row-start-2 ' + ARROW_BUTTON} />
        <IconButton icon="keyboard_arrow_down" iconSize={24} label="Down" repeat capability="dpad" onPress={() => remote.action('down')} className={'col-start-2 row-start-3 ' + ARROW_BUTTON} />
      </div>

      <div className="relative min-w-0">
        <div className="grid h-full grid-rows-2 gap-1 [&_button]:pl-[calc(var(--d)/2)]" style={cut('right')}>
          <IconButton icon="keyboard_arrow_up" iconSize={24} label="Channel up" capability="channel" repeat onPress={() => remote.action('channel_up')} className={SIDE_BUTTON} />
          <IconButton icon="keyboard_arrow_down" iconSize={24} label="Channel down" capability="channel" repeat onPress={() => remote.action('channel_down')} className={SIDE_BUTTON} />
        </div>
      </div>
    </section>
  );
}
