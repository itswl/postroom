/**
 * Resolve a mail server's name once, and connect to the address that came
 * back — with the name kept for TLS.
 *
 * A name checked (against the public-address rule for agent-saved mailboxes)
 * and then resolved again by the client library is a name that can answer
 * differently the second time: DNS rebinding between the check and the
 * connection. Pinning closes that gap for both protocols postroom speaks:
 * the TCP connection goes to the one address resolved here, and TLS still
 * verifies (and SNI-names) the original host, so certificates behave
 * exactly as they did unpinned.
 *
 * Best-effort by design: an address that does not resolve is returned as
 * the name itself, and the client then fails as it would have anyway. An
 * IP literal needs no pinning.
 *
 * A name with both kinds of address is pinned to its IPv4 one, as the service
 * resolves everywhere else (env.ts, `ipv4first`): the resolver's own order
 * would hand back IPv6 first on a dual-stack host, and a host that has an
 * IPv6 address but no route to the IPv6 Internet (a container on Docker's
 * bridge) could then reach nothing that it reached unpinned.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export async function pinHost(host: string): Promise<{ host: string; servername?: string }> {
  if (isIP(host)) return { host };
  try {
    // Bounded: a resolver that never answers must not hold the connection
    // hostage. Timed out, the name goes to the client as it was and its own
    // resolution (and failure) happens there, as before pinning existed.
    const answers = await Promise.race([
      lookup(host, { all: true }),
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error('host lookup timed out')), 2_000).unref();
      }),
    ]);
    const first = answers.find((answer) => isIP(answer.address) === 4) ?? answers[0];
    return first ? { host: first.address, servername: host } : { host };
  } catch {
    return { host };
  }
}
