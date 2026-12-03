import { $ } from 'bun';
import { getTerminal, HchError, hcVersion, requireTerminalId } from '../hc.ts';
import { render, type Format, type Rows } from '../output.ts';

export type VersionData = { tab: string; installed: string; up_to_date: boolean };

/** How the tab's build compares with the installed one. */
export type Freshness = 'current' | 'outdated' | 'newer';

/** `hc 0.1.21` → `0.1.21` */
export function parseVersion(output: string): string {
  const version = output.split('\n')[0]?.trim().split(' ')[1];
  if (!version) throw new HchError(`couldn't read a version from '${output.trim()}'`);
  return version;
}

export function compareVersions(tab: string, installed: string): Freshness {
  let order: number;
  try {
    order = Bun.semver.order(tab, installed);
  } catch {
    throw new HchError(`couldn't compare versions '${tab}' and '${installed}'`);
  }
  return order === 0 ? 'current' : order < 0 ? 'outdated' : 'newer';
}

/** One line that leads with whether the tab is up to date. */
export function formatVersion(tab: string, installed: string): string {
  const freshness = compareVersions(tab, installed);
  if (freshness === 'current') return `herdr core ${tab}, up to date`;
  if (freshness === 'outdated') return `herdr core ${tab}, ${installed} installed: run hch update`;
  return `herdr core ${tab}, ${installed} installed (older)`;
}

/** The pid of the herdr core process holding a terminal: its shell's parent. */
export async function holderPid(shellPid: number): Promise<string> {
  return (await $`ps -o ppid= -p ${shellPid}`.quiet().text()).trim();
}

/**
 * A runnable path for the executable lsof names. Once `hc update` replaces the binary, Linux's lsof
 * names the old one `<path> (deleted)`, and only `/proc/<pid>/exe` still runs that old build.
 */
export function executablePath(name: string, pid: string): string {
  return name.endsWith(' (deleted)') ? `/proc/${pid}/exe` : name;
}

/** The executable a process runs. */
export async function executableOf(pid: string): Promise<string> {
  for await (const line of $`lsof -a -p ${pid} -d txt -Fn`.quiet().lines()) {
    if (line.startsWith('n')) return executablePath(line.slice(1), pid);
  }
  throw new HchError(`couldn't find the executable of process ${pid}`);
}

/** The build this terminal's herdr core holder runs, and the installed one. */
export async function readVersions(): Promise<{ tab: string; installed: string }> {
  const t = await getTerminal(requireTerminalId());
  const exe = await executableOf(await holderPid(t.pid));
  const tab = parseVersion(await $`${exe} --version`.text());
  const installed = parseVersion(await hcVersion());
  return { tab, installed };
}

export async function version(format: Format): Promise<void> {
  const { tab, installed } = await readVersions();
  const data: VersionData = { tab, installed, up_to_date: compareVersions(tab, installed) === 'current' };
  console.log(
    render(format, { plain: () => formatVersion(tab, installed), json: data, rows: () => versionRows(data) }),
  );
}

export function versionRows(d: VersionData): Rows {
  return {
    header: ['', 'Version'],
    rows: [
      ['Tab', d.tab],
      ['Installed', d.installed],
    ],
  };
}
