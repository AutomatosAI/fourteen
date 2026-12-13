// Who an open request comes from, for the per-address limit (address-limit.ts): the client's
// address, and the bucket it counts in (an IPv4 address, or an IPv6 address's /64). An IPv4-mapped
// IPv6 address (::ffff:203.0.113.7) counts as its IPv4 address.

import { isIP } from 'node:net';

import type { Request } from 'express';

const REAL_IP = 'x-real-ip';
const UNKNOWN = 'unknown';
const IPV6_GROUPS = 8;
const BUCKET_GROUPS = 4;
const HEX = 16;
const BYTE = 256;
const MAPPED_MARK = 0xffff;

/** Railway's X-Real-IP when behind its edge and it holds an address; else the socket's. */
export function clientAddressOf(req: Request, trustRealIp: boolean): string {
  const header = req.headers[REAL_IP];
  const real = typeof header === 'string' ? header.trim() : '';
  if (trustRealIp && isIP(real) !== 0) return real;
  return req.socket.remoteAddress ?? UNKNOWN;
}

function groupsIn(part: string): number[] {
  if (part === '') return [];
  return part.split(':').flatMap((group) => {
    if (!group.includes('.')) return [parseInt(group, HEX)];
    const [a = 0, b = 0, c = 0, d = 0] = group.split('.').map(Number);
    return [a * BYTE + b, c * BYTE + d];
  });
}

/** An IPv6 address as its eight groups, as numbers; null when it is not one. */
function groupsOf(address: string): number[] | null {
  const bare = address.split('%')[0] ?? '';
  if (isIP(bare) !== 6) return null;
  if (!bare.includes('::')) return groupsIn(bare);
  const [head = '', tail = ''] = bare.split('::');
  const front = groupsIn(head);
  const back = groupsIn(tail);
  const zeros = Array.from({ length: IPV6_GROUPS - front.length - back.length }, () => 0);
  return [...front, ...zeros, ...back];
}

/** The bucket an address counts in: an IPv4 address, or an IPv6 address's /64. */
export function bucketOf(address: string): string {
  if (isIP(address) === 4) return address;
  const groups = groupsOf(address);
  if (groups === null) return UNKNOWN;
  const mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === MAPPED_MARK;
  if (mapped) {
    const [high = 0, low = 0] = groups.slice(6);
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
  }
  return `${groups
    .slice(0, BUCKET_GROUPS)
    .map((group) => group.toString(HEX))
    .join(':')}::/64`;
}
