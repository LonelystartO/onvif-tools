import { discoverDevices } from '../onvif/discovery';
import { inspectDevice } from './inspect';
import { printDiscovery, printInspect } from '../ui/output';
import { promptAuthChoice, promptDeviceSelection } from '../ui/interactive';

export async function runDiscover(options: {
  json: boolean;
  includeStreamUri?: boolean;
  rtspProbe?: boolean | string;
  rtspLogDir?: string;
}): Promise<void> {
  const devices = await discoverDevices();
  if (!devices.length) {
    const message = 'No ONVIF devices found.';
    if (options.json) {
      process.stdout.write(`${JSON.stringify({ devices: [] }, null, 2)}\n`);
      process.stderr.write(`${message}\n`);
      return;
    }
    process.stdout.write(`${message}\n`);
    return;
  }

  printDiscovery(devices, { json: options.json });

  const selected = await promptDeviceSelection(devices);
  const auth = await promptAuthChoice();

  const result = await inspectDevice({
    xaddr: selected.xaddr,
    host: selected.host,
    username: auth.username,
    password: auth.password,
    includeStreamUri: options.includeStreamUri,
    rtspProbe: options.rtspProbe,
    rtspLogDir: options.rtspLogDir
  });
  result.target.name = selected.name;

  printInspect(result, { json: options.json });
}
