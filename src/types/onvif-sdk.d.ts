declare module 'onvif' {
  export interface Cam {
    hostname?: string;
    port?: number | string;
    path?: string;
    urn?: string;
    name?: string;
    scopes?: string[];
    xaddrs?: Array<{
      href?: string;
      protocol?: string;
      hostname?: string;
      port?: string | number;
      path?: string;
    }>;
    services?: Record<string, unknown>;
    capabilities?: Record<string, unknown>;
  }

  export const Discovery: {
    probe: (
      options: Record<string, unknown> | ((err: Error | null, devices: Cam[]) => void),
      cb?: (err: Error | null, devices: Cam[]) => void
    ) => void;
  };

  export class Cam {
    services?: Record<string, unknown>;
    capabilities?: Record<string, unknown>;
    constructor(options: {
      hostname: string;
      port?: number | string;
      path?: string;
      username?: string;
      password?: string;
      useSecure?: boolean;
      secureOpts?: Record<string, unknown>;
      timeout?: number;
      autoconnect?: boolean;
      preserveAddress?: boolean;
      urn?: string;
    }, callback?: (err?: Error | null) => void);
    connect: (...args: unknown[]) => unknown;
    getDeviceInformation?: (...args: unknown[]) => unknown;
    getServices?: (...args: unknown[]) => unknown;
    getCapabilities?: (...args: unknown[]) => unknown;
    getProfiles?: (...args: unknown[]) => unknown;
    getStreamUri?: (...args: unknown[]) => unknown;
  }
}
