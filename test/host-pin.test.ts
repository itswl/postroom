import { afterEach, describe, expect, it, vi } from 'vitest';
import './setup.js';

const lookup = vi.hoisted(() => vi.fn());
vi.mock('node:dns/promises', () => ({ lookup }));

import { pinHost } from '../src/host-pin.js';

describe('pinning a mail server’s name to one address', () => {
  afterEach(() => {
    lookup.mockReset();
  });

  it('needs no lookup for an address, and keeps the name for TLS beside the address it resolved to', async () => {
    lookup.mockResolvedValue([{ address: '203.0.113.7', family: 4 }]);
    expect(await pinHost('203.0.113.9')).toEqual({ host: '203.0.113.9' });
    expect(lookup).not.toHaveBeenCalled();
    expect(await pinHost('imap.example.org')).toEqual({ host: '203.0.113.7', servername: 'imap.example.org' });
  });

  it('pins a name with both kinds of address to its IPv4 one, whatever order the resolver answers in', async () => {
    // The resolver's own order is IPv6 first on a dual-stack host, as `verbatim` gave it: a host with an IPv6
    // address and no route to the IPv6 Internet (a container on Docker's bridge) would then reach nothing.
    lookup.mockResolvedValue([
      { address: '2001:db8::1', family: 6 }, { address: '203.0.113.7', family: 4 }, { address: '203.0.113.8', family: 4 },
    ]);
    expect(await pinHost('imap.example.org')).toEqual({ host: '203.0.113.7', servername: 'imap.example.org' });
    lookup.mockResolvedValue([{ address: '2001:db8::1', family: 6 }]);
    // A name with only IPv6 answers is pinned to one of those.
    expect(await pinHost('imap6.example.org')).toEqual({ host: '2001:db8::1', servername: 'imap6.example.org' });
  });

  it('gives the name back as it was when it does not resolve, answers nothing, or does not answer in time', async () => {
    lookup.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));
    expect(await pinHost('nowhere.example')).toEqual({ host: 'nowhere.example' });
    lookup.mockResolvedValue([]);
    expect(await pinHost('empty.example')).toEqual({ host: 'empty.example' });
    lookup.mockImplementation(() => new Promise(() => undefined));
    expect(await pinHost('slow.example')).toEqual({ host: 'slow.example' });
  });
});
