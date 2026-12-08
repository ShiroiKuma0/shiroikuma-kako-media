#!/usr/bin/env node
/**
 * 白い熊 Media — build the fork's Firefox add-on.
 *
 *   node tools/build-fork.mjs            unsigned build, for iterating
 *   node tools/build-fork.mjs --sign     upload to AMO and fetch the signed .xpi (release only)
 *
 * The package lands in ~/tmp. A signed build is named `shiroikuma-kako-media_<version>.xpi`
 * and an unsigned one `shiroikuma-kako-media_<version>-unsigned.xpi`, so the plain name always
 * means "signed, installable anywhere" and neither can overwrite the other. BUILD_NUMBER in
 * fork.properties is bumped afterwards so the next build gets a fresh version.
 *
 * Do NOT sign while iterating: 白い熊 火狐 is built with MOZ_REQUIRE_SIGNING unset and installs
 * unsigned builds directly, whereas every signing run is an AMO round-trip and burns a version
 * number that AMO will never accept again.
 *
 * There is no upstream build system — `src/` IS the extension — so this script only stamps the
 * version into src/manifest.json and hands the directory to web-ext.
 */

import {execFileSync} from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath} from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = path.join(ROOT, 'src');
const ARTIFACTS = path.join(ROOT, 'web-ext-artifacts');
const OUT_DIR = path.join(os.homedir(), 'tmp');
const PROPS = path.join(ROOT, 'fork.properties');
const MANIFEST = path.join(SRC, 'manifest.json');
const ADDON_ID = 'media@shiroikuma';
const SIGN = process.argv.includes('--sign');

// web-ext bundles undici, which needs Node >= 20. On the system Node 18 `build` happens to
// work, but `lint` and `sign` die with "File is not defined" — i.e. a release would fail at
// the one step that cannot be retried for free. Fail loudly here instead.
if (Number(process.versions.node.split('.')[0]) < 20) {
    console.error(`\nNode ${process.versions.node} is too old — web-ext needs >= 20.\n` +
                  'Run:  . ~/.nvm/nvm.sh && nvm use 24\n');
    process.exit(1);
}

const die = (msg) => {
    console.error('\n' + msg + '\n');
    process.exit(1);
};

const props = fs.readFileSync(PROPS, 'utf8');
const base = props.match(/^VERSION_BASE\s*=\s*(\S+)\s*$/m)?.[1];
const build = Number(props.match(/^BUILD_NUMBER\s*=\s*(\d+)\s*$/m)?.[1]);
if (typeof base !== 'string' || !/^\d+\.\d+\.\d+$/.test(base)) {
    die('fork.properties: VERSION_BASE must be three plain integers, e.g. 1.0.1');
}
if (!Number.isInteger(build) || build < 0) {
    die('fork.properties: BUILD_NUMBER must be a non-negative integer');
}

const version = `${base}.${build}`;

// Checked before anything is packaged: a signing that cannot be delivered still spends the number.
const out = path.join(OUT_DIR, `shiroikuma-kako-media_${version}${SIGN ? '' : '-unsigned'}.xpi`);
if (fs.existsSync(out)) { die(`${out} already exists — a build never overwrites an older artefact`); }

const run = (cmd, args, opts) => execFileSync(cmd, args, {cwd: ROOT, stdio: 'inherit', ...opts});

console.log(`\n=== 白い熊 Media ${version}  (base ${base}, build ${build}) ===\n`);

// src/ is shipped as-is, so the manifest in the tree must always state the version that was
// last built from it — there is no generated copy to hold it instead.
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
if (manifest.browser_specific_settings?.gecko?.id !== ADDON_ID) {
    die(`src/manifest.json does not carry our add-on ID (${ADDON_ID}).`);
}
if (manifest.version !== version) {
    const stamped = fs.readFileSync(MANIFEST, 'utf8')
        .replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`);
    fs.writeFileSync(MANIFEST, stamped);
    console.log(`src/manifest.json version ${manifest.version} -> ${version}`);
}

fs.rmSync(ARTIFACTS, {recursive: true, force: true});
let packaged;

if (SIGN) {
    const amo = path.join(ROOT, 'amo.properties');
    if (!fs.existsSync(amo)) {
        die('amo.properties is missing. Copy AMO_JWT_ISSUER / AMO_JWT_SECRET into it from\n' +
            '~/〇/[666] 私資料/[666][27] 暗号/firefox-amo-api-keys.org — never generate a new pair.');
    }
    const cfg = Object.fromEntries(fs.readFileSync(amo, 'utf8')
        .split('\n').filter((l) => l && !l.startsWith('#'))
        .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
    // Credentials go through the environment, never argv, so they reach neither a log nor a
    // process listing.
    run('web-ext', [
        'sign', '--channel=unlisted', `--source-dir=${SRC}`, `--artifacts-dir=${ARTIFACTS}`,
        // AMO approves an unlisted upload in its own time and web-ext gives up after a few
        // minutes by default — at which point the version number is spent even though the
        // upload succeeded, and AMO will never accept it again. Half an hour was not enough:
        // approval on the sister forks has repeatedly taken about forty minutes. Wait a full
        // hour, because waiting costs nothing and giving up costs a version.
        '--approval-timeout=3600000',
    ], {
        env: {
            ...process.env,
            WEB_EXT_API_KEY: cfg.AMO_JWT_ISSUER,
            WEB_EXT_API_SECRET: cfg.AMO_JWT_SECRET,
        },
    });
    packaged = fs.readdirSync(ARTIFACTS).find((f) => f.endsWith('.xpi'));
} else {
    run('web-ext', [
        'build', `--source-dir=${SRC}`, `--artifacts-dir=${ARTIFACTS}`, '--overwrite-dest',
    ]);
    packaged = fs.readdirSync(ARTIFACTS).find((f) => f.endsWith('.zip') || f.endsWith('.xpi'));
}
if (!packaged) { die(`web-ext produced nothing in ${ARTIFACTS}`); }

fs.mkdirSync(OUT_DIR, {recursive: true});
fs.copyFileSync(path.join(ARTIFACTS, packaged), out, fs.constants.COPYFILE_EXCL);

fs.writeFileSync(PROPS, props.replace(/^BUILD_NUMBER\s*=\s*\d+\s*$/m, `BUILD_NUMBER=${build + 1}`));

console.log(`\n${SIGN ? 'SIGNED' : 'unsigned'} build ready:\n  ${out}\n` +
            `fork.properties bumped to BUILD_NUMBER=${build + 1}\n`);
