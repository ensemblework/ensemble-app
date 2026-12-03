#!/usr/bin/env node
// Starts the Expo dev server with the QR code pointing at this computer's real
// LAN address. Expo can pick the wrong one when Docker bridges, Tailscale or an
// unplugged Ethernet port (169.254.x.x) are present.
// Usage: pnpm start:lan            (LAN / Wi-Fi)
//        pnpm start:lan tailscale  (Tailscale address: works anywhere both devices run Tailscale)
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const wantTailscale = process.argv[2] === 'tailscale';
const skip = /^(docker|br-|veth|virbr|lo|utun|awdl|llw|bridge)/;

const candidates = Object.entries(networkInterfaces()).flatMap(([name, addrs]) =>
  (addrs ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address })),
);

const pick = wantTailscale
  ? candidates.find((c) => c.address.startsWith('100.') && /tailscale|utun/.test(c.name))
  : candidates.find(
      (c) => !skip.test(c.name) && !c.name.startsWith('tailscale') && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(c.address),
    );

if (!pick) {
  console.error(`start-lan: no ${wantTailscale ? 'Tailscale' : 'LAN'} address found. Addresses: ${candidates.map((c) => `${c.name}=${c.address}`).join(', ')}`);
  process.exit(1);
}

console.log(`start-lan: QR code will point at ${pick.address} (${pick.name})`);
const child = spawn('npx', ['expo', 'start', ...process.argv.slice(wantTailscale ? 3 : 2)], {
  stdio: 'inherit',
  env: { ...process.env, REACT_NATIVE_PACKAGER_HOSTNAME: pick.address },
});
child.on('exit', (code) => process.exit(code ?? 0));
