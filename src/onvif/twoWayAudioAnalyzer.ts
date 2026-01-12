import {
  CapabilitiesInfo,
  ProfileInfo,
  RtspBackchannelSummary,
  TwoWayAudioAnalysis
} from '../types/onvif';
import { findDeepKeys } from './helpers';

// Two-way audio usually requires both audio capture and playback/backchannel support.

const AUDIO_KEYS = [
  'AudioSource',
  'AudioSources',
  'AudioEncoder',
  'AudioEncoders',
  'AudioOutput',
  'AudioOutputs',
  'AudioDecoder',
  'AudioDecoders'
];

export function analyzeTwoWayAudioSupport(
  profiles: ProfileInfo[] | undefined,
  capabilities: CapabilitiesInfo | undefined,
  rtspBackchannel?: RtspBackchannelSummary
): TwoWayAudioAnalysis {
  const relatedProfiles = (profiles ?? []).filter(
    (profile) => profile.audioSource || profile.audioEncoder
  );

  const audioSourcePresent = relatedProfiles.some((profile) => Boolean(profile.audioSource));
  const audioEncoderPresent = relatedProfiles.some((profile) => Boolean(profile.audioEncoder));

  const capHits = findDeepKeys(capabilities?.raw, AUDIO_KEYS);
  const audioOutputCap = capHits.some((key) => key.toLowerCase().includes('audiooutput'));
  const audioDecoderCap = capHits.some((key) => key.toLowerCase().includes('audiodecoder'));
  const audioSourceCap = capHits.some((key) => key.toLowerCase().includes('audiosource'));
  const audioEncoderCap = capHits.some((key) => key.toLowerCase().includes('audioencoder'));

  const mediaCaps = capabilities?.media as Record<string, unknown> | undefined;
  const mediaAudioCap = Boolean(
    mediaCaps?.Audio || mediaCaps?.audio || mediaCaps?.AudioEncoder || mediaCaps?.AudioDecoder
  );

  const reasons: string[] = [];
  reasons.push('Decision is based on RTSP backchannel (DESCRIBE + SDP) only.');

  if (rtspBackchannel) {
    if (rtspBackchannel.supported === true) {
      reasons.unshift('RTSP SDP confirms backchannel support.');
    } else if (rtspBackchannel.supported === false) {
      reasons.unshift('RTSP SDP indicates backchannel not supported.');
    } else {
      reasons.unshift('RTSP SDP did not conclusively confirm backchannel.');
    }
  } else {
    reasons.unshift('RTSP backchannel probe not executed; result is inconclusive.');
  }

  if (audioSourcePresent) {
    reasons.push('Profiles include AudioSourceConfiguration (capability hint only).');
  }
  if (audioEncoderPresent) {
    reasons.push('Profiles include AudioEncoderConfiguration (capability hint only).');
  }
  if (audioSourceCap) {
    reasons.push('Capabilities list AudioSource (capability hint only).');
  }
  if (audioEncoderCap) {
    reasons.push('Capabilities list AudioEncoder (capability hint only).');
  }
  if (audioOutputCap) {
    reasons.push('Capabilities list AudioOutput (capability hint only).');
  }
  if (audioDecoderCap) {
    reasons.push('Capabilities list AudioDecoder (capability hint only).');
  }
  if (mediaAudioCap) {
    reasons.push('Media capabilities mention audio support (capability hint only).');
  }
  if (!audioSourcePresent && !audioEncoderPresent && !audioOutputCap && !audioDecoderCap && !mediaAudioCap) {
    reasons.push('No audio-related capability hints found in profiles or capabilities.');
  }

  const supported: TwoWayAudioAnalysis['supported'] = rtspBackchannel?.supported ?? 'inconclusive';

  return {
    supported,
    reasons,
    relatedProfiles: relatedProfiles.map((profile) => ({
      name: profile.name,
      token: profile.token,
      audioEncodings: profile.audioEncodings
    }))
  };
}
