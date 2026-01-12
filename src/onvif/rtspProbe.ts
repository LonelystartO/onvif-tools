import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import { URL } from 'node:url';
import { RtspBackchannelSummary, RtspProbeResult, TwoWaySupport } from '../types/onvif';

export interface RtspProbeOptions {
  url: string;
  username?: string;
  password?: string;
  logDir?: string;
  timeoutMs?: number;
}

interface RtspResponse {
  statusCode: number;
  statusMessage: string;
  headers: Record<string, string>;
  body: string;
  raw: string;
}

interface AuthChallenge {
  scheme: 'Basic' | 'Digest';
  params: Record<string, string>;
}

function parseHeaders(headerLines: string[]): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of headerLines) {
    const idx = line.indexOf(':');
    if (idx === -1) {
      continue;
    }
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    headers[key.toLowerCase()] = value;
  }
  return headers;
}

function parseRtspResponse(data: string): RtspResponse | null {
  const separator = '\r\n\r\n';
  const headerEnd = data.indexOf(separator);
  if (headerEnd === -1) {
    return null;
  }
  const headerText = data.slice(0, headerEnd);
  const body = data.slice(headerEnd + separator.length);
  const lines = headerText.split(/\r\n/);
  const statusLine = lines.shift();
  if (!statusLine) {
    return null;
  }
  const match = statusLine.match(/^RTSP\/(\d+\.\d+)\s+(\d+)\s+(.*)$/i);
  if (!match) {
    return null;
  }
  const statusCode = Number(match[2]);
  const statusMessage = match[3] ?? '';
  const headers = parseHeaders(lines);
  return {
    statusCode,
    statusMessage,
    headers,
    body,
    raw: data
  };
}

function parseAuthChallenges(header: string | undefined): AuthChallenge[] {
  if (!header) {
    return [];
  }
  const trimmed = header.trim();
  const schemeMatch = trimmed.match(/^(Basic|Digest)\s+/i);
  if (!schemeMatch) {
    return [];
  }
  const scheme = schemeMatch[1].toLowerCase() === 'basic' ? 'Basic' : 'Digest';
  const paramsText = trimmed.slice(schemeMatch[0].length).trim();
  const params: Record<string, string> = {};
  const regex = /(\w+)=("[^"]*"|[^,]*)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(paramsText))) {
    const key = match[1];
    const value = match[2].replace(/^"|"$/g, '');
    params[key] = value;
  }

  return [{ scheme, params }];
}

function md5(value: string): string {
  return createHash('md5').update(value).digest('hex');
}

function buildDigestAuth(options: {
  username: string;
  password: string;
  method: string;
  uri: string;
  challenge: AuthChallenge;
  nc: string;
  cnonce: string;
}): string {
  const { username, password, method, uri, challenge, nc, cnonce } = options;
  const realm = challenge.params.realm ?? '';
  const nonce = challenge.params.nonce ?? '';
  const qop = challenge.params.qop?.split(',')[0]?.trim();
  const algorithm = challenge.params.algorithm ?? 'MD5';
  const opaque = challenge.params.opaque;

  const ha1 = md5(`${username}:${realm}:${password}`);
  const ha2 = md5(`${method}:${uri}`);
  let response = '';
  if (qop) {
    response = md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);
  } else {
    response = md5(`${ha1}:${nonce}:${ha2}`);
  }

  const params: string[] = [
    `username="${username}"`,
    `realm="${realm}"`,
    `nonce="${nonce}"`,
    `uri="${uri}"`,
    `response="${response}"`
  ];

  if (opaque) {
    params.push(`opaque="${opaque}"`);
  }
  if (algorithm) {
    params.push(`algorithm=${algorithm}`);
  }
  if (qop) {
    params.push(`qop=${qop}`);
    params.push(`nc=${nc}`);
    params.push(`cnonce="${cnonce}"`);
  }

  return `Digest ${params.join(', ')}`;
}

function buildBasicAuth(username: string, password: string): string {
  const token = Buffer.from(`${username}:${password}`, 'utf8').toString('base64');
  return `Basic ${token}`;
}

async function ensureLogFile(logDir: string | undefined): Promise<string | undefined> {
  if (!logDir) {
    return undefined;
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const random = randomBytes(3).toString('hex');
  const filePath = join(logDir, `rtsp-${timestamp}-${random}.log`);
  await fs.mkdir(dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `RTSP Backchannel Probe Log\nGenerated: ${new Date().toISOString()}\n\n`);
  return filePath;
}

async function appendLog(logFile: string | undefined, content: string): Promise<void> {
  if (!logFile) {
    return;
  }
  await fs.appendFile(logFile, content);
}

function createSocket(url: URL, timeoutMs: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const port = Number(url.port || (url.protocol === 'rtsps:' ? 322 : 554));
    const host = url.hostname;

    const onError = (err: Error) => reject(err);
    const socket = url.protocol === 'rtsps:'
      ? tls.connect({ host, port }, () => resolve(socket))
      : net.connect({ host, port }, () => resolve(socket));

    socket.once('error', onError);
    socket.setTimeout(timeoutMs, () => {
      socket.destroy(new Error('RTSP socket timeout'));
    });
  });
}

