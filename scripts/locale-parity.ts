import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const ENVIRONMENTS = [
  '',
  'LANG=C',
  'LANG=POSIX',
  'LANG=C.UTF-8',
  'LANG=en_US.UTF-8',
  'LANG=en_US_POSIX',
  'LANG=sv_SE.UTF-8',
  'LANG=da_DK.UTF-8',
  'LANG=nb_NO.UTF-8',
  'LANG=fi_FI.UTF-8',
  'LANG=is_IS',
  'LANG=de_DE.UTF-8',
  'LANG=de_DE@euro',
  'LANG=tr_TR.UTF-8',
  'LANG=az_AZ',
  'LANG=cs_CZ.UTF-8',
  'LANG=sk_SK',
  'LANG=pl_PL',
  'LANG=hu_HU',
  'LANG=hr_HR',
  'LANG=sr_RS@latin',
  'LANG=lt_LT',
  'LANG=lv_LV',
  'LANG=et_EE',
  'LANG=ro_RO',
  'LANG=es_ES',
  'LANG=es_ES@traditional',
  'LANG=fr_CA',
  'LANG=uk_UA',
  'LANG=ru_RU',
  'LANG=el_GR',
  'LANG=ja_JP.UTF-8',
  'LANG=zh_CN.UTF-8',
  'LANG=zh_TW.UTF-8',
  'LANG=zh_HK',
  'LANG=ko_KR',
  'LANG=he_IL',
  'LANG=mt_MT',
  'LANG=kl_GL',
  'LANG=fo_FO',
  'LANG=se_NO',
  'LANG=ln_CD',
  'LANG=haw_US',
  'LANG=fil_PH',
  'LANG=yue_HK',
  'LANG=yue_HK.UTF-8',
  'LANG=yue_CN',
  'LANG=yue_Hans_HK',
  'LANG=yue_Hant_CN',
  'LANG=ar_SA',
  'LANG=th_TH',
  'LANG=vi_VN',
  'LANG=cy_GB',
  'LANG=sv-SE',
  'LANG=xx_YY',
  'LANG=und',
  'LANG=de_DE@collation=phonebook',
  'LANG=de-u-co-phonebk',
  'LANG=de_DE-u-co-phonebk',
  'LANG=da-u-kf-lower',
  'LANG=en-u-kf-upper',
  'LANG=en_US-u-kn-true',
  'LANG=sv-u-co-reformed-kf-upper',
  'LANG=yue-u-co-pinyin',
  'LANG=de-u-co',
  'LC_ALL=C LANG=sv_SE',
  'LC_ALL=da_DK.UTF-8 LANG=sv_SE.UTF-8',
  'LC_MESSAGES=sv_SE LANG=C',
  'LC_MESSAGES=sv_SE.UTF-8 LANG=en_US.UTF-8',
  'LC_COLLATE=sv_SE LANG=de_DE',
  'LC_ALL= LANG=sv_SE.UTF-8',
];

const NAMES = [
  'SKILL.md',
  'skill2.md',
  'readme.md',
  'Readme.md',
  'README.md',
  'a.md',
  'A.md',
  'b.md',
  'B.md',
  'z.md',
  'Z.md',
  'aa.md',
  'å.md',
  'ä.md',
  'æ.md',
  'ø.md',
  'ö.md',
  'o.md',
  'ch.md',
  'cz.md',
  'h.md',
  'i.md',
  'I.md',
  'ı.md',
  'İ.md',
  'ß.md',
  'ss.md',
  'ç.md',
  'c.md',
  'é.md',
  'e.md',
  'ñ.md',
  'n.md',
  'll.md',
  'l.md',
  'ł.md',
  'š.md',
  's.md',
  'ž.md',
  'y.md',
  'ü.md',
  'u.md',
  'v.md',
  'w.md',
  'þ.md',
  'ð.md',
  '10.md',
  '9.md',
  '1.md',
  'a-b.md',
  'a_b.md',
  'a.b.md',
  'aB.md',
  'ab.md',
  'a b.md',
  '-x.md',
  '_x.md',
  '.x.md',
  '~x.md',
  'x/y.md',
  'x-y/z.md',
  'x/z.md',
  'xy.md',
  '😀.md',
  '中.md',
  '文.md',
  '日.md',
  'あ.md',
  'ア.md',
  '한.md',
  'я.md',
  'а.md',
  'ё.md',
  'е.md',
  'α.md',
  'ά.md',
  'ﬁ.md',
  'fi.md',
  'dž.md',
  'dz.md',
  'lj.md',
  'ő.md',
  'ğ.md',
  'g.md',
  'ş.md',
  'ț.md',
  'ă.md',
  'â.md',
  'ae.md',
  'oe.md',
  'œ.md',
  'đ.md',
];

const NODE_DEFAULT_ORDER = `
const names = JSON.parse(process.argv.at(-1));
process.stdout.write(JSON.stringify(names.sort((left, right) => left.localeCompare(right))));
`;

const BINARY_ORDER = `
const [module, list] = process.argv.slice(-2);
const { collationOf } = await import(module);
const { locale, caseFirst } = collationOf(process.env);
const names = JSON.parse(list);
process.stdout.write(JSON.stringify(names.sort((left, right) => left.localeCompare(right, locale, { caseFirst }))));
`;

const COLLATION_MODULE = resolve('packages/init/src/update/skill-folder.pure.ts');

function variablesOf(environment: string): Record<string, string> {
  const pairs = environment.split(' ').filter((pair) => pair !== '');
  return Object.fromEntries(pairs.map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
}

function orderOf(command: string, args: readonly string[], variables: Record<string, string>): string {
  const result = spawnSync(command, args, {
    env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...variables },
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(`${command} exited ${String(result.status)}: ${result.stderr}`);
  return result.stdout;
}

function main(): void {
  const binary = resolve(process.argv[2] ?? 'dist/hancrafted');
  const list = JSON.stringify(NAMES);
  const differing = ENVIRONMENTS.filter((environment) => {
    const variables = variablesOf(environment);
    const node = orderOf(process.execPath, ['-e', NODE_DEFAULT_ORDER, list], variables);
    const ours = orderOf(binary, ['-e', BINARY_ORDER, COLLATION_MODULE, list], { ...variables, BUN_BE_BUN: '1' });
    return node !== ours;
  });
  for (const environment of differing) {
    console.error(
      `locale parity: [${environment}] the binary orders names unlike node's default, so a legacy hash differs`,
    );
  }
  const verdict = differing.length === 0 ? 'SAME' : `${differing.length} DIFF`;
  console.log(
    `locale parity: ${binary} against node ${process.versions.icu ?? ''} ICU, ${ENVIRONMENTS.length} environments: ${verdict}`,
  );
  process.exitCode = differing.length === 0 ? 0 : 1;
}

if (import.meta.main) main();
