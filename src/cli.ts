#!/usr/bin/env node
import { Command } from 'commander';
import { runDiscover } from './commands/discover';
import { runInspect } from './commands/inspect';
import { promptAuthChoice, promptCredentials } from './ui/interactive';
import { getHostFromXaddr } from './onvif/helpers';

const program = new Command();

program
  .name('onvif-cli')
  .description('ONVIF discovery and inspection CLI')
  .option('--json', 'output JSON instead of formatted text', false);

program
  .command('discover')
  .description('Discover ONVIF devices via WS-Discovery and inspect selected device')
  .option('--rtsp', 'fetch RTSP stream URI for each profile', false)
  .option('--rtsp-probe [url]', 'probe RTSP backchannel via DESCRIBE and SDP')
  .option('--rtsp-log-dir <dir>', 'directory for RTSP request/response logs')
  .action(async (cmd) => {
    const opts = program.opts<{ json: boolean }>();
    try {
      const includeStreamUri = Boolean(cmd.rtsp || cmd.rtspProbe);
      await runDiscover({
        json: opts.json,
        includeStreamUri,
        rtspProbe: cmd.rtspProbe,
        rtspLogDir: cmd.rtspLogDir
      });
    } catch (err) {
      const message = (err as Error).message;
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    }
  });

program
  .command('inspect')
  .description('Inspect a specific ONVIF device by XAddr')
  .requiredOption('--xaddr <url>', 'ONVIF device service XAddr')
  .option('--username <name>', 'device username')
  .option('--password <pass>', 'device password')
  .option('--rtsp', 'fetch RTSP stream URI for each profile', false)
  .option('--rtsp-probe [url]', 'probe RTSP backchannel via DESCRIBE and SDP')
  .option('--rtsp-log-dir <dir>', 'directory for RTSP request/response logs')
  .action(async (cmd) => {
    const opts = program.opts<{ json: boolean }>();
    try {
      let username = cmd.username as string | undefined;
      let password = cmd.password as string | undefined;

      if (!username && !password) {
        const auth = await promptAuthChoice();
        username = auth.username;
        password = auth.password;
      } else if (username && !password) {
        const auth = await promptCredentials({ username });
        username = auth.username;
        password = auth.password;
      } else if (!username && password) {
        const auth = await promptCredentials({ password });
        username = auth.username;
        password = auth.password;
      }

      const includeStreamUri = Boolean(cmd.rtsp || cmd.rtspProbe);
      await runInspect({
        xaddr: cmd.xaddr,
        host: getHostFromXaddr(cmd.xaddr),
        username,
        password,
        includeStreamUri,
        rtspProbe: cmd.rtspProbe,
        rtspLogDir: cmd.rtspLogDir,
        json: opts.json
      });
    } catch (err) {
      const message = (err as Error).message;
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    }
  });

program.parseAsync(process.argv).catch((err) => {
  process.stderr.write(`Error: ${(err as Error).message}\n`);
  process.exitCode = 1;
});
