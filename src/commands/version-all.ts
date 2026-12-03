import { $ } from 'bun';
import { getTerminal, hcVersion, listTerminals, type ListedTerminal } from '../hc.ts';
import { render, type Format, type Rows } from '../output.ts';
import { compareVersions, executableOf, holderPid, parseVersion } from './version.ts';

/** How a terminal's build compares with the installed one, in `hch version`'s words. */
export type Status = 'up to date' | 'run hch update' | 'newer';

/** One live terminal and the build it runs; `null` when that couldn't be read. */
export type VersionEntry = {
  version: string | null;
  status: Status | null;
  address: string;
  where: string;
  agent: string;
};

const statusWords = { current: 'up to date', outdated: 'run hch update', newer: 'newer' } as const;

export function statusOf(version: string, installed: string): Status {
  return statusWords[compareVersions(version, installed)];
}

/** Oldest version first, so the terminals needing `hch update` lead; unreadable versions last. */
function byVersion(a: VersionEntry, b: VersionEntry): number {
  if (a.version === null || b.version === null) return (a.version === null ? 1 : 0) - (b.version === null ? 1 : 0);
  return Bun.semver.order(a.version, b.version);
}

/** One entry per terminal, sorted by version, then where, then address. `versionOf` is keyed by address. */
export function buildEntries(
  terminals: ListedTerminal[],
  versionOf: Map<string, string | null>,
  installed: string,
): VersionEntry[] {
  return terminals
    .map(({ address, where, agent }) => {
      const version = versionOf.get(address) ?? null;
      return {
        version,
        status: version === null ? null : statusOf(version, installed),
        address,
        where: where ?? '',
        agent: agent ?? '',
      };
    })
    .sort((a, b) => byVersion(a, b) || a.where.localeCompare(b.where) || a.address.localeCompare(b.address));
}

export function versionsRows(entries: VersionEntry[]): Rows {
  return {
    header: ['Version', 'Status', 'Terminal', 'Where', 'Agent'],
    rows: entries.map(e => [e.version ?? '?', e.status ?? '?', e.address, e.where, e.agent]),
  };
}

/** Aligned columns, two spaces apart, with no borders. */
export function formatVersions(entries: VersionEntry[]): string {
  if (entries.length === 0) return 'no live terminals';
  const { header, rows } = versionsRows(entries);
  const lines = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...lines.map(line => line[i]!.length)));
  return lines
    .map(line =>
      line
        .map((cell, i) => cell.padEnd(widths[i]!))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

/** Every live terminal's build, reading each holder process's executable once. */
async function readTerminalVersions(terminals: ListedTerminal[]): Promise<Map<string, string | null>> {
  const byHolder = new Map<string, Promise<string>>();
  const holderVersion = (pid: string) => {
    let version = byHolder.get(pid);
    if (!version) {
      version = executableOf(pid).then(async exe => {
        const v = parseVersion(await $`${exe} --version`.quiet().text());
        Bun.semver.order(v, v); // throws on a version that isn't semver, so it reads as unknown
        return v;
      });
      byHolder.set(pid, version);
    }
    return version;
  };
  const versions = await Promise.all(
    terminals.map(async ({ address }) => {
      try {
        return await holderVersion(await holderPid((await getTerminal(address)).pid));
      } catch {
        return null;
      }
    }),
  );
  return new Map(terminals.map(({ address }, i) => [address, versions[i] ?? null]));
}

/** `hch version --all`: every live terminal and the herdr core build it runs. */
export async function versionAll(format: Format): Promise<void> {
  const terminals = await listTerminals();
  const installed = parseVersion(await hcVersion());
  const entries = buildEntries(terminals, await readTerminalVersions(terminals), installed);
  console.log(
    render(format, { plain: () => formatVersions(entries), json: entries, rows: () => versionsRows(entries) }),
  );
}
