import { Haptics, ImpactStyle } from '@capacitor/haptics';

/** Light tap feedback on every key press. Silently ignored where unsupported. */
export function tap(): void {
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
}
