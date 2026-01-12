import { analyzeTwoWayAudioSupport } from '../onvif/twoWayAudioAnalyzer';
import { getCapabilities } from '../onvif/capabilities';
import { createDevice, getDeviceInformation, getServices } from '../onvif/device';
import { getProfiles } from '../onvif/profiles';
import { addStreamUris } from '../onvif/stream';
import { probeRtspBackchannel, summarizeRtspBackchannel } from '../onvif/rtspProbe';
import { InspectOptions, InspectResult, RtspBackchannelSummary } from '../types/onvif';
import { printInspect } from '../ui/output';
import { join } from 'node:path';

export async function inspectDevice(options: InspectOptions): Promise<InspectResult> {
  const warnings: string[] = [];
  const device = await createDevice(options);

  let deviceInfo;
  try {
    deviceInfo = await getDeviceInformation(device);
  } catch (err) {
    warnings.push(`Failed to fetch device information: ${(err as Error).message}`);
  }

  let services;
  try {
    services = await getServices(device);
  } catch (err) {
    warnings.push(`Failed to fetch services: ${(err as Error).message}`);
  }

  let profiles = [];
  try {
    profiles = await getProfiles(device as unknown as Record<string, unknown>);
  } catch (err) {
    warnings.push(`Failed to fetch profiles: ${(err as Error).message}`);
  }

  if (options.includeStreamUri && profiles.length) {
    const result = await addStreamUris(device as unknown as Record<string, unknown>, profiles);
    profiles = result.profiles;
    warnings.push(...result.warnings);
  }

  let rtspBackchannel: RtspBackchannelSummary | undefined;
  if (options.rtspProbe) {
    const probes = [];
    const logDir = options.rtspLogDir ?? join(process.cwd(), 'logs', 'rtsp');
    const probeUrl = typeof options.rtspProbe === 'string' ? options.rtspProbe : undefined;
    if (probeUrl) {
      try {
          const probe = await probeRtspBackchannel({
            url: probeUrl,
            username: options.username,
            password: options.password,
            logDir
          });
          probes.push(probe);
          if (!probe.statusCode) {
            warnings.push(`RTSP probe failed for ${probe.url}: ${probe.reasons.join('; ')}`);
          }
        } catch (err) {
          warnings.push(`RTSP probe failed: ${(err as Error).message}`);
        }
    } else {
      if (!profiles.length) {
        warnings.push('No profiles available for RTSP probe.');
      }
      for (const profile of profiles) {
        if (!profile.streamUri) {
          warnings.push('Profile stream URI missing; run with --rtsp to fetch via ONVIF.');
          continue;
        }
        try {
          const probe = await probeRtspBackchannel({
            url: profile.streamUri,
            username: options.username,
            password: options.password,
            logDir
          });
          probes.push(probe);
          if (!probe.statusCode) {
            warnings.push(`RTSP probe failed for ${probe.url}: ${probe.reasons.join('; ')}`);
          }
        } catch (err) {
          warnings.push(`RTSP probe failed for ${profile.streamUri}: ${(err as Error).message}`);
        }
      }
    }
    rtspBackchannel = summarizeRtspBackchannel(probes);
  }

  let capabilities;
  try {
    capabilities = await getCapabilities(device as unknown as Record<string, unknown>);
  } catch (err) {
    warnings.push(`Failed to fetch capabilities: ${(err as Error).message}`);
  }

  const twoWayAudio = analyzeTwoWayAudioSupport(profiles, capabilities, rtspBackchannel);

  return {
    target: {
      xaddr: options.xaddr,
      host: options.host
    },
    deviceInfo,
    services,
    profiles,
    capabilities,
    rtspBackchannel,
    twoWayAudio,
    warnings: warnings.length ? warnings : undefined
  };
}

export async function runInspect(
  options: InspectOptions & { json: boolean }
): Promise<void> {
  const result = await inspectDevice(options);
  printInspect(result, { json: options.json });
}
