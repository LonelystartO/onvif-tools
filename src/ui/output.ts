import { CapabilitiesInfo, DiscoveredDevice, InspectResult, ProfileInfo } from '../types/onvif';

interface OutputOptions {
  json: boolean;
}

function getTextStream(options: OutputOptions) {
  return options.json ? process.stderr : process.stdout;
}

function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return 'N/A';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function summarizeConfig(config: any, keys: string[]): string {
  if (!config || typeof config !== 'object') {
    return 'N/A';
  }

  const resolved: string[] = [];
  for (const key of keys) {
    const value = config?.[key] ?? config?.[key.charAt(0).toUpperCase() + key.slice(1)];
    if (value !== undefined) {
      resolved.push(`${key}: ${formatValue(value)}`);
    }
  }

  if (!resolved.length) {
    return 'Available';
  }

  return resolved.join(', ');
}

function summarizeProfile(profile: ProfileInfo, index: number): string[] {
  const lines: string[] = [];
  const header = `#${index + 1} ${profile.name ?? 'Profile'}${
    profile.token ? ` (token: ${profile.token})` : ''
  }`;
  lines.push(header);

  lines.push(
    `  VideoSource: ${summarizeConfig(profile.videoSource, [
      'name',
      'token',
      'sourceToken'
    ])}`
  );
  lines.push(
    `  VideoEncoder: ${summarizeConfig(profile.videoEncoder, [
      'name',
      'token',
      'encoding',
      'resolution',
      'quality',
      'bitrate'
    ])}`
  );
  lines.push(
    `  AudioSource: ${summarizeConfig(profile.audioSource, [
      'name',
      'token',
      'sourceToken'
    ])}`
  );
  lines.push(
    `  AudioEncoder: ${summarizeConfig(profile.audioEncoder, [
      'name',
      'token',
      'encoding',
      'bitrate',
      'sampleRate',
      'channels'
    ])}`
  );

  if (profile.streamUri) {
    lines.push(`  StreamUri: ${profile.streamUri}`);
  }

  if (profile.audioEncodings?.length) {
    lines.push(`  AudioEncodings: ${profile.audioEncodings.join(', ')}`);
  }

  return lines;
}

function summarizeCapabilities(capabilities: CapabilitiesInfo | undefined): string[] {
  if (!capabilities) {
    return ['Capabilities: N/A'];
  }

  const lines = ['Capabilities:'];
  lines.push(`  Device: ${capabilities.device ? 'available' : 'N/A'}`);
  lines.push(`  Media: ${capabilities.media ? 'available' : 'N/A'}`);
  lines.push(`  Events: ${capabilities.events ? 'available' : 'N/A'}`);
  lines.push(`  PTZ: ${capabilities.ptz ? 'available' : 'N/A'}`);
  lines.push(`  Imaging: ${capabilities.imaging ? 'available' : 'N/A'}`);
  return lines;
}

function collectAudioEncodings(profiles: ProfileInfo[] | undefined): string[] {
  const encodings = new Set<string>();
  (profiles ?? []).forEach((profile) => {
    profile.audioEncodings?.forEach((encoding) => encodings.add(encoding));
  });
  return Array.from(encodings);
}

function formatTwoWayStatus(supported: InspectResult['twoWayAudio']): string {
  if (!supported) {
    return 'Inconclusive';
  }
  if (supported.supported === true) {
    return 'Supported';
  }
  if (supported.supported === false) {
    return 'Not Supported';
  }
  return 'Inconclusive';
}

function formatBackchannelStatus(backchannel: InspectResult['rtspBackchannel']): string {
  if (!backchannel) {
    return 'Inconclusive';
  }
  if (backchannel.supported === true) {
    return 'Supported';
  }
  if (backchannel.supported === false) {
    return 'Not Supported';
  }
  return 'Inconclusive';
}