async function sendRtspRequest(options: {
  url: URL;
  method: string;
  cseq: number;
  authorization?: string;
  logFile?: string;
  timeoutMs: number;
}): Promise<RtspResponse> {
  const socket = await createSocket(options.url, options.timeoutMs);
  const hostHeader = options.url.hostname + (options.url.port ? `:${options.url.port}` : '');
  const requestTarget = `${options.url.pathname || '/'}${options.url.search || ''}`;
  const requestLines = [
    `${options.method} ${requestTarget} RTSP/1.0`,
    `CSeq: ${options.cseq}`,
    `Host: ${hostHeader}`,
    'User-Agent: onvif-cli',
    'Require: www.onvif.org/ver20/backchannel',
    'Accept: application/sdp',
    'Connection: close'
  ];
  if (options.authorization) {
    requestLines.push(`Authorization: ${options.authorization}`);
  }
  const requestText = `${requestLines.join('\r\n')}\r\n\r\n`;
  const logLines = requestLines.map((line) =>
    line.toLowerCase().startsWith('authorization:') ? 'Authorization: <redacted>' : line
  );
  const logText = `${logLines.join('\r\n')}\r\n\r\n`;

  await appendLog(options.logFile, `----- REQUEST ${options.cseq} -----\n${logText}\n`);

  const response = await new Promise<RtspResponse>((resolve, reject) => {
    let buffer = '';
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const parsed = parseRtspResponse(buffer);
      if (!parsed) {
        return;
      }
      const contentLengthHeader = parsed.headers['content-length'];
      const contentLength = contentLengthHeader ? Number(contentLengthHeader) : undefined;
      const separator = '\r\n\r\n';
      const headerEnd = buffer.indexOf(separator);
      if (headerEnd === -1) {
        return;
      }
      if (contentLength === undefined) {
        return;
      }
      const totalLength = headerEnd + separator.length + contentLength;
      if (buffer.length >= totalLength) {
        socket.removeAllListeners('data');
        socket.end();
        resolve(parsed);
      }
    };

    socket.on('data', onData);
    socket.on('error', (err) => {
      reject(err);
    });
    socket.on('close', () => {
      const parsed = parseRtspResponse(buffer);
      if (parsed) {
        resolve(parsed);
      } else {
        reject(new Error('RTSP response parse failed'));
      }
    });

    socket.write(requestText);
  });

  await appendLog(
    options.logFile,
    `----- RESPONSE ${options.cseq} -----\n${response.raw}\n\n`
  );

  return response;
}

function extractSdpLines(sdp: string): {
  audio: Array<{ control?: string; direction?: string; payloads: string[] }>;
} {
  const lines = sdp.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const audio: Array<{ control?: string; direction?: string; payloads: string[] }> = [];
  let current: { type: string; control?: string; direction?: string; payloads: string[] } | null = null;

  const commit = () => {
    if (current && current.type === 'audio') {
      audio.push({
        control: current.control,
        direction: current.direction,
        payloads: current.payloads
      });
    }
  };

  for (const line of lines) {
    if (line.startsWith('m=')) {
      commit();
      const parts = line.slice(2).split(' ');
      current = {
        type: parts[0],
        payloads: parts.slice(3)
      };
      continue;
    }

    if (line.startsWith('a=')) {
      const value = line.slice(2);
      if (value === 'sendonly' || value === 'recvonly' || value === 'sendrecv' || value === 'inactive') {
        if (current) {
          current.direction = value;
        }
      }
      if (value.startsWith('control:') && current) {
        current.control = value.slice('control:'.length);
      }
    }
  }
  commit();

  return { audio };
}

function analyzeBackchannel(sdp: string | undefined): {
  supported: TwoWaySupport;
  reasons: string[];
  audioDirections?: Array<{ control?: string; direction?: string; payloads: string[] }>;
} {
  if (!sdp) {
    return {
      supported: 'inconclusive',
      reasons: ['No SDP body returned by RTSP DESCRIBE.']
    };
  }

  const { audio } = extractSdpLines(sdp);
  if (!audio.length) {
    return {
      supported: false,
      reasons: ['SDP has no audio media sections; backchannel not indicated for this URL.'],
      audioDirections: []
    };
  }

  let hasSendOnly = false;
  let hasSendRecv = false;
  const reasons: string[] = [];

  for (const media of audio) {
    const direction = media.direction;
    if (!direction) {
      reasons.push('Audio media has no direction attribute; cannot confirm backchannel.');
      continue;
    }
    if (direction === 'sendonly') {
      hasSendOnly = true;
      reasons.push('Audio direction sendonly indicates backchannel support.');
    }
    if (direction === 'sendrecv') {
      hasSendRecv = true;
      reasons.push('Audio direction sendrecv indicates backchannel support.');
    }
    if (direction === 'recvonly') {
      reasons.push('Audio direction recvonly does not confirm backchannel support.');
    }
  }

  let supported: TwoWaySupport = 'inconclusive';
  if (hasSendOnly || hasSendRecv) {
    supported = true;
  }

  return {
    supported,
    reasons,
    audioDirections: audio
  };
}

