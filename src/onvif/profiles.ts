import { ProfileInfo } from '../types/onvif';
import { callDeviceMethod, toArray } from './helpers';

// ONVIF Profiles describe a complete media pipeline (video/audio source + encoder configs).

function readToken(profile: any): string | undefined {
  return profile?.token ?? profile?.Token ?? profile?.$.token ?? profile?.$?.token;
}

function readName(profile: any): string | undefined {
  return profile?.name ?? profile?.Name;
}

function readConfig(profile: any, keys: string[]): unknown {
  for (const key of keys) {
    if (profile?.[key]) {
      return profile[key];
    }
  }
  return undefined;
}

function extractAudioEncodings(audioEncoder: any): string[] | undefined {
  if (!audioEncoder) {
    return undefined;
  }

  const enc = audioEncoder?.encoding ?? audioEncoder?.Encoding ?? audioEncoder?.codec;
  if (enc) {
    return [String(enc)];
  }

  const options = toArray(audioEncoder?.options ?? audioEncoder?.Options ?? audioEncoder?.Option);
  const encodings = options
    .map((option) => option?.encoding ?? option?.Encoding)
    .filter(Boolean)
    .map((value) => String(value));

  return encodings.length ? encodings : undefined;
}

export async function getProfiles(device: Record<string, unknown>): Promise<ProfileInfo[]> {
  const raw = await callDeviceMethod<any>(device, 'getProfiles');
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.profiles)
      ? raw.profiles
      : Array.isArray(raw?.Profiles)
        ? raw.Profiles
        : [];

  return list.map((profile: any) => {
    const audioEncoder = readConfig(profile, [
      'audioEncoderConfiguration',
      'AudioEncoderConfiguration',
      'AudioEncoder'
    ]);

    return {
      name: readName(profile),
      token: readToken(profile),
      videoSource: readConfig(profile, [
        'videoSourceConfiguration',
        'VideoSourceConfiguration'
      ]),
      videoEncoder: readConfig(profile, [
        'videoEncoderConfiguration',
        'VideoEncoderConfiguration'
      ]),
      audioSource: readConfig(profile, [
        'audioSourceConfiguration',
        'AudioSourceConfiguration'
      ]),
      audioEncoder,
      audioEncodings: extractAudioEncodings(audioEncoder),
      raw: profile
    };
  });
}
