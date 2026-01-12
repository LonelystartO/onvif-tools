import { ProfileInfo } from '../types/onvif';
import { callDeviceMethod } from './helpers';

function extractStreamUri(result: any): string | undefined {
  if (!result) {
    return undefined;
  }
  if (typeof result === 'string') {
    return result;
  }
  return (
    result.uri ??
    result.Uri ??
    result.mediaUri?.uri ??
    result.mediaUri?.Uri ??
    result.MediaUri?.uri ??
    result.MediaUri?.Uri
  );
}

export async function addStreamUris(
  device: Record<string, unknown>,
  profiles: ProfileInfo[]
): Promise<{ profiles: ProfileInfo[]; warnings: string[] }> {
  const warnings: string[] = [];
  const updated = [...profiles];

  for (const profile of updated) {
    if (!profile.token) {
      warnings.push('Profile token missing; cannot fetch RTSP URI.');
      continue;
    }

    try {
      const result = await callDeviceMethod<any>(device, 'getStreamUri', [
        {
          protocol: 'RTSP',
          stream: 'RTP-Unicast',
          profileToken: profile.token
        }
      ]);
      profile.streamUri = extractStreamUri(result);
      if (!profile.streamUri) {
        warnings.push(`No RTSP URI returned for profile ${profile.token}.`);
      }
    } catch (err) {
      warnings.push(
        `Failed to fetch RTSP URI for profile ${profile.token}: ${(err as Error).message}`
      );
    }
  }

  return { profiles: updated, warnings };
}