export async function probeRtspBackchannel(
  options: RtspProbeOptions
): Promise<RtspProbeResult> {
  const url = new URL(options.url);
  const timeoutMs = options.timeoutMs ?? 8000;
  const logFile = await ensureLogFile(options.logDir);
  if (logFile) {
    await appendLog(logFile, `Target: ${options.url}\n\n`);
  }

  const username = options.username || url.username || undefined;
  const password = options.password || url.password || undefined;

  if (url.username || url.password) {
    url.username = '';
    url.password = '';
  }

  let cseq = 1;
  let response: RtspResponse;
  const preemptiveAuth =
    username && password ? buildBasicAuth(username, password) : undefined;
  try {
    response = await sendRtspRequest({
      url,
      method: 'DESCRIBE',
      cseq,
      authorization: preemptiveAuth,
      logFile,
      timeoutMs
    });
  } catch (err) {
    const message = (err as Error).message;
    await appendLog(logFile, `----- ERROR -----\n${message}\n\n`);
    return {
      url: options.url,
      backchannel: 'inconclusive',
      reasons: [`RTSP probe failed: ${message}`],
      logFile
    };
  }

  if (response.statusCode === 401 && username && password) {
    const wwwAuth = response.headers['www-authenticate'];
    const challenges = parseAuthChallenges(wwwAuth);
    const digest = challenges.find((c) => c.scheme === 'Digest');
    const basic = challenges.find((c) => c.scheme === 'Basic');

    let authorization: string | undefined;
    if (digest) {
      const nc = '00000001';
      const cnonce = randomBytes(8).toString('hex');
      authorization = buildDigestAuth({
        username,
        password,
        method: 'DESCRIBE',
        uri: url.href,
        challenge: digest,
        nc,
        cnonce
      });
    } else if (basic) {
      authorization = buildBasicAuth(username, password);
    }

    if (authorization) {
      cseq += 1;
      try {
        response = await sendRtspRequest({
          url,
          method: 'DESCRIBE',
          cseq,
          authorization,
          logFile,
          timeoutMs
        });
      } catch (err) {
        const message = (err as Error).message;
        await appendLog(logFile, `----- ERROR -----\n${message}\n\n`);
        return {
          url: options.url,
          backchannel: 'inconclusive',
          reasons: [`RTSP probe failed: ${message}`],
          logFile
        };
      }
    }
  }

  if (response.statusCode === 551) {
    return {
      url: options.url,
      statusCode: response.statusCode,
      statusMessage: response.statusMessage,
      headers: response.headers,
      sdp: response.body?.trim() || undefined,
      backchannel: false,
      reasons: [
        `RTSP DESCRIBE status ${response.statusCode} ${response.statusMessage}`,
        'RTSP 551 Option not supported returned for backchannel request.'
      ],
      logFile
    };
  }

  const sdp = response.body?.trim() || undefined;
  const analysis = analyzeBackchannel(sdp);

  const reasons = [`RTSP DESCRIBE status ${response.statusCode} ${response.statusMessage}`];
  reasons.push(...analysis.reasons);

  return {
    url: options.url,
    statusCode: response.statusCode,
    statusMessage: response.statusMessage,
    headers: response.headers,
    sdp,
    audioDirections: analysis.audioDirections,
    backchannel: analysis.supported,
    reasons,
    logFile
  };
}

export function summarizeRtspBackchannel(probes: RtspProbeResult[]): RtspBackchannelSummary {
  if (!probes.length) {
    return {
      supported: 'inconclusive',
      reasons: ['No RTSP probes were executed.'],
      probes: []
    };
  }

  const reasons: string[] = [];
  let supported: TwoWaySupport = 'inconclusive';
  let hasTrue = false;
  let hasFalse = false;
  let hasInconclusive = false;

  for (const probe of probes) {
    reasons.push(...probe.reasons.map((reason) => `${probe.url}: ${reason}`));
    if (probe.backchannel === true) {
      hasTrue = true;
    } else if (probe.backchannel === false) {
      hasFalse = true;
    } else {
      hasInconclusive = true;
    }
  }

  if (hasTrue) {
    supported = true;
  } else if (hasInconclusive) {
    supported = 'inconclusive';
  } else if (hasFalse && !hasTrue) {
    supported = false;
  }

  return {
    supported,
    reasons,
    probes
  };
}
