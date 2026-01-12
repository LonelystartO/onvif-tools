import { CapabilitiesInfo } from '../types/onvif';
import { callDeviceMethod } from './helpers';

// Capabilities report which ONVIF services/features the device claims to support.

export async function getCapabilities(
  device: Record<string, unknown>
): Promise<CapabilitiesInfo | undefined> {
  const capabilities =
    (await callDeviceMethod<any>(device, 'getCapabilities')) ??
    (await callDeviceMethod<any>(device, 'getCapability'));

  if (!capabilities) {
    return undefined;
  }

  return {
    raw: capabilities,
    device: capabilities?.device ?? capabilities?.Device,
    media: capabilities?.media ?? capabilities?.Media,
    events: capabilities?.events ?? capabilities?.Events,
    ptz: capabilities?.ptz ?? capabilities?.PTZ,
    imaging: capabilities?.imaging ?? capabilities?.Imaging
  };
}
