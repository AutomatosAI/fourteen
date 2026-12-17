// Which internet addresses the fetch of pictures may connect to: public ones only. A name is looked
// up for the connection itself (`publicLookup` is the lookup node:https uses), so the address that is
// checked is the one connected to, and a name that answers with a private address, or with any private
// address among others, is refused.

import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const NOT_PUBLIC_4: readonly (readonly [string, number])[] = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
/** Inside 2000::/3 (the only public part of IPv6), what is not: Teredo and its kin, documentation, 6to4. */
const NOT_PUBLIC_6: readonly (readonly [string, number])[] = [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]];

const refused4 = new BlockList();
for (const [net, prefix] of NOT_PUBLIC_4) refused4.addSubnet(net, prefix, 'ipv4');
const refused6 = new BlockList();
for (const [net, prefix] of NOT_PUBLIC_6) refused6.addSubnet(net, prefix, 'ipv6');
const public6 = new BlockList();
public6.addSubnet('2000::', 3, 'ipv6');

/** True for an address on the public internet; false for a private, local or reserved one, and for
 * anything that is not an address. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !refused4.check(address, 'ipv4');
  if (family === 6) return public6.check(address, 'ipv6') && !refused6.check(address, 'ipv6');
  return false;
}

/** The host of an address is a number, not a name: the lookup would never see it. */
export const isBareAddress = (hostname: string): boolean => isIP(hostname.replace(/^\[|\]$/g, '')) !== 0;

export class PrivateAddressError extends Error {
  constructor() {
    super('The name leads to an address that is not public.');
    this.name = 'PrivateAddressError';
  }
}

export type LookupAll = (
  hostname: string,
  options: LookupOptions & { all: true },
  callback: (error: NodeJS.ErrnoException | null, found: LookupAddress[]) => void,
) => void;

/** The lookup node:https is given: the name's addresses, all public, or an error. */
export function publicLookup(resolve: LookupAll = dnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname, { ...options, all: true }, (error, found) => {
      const [first] = found ?? [];
      if (error !== null) return callback(error, '', 0);
      if (first === undefined || !found.every((one) => isPublicAddress(one.address))) return callback(new PrivateAddressError(), '', 0);
      return options.all === true ? callback(null, found) : callback(null, first.address, first.family);
    });
  };
}
