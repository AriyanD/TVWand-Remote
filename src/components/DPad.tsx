import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/** Full-bleed control field: each side rocker is cut by the centre circle's matching arc. */
export function DPad() {
  const remote = useRemote();
  const padSize = 'clamp(112px, 34vw, 144px)';
  const leftArc = {
    maskImage: `radial-gradient(circle at 100% 50%, transparent 0 calc(${padSize} / 2 - 1px), #000 calc(${padSize} / 2))`,
    WebkitMaskImage: `radial-gradient(circle at 100% 50%, transparent 0 calc(${padSize} / 2 - 1px), #000 calc(${padSize} / 2))`,
  };
  const rightArc = {
    maskImage: `radial-gradient(circle at 0% 50%, transparent 0 calc(${padSize} / 2 - 1px), #000 calc(${padSize} / 2))`,
    WebkitMaskImage: `radial-gradient(circle at 0% 50%, transparent 0 calc(${padSize} / 2 - 1px), #000 calc(${padSize} / 2))`,
  };
  const rockerButton = '!h-full !w-full !rounded-none !border-0 !bg-transparent text-light-on-surface hover:!bg-light-surface-container-high dark:text-dark-on-surface dark:hover:!bg-dark-surface-container-high';

  return (
    <section
      aria-label="Navigation, volume and channel controls"
      className="grid h-[clamp(112px,34vw,144px)] w-full grid-cols-[clamp(112px,34vw,144px)_minmax(0,1fr)_clamp(112px,34vw,144px)_minmax(0,1fr)] items-stretch overflow-visible rounded-lg border border-light-outline-variant bg-light-surface-container dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <IconButton
        icon="volume_off"
        iconSize={24}
        label="Mute"
        capability="volume"
        onPress={() => remote.action('mute')}
        className="!h-full !w-full !max-w-none !rounded-none !border-0 !bg-transparent hover:!bg-light-surface-container-high dark:hover:!bg-dark-surface-container-high"
      />

      <div className="-mr-[calc(clamp(112px,34vw,144px)/2)] z-0 grid min-w-0 grid-rows-2 overflow-hidden" style={leftArc}>
        <IconButton icon="volume_up" iconSize={22} label="Volume up" capability="volume" repeat onPress={() => remote.action('volume_up')} className={rockerButton} />
        <IconButton icon="volume_down" iconSize={22} label="Volume down" capability="volume" repeat onPress={() => remote.action('volume_down')} className={rockerButton + ' border-t border-light-outline-variant dark:border-dark-outline-variant'} />
      </div>

      <div className="z-10 grid aspect-square h-full w-full grid-cols-3 grid-rows-3 justify-self-center rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high">
        <IconButton icon="keyboard_arrow_up" iconSize={26} label="Up" repeat capability="dpad" onPress={() => remote.action('up')} className="col-start-2 row-start-1 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
        <IconButton icon="keyboard_arrow_left" iconSize={26} label="Left" repeat capability="dpad" onPress={() => remote.action('left')} className="col-start-1 row-start-2 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
        <IconButton label="OK" capability="dpad" variant="filled" onPress={() => remote.action('ok')} className="col-start-2 row-start-2 !rounded-full">
          <span className="font-label text-label-lg">OK</span>
        </IconButton>
        <IconButton icon="keyboard_arrow_right" iconSize={26} label="Right" repeat capability="dpad" onPress={() => remote.action('right')} className="col-start-3 row-start-2 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
        <IconButton icon="keyboard_arrow_down" iconSize={26} label="Down" repeat capability="dpad" onPress={() => remote.action('down')} className="col-start-2 row-start-3 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
      </div>

      <div className="-ml-[calc(clamp(112px,34vw,144px)/2)] z-0 grid min-w-0 grid-rows-2 overflow-hidden" style={rightArc}>
        <IconButton icon="keyboard_arrow_up" iconSize={22} label="Channel up" capability="channel" repeat onPress={() => remote.action('channel_up')} className={rockerButton} />
        <IconButton icon="keyboard_arrow_down" iconSize={22} label="Channel down" capability="channel" repeat onPress={() => remote.action('channel_down')} className={rockerButton + ' border-t border-light-outline-variant dark:border-dark-outline-variant'} />
      </div>
    </section>
  );
}