export function printDiscovery(devices: DiscoveredDevice[], options: OutputOptions): void {
  const stream = getTextStream(options);
  stream.write(`Discovered devices: ${devices.length}\n`);
  devices.forEach((device) => {
    const displayName = device.name ?? device.model ?? 'Unknown';
    const makerModel = [device.manufacturer, device.model].filter(Boolean).join(' / ');
    stream.write(
      `  ${device.index}) ${displayName} - ${device.host ?? 'unknown host'}\n`
    );
    stream.write(`     XAddr: ${device.xaddr || 'N/A'}\n`);
    stream.write(`     Manufacturer/Model: ${makerModel || 'N/A'}\n`);
  });
}

export function printInspect(result: InspectResult, options: OutputOptions): void {
  if (options.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  const stream = getTextStream(options);

  stream.write('Device Information:\n');
  stream.write(`  XAddr: ${result.target.xaddr}\n`);
  stream.write(`  Host: ${result.target.host ?? 'N/A'}\n`);
  if (result.target.name) {
    stream.write(`  Name: ${result.target.name}\n`);
  }
  if (result.deviceInfo) {
    stream.write(`  Manufacturer: ${result.deviceInfo.manufacturer ?? 'N/A'}\n`);
    stream.write(`  Model: ${result.deviceInfo.model ?? 'N/A'}\n`);
    stream.write(`  Firmware: ${result.deviceInfo.firmwareVersion ?? 'N/A'}\n`);
    stream.write(`  Serial: ${result.deviceInfo.serialNumber ?? 'N/A'}\n`);
    stream.write(`  Hardware ID: ${result.deviceInfo.hardwareId ?? 'N/A'}\n`);
  }

  if (result.services?.length) {
    stream.write('\nServices:\n');
    result.services.forEach((service) => {
      stream.write(
        `  - ${service.name}${service.xaddr ? `: ${service.xaddr}` : ''}\n`
      );
    });
  }

  stream.write('\nProfiles:\n');
  if (result.profiles?.length) {
    result.profiles.forEach((profile, index) => {
      summarizeProfile(profile, index).forEach((line) => stream.write(`${line}\n`));
    });
  } else {
    stream.write('  N/A\n');
  }

  const audioEncodings = collectAudioEncodings(result.profiles);
  if (audioEncodings.length) {
    stream.write(`  Audio Codecs: ${audioEncodings.join(', ')}\n`);
  }

  stream.write('\n');
  summarizeCapabilities(result.capabilities).forEach((line) => stream.write(`${line}\n`));

  if (result.rtspBackchannel) {
    stream.write('\nRTSP Backchannel:\n');
    stream.write(`  Status: ${formatBackchannelStatus(result.rtspBackchannel)}\n`);
    stream.write('  Basis: RTSP DESCRIBE + SDP (Require backchannel)\n');
    result.rtspBackchannel.reasons.forEach((reason) => {
      stream.write(`  - ${reason}\n`);
    });
    result.rtspBackchannel.probes.forEach((probe) => {
      if (probe.logFile) {
        stream.write(`  Log: ${probe.logFile}\n`);
      }
    });
  }

  stream.write('\nTwo-way Audio:\n');
  stream.write(`  Status: ${formatTwoWayStatus(result.twoWayAudio)}\n`);
  stream.write('  Basis: RTSP Backchannel probe only\n');
  if (result.twoWayAudio) {
    stream.write('  Reasons:\n');
    result.twoWayAudio.reasons.forEach((reason) => {
      stream.write(`    - ${reason}\n`);
    });
    if (result.twoWayAudio.relatedProfiles.length) {
      stream.write('  Related Profiles:\n');
      result.twoWayAudio.relatedProfiles.forEach((profile) => {
        const label = profile.name ?? profile.token ?? 'Profile';
        const encodings = profile.audioEncodings?.length
          ? ` (encodings: ${profile.audioEncodings.join(', ')})`
          : '';
        stream.write(`    - ${label}${encodings}\n`);
      });
    }
  }

  if (result.warnings?.length) {
    stream.write('\nWarnings:\n');
    result.warnings.forEach((warning) => {
      stream.write(`  - ${warning}\n`);
    });
  }
}
