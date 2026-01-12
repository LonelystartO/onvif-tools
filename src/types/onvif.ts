export interface DiscoveredDevice {
  index: number;
  urn?: string;
  name?: string;
  xaddr: string;
  host?: string;
  manufacturer?: string;
  model?: string;
  scopes?: string[];
}

export interface DeviceInformation {
  manufacturer?: string;
  model?: string;
  firmwareVersion?: string;
  serialNumber?: string;
  hardwareId?: string;
}

export interface ServiceInfo {
  name: string;
  xaddr?: string;
  namespace?: string;
}

export interface ProfileInfo {
  name?: string;
  token?: string;
  videoSource?: unknown;
  videoEncoder?: unknown;
  audioSource?: unknown;
  audioEncoder?: unknown;
  audioEncodings?: string[];
  streamUri?: string;
  raw?: unknown;
}

export interface CapabilitiesInfo {
  raw?: unknown;
  device?: unknown;
  media?: unknown;
  events?: unknown;
  ptz?: unknown;
  imaging?: unknown;
}

export type TwoWaySupport = true | false | 'inconclusive';

export interface TwoWayAudioAnalysis {
  supported: TwoWaySupport;
  reasons: string[];
  relatedProfiles: Array<Pick<ProfileInfo, 'name' | 'token' | 'audioEncodings'>>;
}

export interface RtspProbeResult {
  url: string;
  statusCode?: number;
  statusMessage?: string;
  headers?: Record<string, string>;
  sdp?: string;
  audioDirections?: Array<{ control?: string; direction?: string; payloads: string[] }>;
  backchannel: TwoWaySupport;
  reasons: string[];
  logFile?: string;
}

export interface RtspBackchannelSummary {
  supported: TwoWaySupport;
  reasons: string[];
  probes: RtspProbeResult[];
}

export interface InspectResult {
  target: {
    xaddr: string;
    host?: string;
    name?: string;
  };
  deviceInfo?: DeviceInformation;
  services?: ServiceInfo[];
  profiles?: ProfileInfo[];
  capabilities?: CapabilitiesInfo;
  rtspBackchannel?: RtspBackchannelSummary;
  twoWayAudio?: TwoWayAudioAnalysis;
  warnings?: string[];
}

export interface DiscoverResult {
  devices: DiscoveredDevice[];
}

export interface InspectOptions {
  xaddr: string;
  host?: string;
  username?: string;
  password?: string;
  includeStreamUri?: boolean;
  rtspProbe?: boolean | string;
  rtspLogDir?: string;
}
