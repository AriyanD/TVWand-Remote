import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/** Keep the navigator mathematically centred; the left half shares its space with Mute. */
export function DPad() {
  const remote = useRemote();
  const navSize = 'clamp(80px, min(27vw, 12dvh), 108px)';
  const radius = 'calc(clamp(80px, min(27vw, 12dvh), 108px) / 2)';
  const leftArc = {
    maskImage: 'radial-gradient(circle ' + radius + ' at 100% 50%, transparent 99%, #000 100%)',
    WebkitMaskImage: 'radial-gradient(circle ' + radius + ' at 100% 50%, transparent 99%, #000 100%)',
    marginRight: 'calc(0px - ' + radius + ')',
  };
  const rightArc = {
    maskImage: 'radial-gradient(circle ' + radius + ' at 0% 50%, transparent 99%, #000 100%)',
    WebkitMaskImage: 'radial-gradient(circle ' + radius + ' at 0% 50%, transparent 99%, #000 100%)',
    marginLeft: 'calc(0px - ' + radius + ')',
  };
  const rockerButton = '!h-full !w-full !rounded-none !border-0 !bg-transparent text-light-on-surface hover:!bg-light-surface-container-high dark:text-dark-on-surface dark:hover:!bg-dark-surface-container-high';

  return (
    <section
      aria-label="Navigation, volume and channel controls"
      className="grid w-full items-stretch overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container dark:border-dark-outline-variant dark:bg-dark-surface-container"
      style={{ height: navSize, gridTemplateColumns: 'minmax(0,1fr) ' + navSize + ' minmax(0,1fr)' }}
    >
      <div className="grid min-w-0 grid-cols-[clamp(48px,14vw,60px)_minmax(0,1fr)]">
        <div className="flex items-center justify-center">
          <IconButton
            icon="volume_off"
            iconSize={21}
            label="Mute"
            capability="volume"
            onPress={() => remote.action('mute')}
            className="!h-10 !w-10 !max-w-none !rounded-md !border !border-light-outline-variant !bg-light-surface-container-high hover:!bg-light-surface-container-highest dark:!border-dark-outline-variant dark:!bg-dark-surface-container-high dark:hover:!bg-dark-surface-container-highest"
          />
        </div>
        <div className="z-0 grid min-w-0 grid-rows-2 overflow-hidden" style={leftArc}>
          <IconButton icon="volume_up" iconSize={21} label="Volume up" capability="volume" repeat onPress={() => remote.action('volume_up')} className={rockerButton} />
          <IconButton icon="volume_down" iconSize={21} label="Volume down" capability="volume" repeat onPress={() => remote.action('volume_down')} className={rockerButton + ' border-t border-light-outline-variant dark:border-dark-outline-variant'} />
        </div>
      </div>

      <div className="z-10 grid h-full w-full grid-cols-3 grid-rows-3 rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high">
        <IconButton icon="keyboard_arrow_up" iconSize={24} label="Up" repeat capability="dpad" onPress={() => remote.action('up')} className="col-start-2 row-start-1 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
        <IconButton icon="keyboard_arrow_left" iconSize={24} label="Left" repeat capability="dpad" onPress={() => remote.action('left')} className="col-start-1 row-start-2 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
        <IconButton label="OK" capability="dpad" variant="filled" onPress={() => remote.action('ok')} className="col-start-2 row-start-2 !rounded-full">
          <span className="font-label text-label-lg">OK</span>
        </IconButton>
        <IconButton icon="keyboard_arrow_right" iconSize={24} label="Right" repeat capability="dpad" onPress={() => remote.action('right')} className="col-start-3 row-start-2 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
        <IconButton icon="keyboard_arrow_down" iconSize={24} label="Down" repeat capability="dpad" onPress={() => remote.action('down')} className="col-start-2 row-start-3 !rounded-full !border-0 !bg-transparent hover:!bg-light-surface-container-highest dark:hover:!bg-dark-surface-container-highest" />
      </div>

      <div className="z-0 grid min-w-0 grid-rows-2 overflow-hidden" style={rightArc}>
        <IconButton icon="keyboard_arrow_up" iconSize={21} label="Channel up" capability="channel" repeat onPress={() => remote.action('channel_up')} className={rockerButton} />
        <IconButton icon="keyboard_arrow_down" iconSize={21} label="Channel down" capability="channel" repeat onPress={() => remote.action('channel_down')} className={rockerButton + ' border-t border-light-outline-variant dark:border-dark-outline-variant'} />
      </div>
    </section>
  );
}
