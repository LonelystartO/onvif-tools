import * as onvif from 'onvif';
import { DeviceInformation, InspectOptions, ServiceInfo } from '../types/onvif';
import { callDeviceMethod, parseXaddr } from './helpers';

export async function createDevice(options: InspectOptions): Promise<onvif.Cam> {
  const parsed = parseXaddr(options.xaddr);
  if (!parsed) {
    throw new Error(`Invalid XAddr URL: ${options.xaddr}`);
  }

  const device = new onvif.Cam({
    hostname: parsed.hostname,
    port: parsed.port,
    path: parsed.path,
    username: options.username,
    password: options.password,
    useSecure: parsed.useSecure,
    autoconnect: false
  });

  try {
    await callDeviceMethod(device as unknown as Record<string, unknown>, 'connect');
  } catch (err) {
    const message = (err as Error).message;
    throw new Error(`Failed to connect to device (network/auth issue?): ${message}`);
  }
  return device;
}

export async function getDeviceInformation(
  device: onvif.Cam
): Promise<DeviceInformation | undefined> {
  const info = await callDeviceMethod<DeviceInformation>(
    device as unknown as Record<string, unknown>,
    'getDeviceInformation'
  );

  if (!info) {
    return undefined;
  }

  return {
    manufacturer: info.manufacturer ?? (info as any).Manufacturer,
    model: info.model ?? (info as any).Model,
    firmwareVersion:
      info.firmwareVersion ?? (info as any).FirmwareVersion ?? (info as any).firmware,
    serialNumber: info.serialNumber ?? (info as any).SerialNumber,
    hardwareId: info.hardwareId ?? (info as any).HardwareId
  };
}

export async function getServices(
  device: onvif.Cam
): Promise<ServiceInfo[] | undefined> {
  const services = await callDeviceMethod<any>(
    device as unknown as Record<string, unknown>,
    'getServices',
    [true]
  );

  const list =
    (services?.service ?? services?.services ?? services) ?? device.services ?? [];

  if (!Array.isArray(list)) {
    return undefined;
  }

  return list.map((service) => ({
    name: service?.name ?? service?.Namespace ?? service?.namespace ?? 'unknown',
    xaddr: service?.xaddr ?? service?.XAddr ?? service?.xAddr,
    namespace: service?.namespace ?? service?.Namespace
  }));
}
