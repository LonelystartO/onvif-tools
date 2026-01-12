import { URL } from 'node:url';

export interface XAddrParts {
  hostname: string;
  port?: number;
  path: string;
  useSecure: boolean;
}

export function getHostFromXaddr(xaddr: string): string | undefined {
  try {
    const url = new URL(xaddr);
    return url.hostname;
  } catch {
    return undefined;
  }
}

export function parseXaddr(xaddr: string): XAddrParts | undefined {
  try {
    const url = new URL(xaddr);
    return {
      hostname: url.hostname,
      port: url.port ? Number(url.port) : undefined,
      path: `${url.pathname || ''}${url.search || ''}` || '/onvif/device_service',
      useSecure: url.protocol === 'https:'
    };
  } catch {
    return undefined;
  }
}

export function buildXaddrFromCam(cam: {
  xaddr?: string;
  xaddrs?: Array<{
    href?: string;
    protocol?: string;
    hostname?: string;
    port?: string | number;
    path?: string;
  }>;
  hostname?: string;
  port?: number | string;
  path?: string;
  useSecure?: boolean;
}): string {
  if (cam.xaddr) {
    return cam.xaddr;
  }

  const first = cam.xaddrs?.[0];
  if (first) {
    if (first.href) {
      return first.href;
    }
    if (first.protocol && first.hostname) {
      const port = first.port ? `:${first.port}` : '';
      const path = first.path ?? '/onvif/device_service';
      return `${first.protocol}//${first.hostname}${port}${path}`;
    }
  }

  if (cam.hostname) {
    const protocol = cam.useSecure ? 'https' : 'http';
    const port = cam.port ? `:${cam.port}` : '';
    const path = cam.path ?? '/onvif/device_service';
    return `${protocol}://${cam.hostname}${port}${path}`;
  }

  return '';
}

export function parseScopeInfo(scopes: string[] | undefined): {
  manufacturer?: string;
  model?: string;
  name?: string;
} {
  if (!scopes) {
    return {};
  }

  const findValue = (prefix: string): string | undefined => {
    const match = scopes.find((scope) => scope.startsWith(prefix));
    if (!match) {
      return undefined;
    }
    return decodeURIComponent(match.slice(prefix.length));
  };

  return {
    manufacturer: findValue('onvif://www.onvif.org/manufacturer/'),
    model: findValue('onvif://www.onvif.org/model/'),
    name: findValue('onvif://www.onvif.org/name/')
  };
}

export async function callDeviceMethod<T>(
  target: Record<string, unknown>,
  methodName: string,
  args: unknown[] = []
): Promise<T | undefined> {
  const method = target?.[methodName];
  if (typeof method !== 'function') {
    return undefined;
  }

  if ((method as Function).length > args.length) {
    return await new Promise<T>((resolve, reject) => {
      (method as Function).apply(target, [
        ...args,
        (err: Error | null, result: T) => {
          if (err) {
            reject(err);
            return;
          }
          resolve(result);
        }
      ]);
    });
  }

  const result = (method as Function).apply(target, args);
  if (result && typeof (result as Promise<T>).then === 'function') {
    return await (result as Promise<T>);
  }

  return result as T;
}

export function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

export function findDeepKeys(source: unknown, keys: string[]): string[] {
  const found: string[] = [];
  const keySet = new Set(keys.map((k) => k.toLowerCase()));

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') {
      return;
    }

    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (keySet.has(key.toLowerCase())) {
        found.push(key);
      }
      if (typeof value === 'object') {
        walk(value);
      }
    }
  };

  walk(source);
  return Array.from(new Set(found));
}
