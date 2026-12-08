export interface AndroidTvDevice {
  name: string;
  host: string;
  port: number;
  id: string;
}

export interface AndroidTvDiscoveryPlugin {
  discover(options?: { timeoutMs?: number }): Promise<{ devices: AndroidTvDevice[] }>;
}
