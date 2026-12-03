import { expect, test } from 'bun:test';
import { buildEntries, formatVersions, statusOf, versionsRows } from './version-all.ts';

const t = (address: string, where?: string, agent?: string) => ({ address, where, agent });

test('statusOf uses hch version wording', () => {
  expect(statusOf('0.1.21', '0.1.21')).toBe('up to date');
  expect(statusOf('0.1.20', '0.1.21')).toBe('run hch update');
  expect(statusOf('0.1.22', '0.1.21')).toBe('newer');
});

test('buildEntries sorts oldest version first, then by where, then address, unknown last', () => {
  const terminals = [
    t('t1', 'b / 1', 'zsh'),
    t('t2', 'a / 1', 'zsh'),
    t('t3', 'a / 1', 'claude-code'),
    t('t4', 'z / 1', 'zsh'),
    t('t5', 'a / 1', 'zsh'),
  ];
  const versions = new Map<string, string | null>([
    ['t1', '0.1.20'],
    ['t2', '0.1.21'],
    ['t3', '0.1.9'],
    ['t4', null],
    ['t5', '0.1.21'],
  ]);
  expect(buildEntries(terminals, versions, '0.1.21').map(e => e.address)).toEqual(['t3', 't1', 't2', 't5', 't4']);
});

test('buildEntries gives unknown versions a null status and fills missing where/agent with ""', () => {
  expect(buildEntries([t('t9')], new Map(), '0.1.21')).toEqual([
    { version: null, status: null, address: 't9', where: '', agent: '' },
  ]);
});

test('versionsRows has the five columns and ? for unknowns', () => {
  const entries = buildEntries(
    [t('t1', 'a / 1', 'zsh'), t('t2', 'b / 1', 'zsh')],
    new Map([['t1', '0.1.20']]),
    '0.1.21',
  );
  expect(versionsRows(entries)).toEqual({
    header: ['Version', 'Status', 'Terminal', 'Where', 'Agent'],
    rows: [
      ['0.1.20', 'run hch update', 't1', 'a / 1', 'zsh'],
      ['?', '?', 't2', 'b / 1', 'zsh'],
    ],
  });
});

test('formatVersions aligns columns with two spaces and no trailing spaces', () => {
  const entries = buildEntries(
    [t('t12', 'repos / 1', 'zsh'), t('t1p', 'herdr-core-helper / 1', 'claude-code'), t('t1q', 'x / 1')],
    new Map([
      ['t12', '0.1.20'],
      ['t1p', '0.1.21'],
      ['t1q', '0.1.21'],
    ]),
    '0.1.21',
  );
  expect(formatVersions(entries)).toBe(
    [
      'Version  Status          Terminal  Where                  Agent',
      '0.1.20   run hch update  t12       repos / 1              zsh',
      '0.1.21   up to date      t1p       herdr-core-helper / 1  claude-code',
      '0.1.21   up to date      t1q       x / 1',
    ].join('\n'),
  );
});

test('formatVersions with no terminals says so', () => {
  expect(formatVersions([])).toBe('no live terminals');
});
