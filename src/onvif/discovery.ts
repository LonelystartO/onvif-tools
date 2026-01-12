import * as onvif from 'onvif';
import { DiscoveredDevice } from '../types/onvif';
import { buildXaddrFromCam, getHostFromXaddr, parseScopeInfo } from './helpers';

export async function discoverDevices(timeoutMs = 5000): Promise<DiscoveredDevice[]> {
  const devices = await new Promise<onvif.Cam[]>((resolve, reject) => {
    onvif.Discovery.probe(
      { timeout: timeoutMs, resolve: true },
      (err: Error | null, discovered: onvif.Cam[]) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(discovered ?? []);
      }
    );
  });

  return devices.map((device, index) => {
    const xaddr = buildXaddrFromCam(device);
    const scopes = device.scopes ?? [];
    const parsed = parseScopeInfo(scopes);

    return {
      index: index + 1,
      urn: device.urn,
      name: parsed.name ?? device.name,
      xaddr,
      host: getHostFromXaddr(xaddr) ?? device.hostname,
      manufacturer: parsed.manufacturer,
      model: parsed.model,
      scopes
    };
  });
}
