import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { DiscoveredDevice } from '../types/onvif';

export interface AuthChoice {
  username?: string;
  password?: string;
}

export async function promptCredentials(existing: AuthChoice = {}): Promise<AuthChoice> {
  const rl = createInterface({ input, output });
  try {
    const username = existing.username ?? (await rl.question('Username: '));
    const password = existing.password ?? (await rl.question('Password: '));
    return {
      username: username.trim(),
      password: password.trim()
    };
  } finally {
    rl.close();
  }
}

export async function promptDeviceSelection(
  devices: DiscoveredDevice[]
): Promise<DiscoveredDevice> {
  const rl = createInterface({ input, output });
  try {
    while (true) {
      const answer = await rl.question(
        `Select device [1-${devices.length}]: `
      );
      const selection = Number.parseInt(answer, 10);
      if (Number.isInteger(selection) && selection >= 1 && selection <= devices.length) {
        return devices[selection - 1];
      }
      output.write('Invalid selection. Try again.\n');
    }
  } finally {
    rl.close();
  }
}

export async function promptAuthChoice(): Promise<AuthChoice> {
  const rl = createInterface({ input, output });
  try {
    while (true) {
      output.write('Authentication:\n');
      output.write('  1) No authentication\n');
      output.write('  2) Username / Password (Digest)\n');
      const answer = await rl.question('Select auth mode [1-2]: ');
      const selection = Number.parseInt(answer, 10);
      if (selection === 1) {
        return {};
      }
      if (selection === 2) {
        const username = await rl.question('Username: ');
        const password = await rl.question('Password: ');
        return {
          username: username.trim(),
          password: password.trim()
        };
      }
      output.write('Invalid selection. Try again.\n');
    }
  } finally {
    rl.close();
  }
}
