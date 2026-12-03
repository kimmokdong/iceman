#!/usr/bin/env node
// 게임 개발 디렉터 엔진. 의존성 없음(Node 20+). 게임별 내용은 프로젝트의 director/ 폴더에만 있다.
// 명령: init · build · check · record · run · suggest · install
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ENGINE_VERSION = '1';
const SKILL_NAME = 'game-development-director';
const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STAGE_STATUS = ['notStarted', 'inProgress', 'review', 'verified', 'blocked', 'rework'];
const TASK_STATUS = [...STAGE_STATUS, 'plan', 'wip', 'done', 'finished', 'unknown'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'output', '.git', '.vite', '.tools', 'coverage', 'out']);
const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.html', '.css', '.gd', '.tscn', '.cs', '.py', '.yml', '.yaml', '.vue', '.svelte']);
const KIND_BY_EXT = {
  model: ['.glb', '.gltf', '.fbx', '.obj', '.blend', '.dae'], image: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif', '.ktx2', '.dds', '.tga', '.bmp'],
  audio: ['.ogg', '.mp3', '.wav', '.m4a', '.flac', '.aac'], video: ['.mp4', '.webm', '.mov'], font: ['.ttf', '.otf', '.woff', '.woff2'], data: ['.json', '.dat', '.bin', '.csv', '.txt'],
};
const kindOf = ext => Object.entries(KIND_BY_EXT).find(([, list]) => list.includes(ext))?.[0] ?? 'other';

// ── 인자 ──
function parseArgs(argv) {
  const dash = argv.indexOf('--');
  const head = dash < 0 ? argv : argv.slice(0, dash), rest = dash < 0 ? [] : argv.slice(dash + 1);
  const flags = {}, positional = [];
  for (let i = 0; i < head.length; i++) {
    const a = head[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const key = a.slice(2), next = head[i + 1];
    if (next === undefined || next.startsWith('--')) flags[key] = true;
    else { flags[key] = next; i++; }
  }
  return { flags, positional, rest };
}

// ── 파일·git 도구 ──
const posix = p => p.split(sep).join('/');
function walk(dir, visit, root = dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.claude') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(path, visit, root); } else visit(path, posix(relative(root, path)));
  }
}
const readJsonIf = (path, fallback) => { try { return JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, '')); } catch (error) { if (error.code === 'ENOENT') return fallback; throw new Error(`${path} 읽기 실패: ${error.message}`); } };

function makeGit(root) {
  const run = (...args) => { try { return execFileSync('git', ['-C', root, '-c', 'core.quotepath=off', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
  const available = run('rev-parse', '--is-inside-work-tree') === 'true';
  return { run, available };
}

/** 커밋 기록 한 번 훑어 파일별 마지막 변경일을 얻는다(파일마다 git을 부르지 않으려고). */
function lastChangedMap(git) {
  const map = new Map();
  if (!git.available) return map;
  const out = git.run('log', '--format=%x01%h|%ad', '--date=short', '--name-only', '-n', '1500') ?? '';
  let current = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('\x01')) { const [hash, date] = line.slice(1).split('|'); current = { hash, date }; continue; }
    if (line && current && !map.has(line)) map.set(line, current);
  }
  return map;
}

function classifyCommit(subject) {
  if (/합침|merge/i.test(subject)) return { kind: 'merge', label: '합침' };
  if (/^(HANDOFF|docs?)\b|기록|문서/.test(subject.slice(0, 24))) return { kind: 'record', label: '기록' };
  if (/수정|고침|고쳤|버그|fix/i.test(subject.slice(0, 60))) return { kind: 'fix', label: '문제 해결' };
  return { kind: 'feature', label: '개발' };
}
function recentCommits(git, count) {
  if (!git.available) return [];
  const out = git.run('log', `-n${count}`, '--format=%x01%h%x02%ad%x02%s%x02%b', '--date=short') ?? '';
  return out.split('\x01').filter(Boolean).map(chunk => {
    const [hash, date, subject = '', body = ''] = chunk.split('\x02');
    const head = subject.match(/^([A-Za-z][A-Za-z0-9-]*)(?:\(([^)]+)\))?!?:\s*/);
    const tag = head ? head[2] ?? head[1] : '';
    const text = head ? subject.slice(head[0].length) : subject;
    const first = text.split(/\s[·—]\s/)[0].slice(0, 110);
    return { hash, date, tag, title: first, full: `${subject}\n${body}`.trim(), ...classifyCommit(subject) };
  });
}

/** 최근 몇 주의 커밋 수(월요일 시작). 일의 양이 아니라 활동 흔적이다. */
function weeklyCommits(git, weeks = 8) {
  if (!git.available) return [];
  const monday = text => { const day = new Date(`${text}T00:00:00Z`); day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7)); return day; };
  const iso = day => day.toISOString().slice(0, 10);
  const counts = new Map();
  for (const date of (git.run('log', '--format=%ad', '--date=short', `--since=${weeks * 7 + 7} days ago`) ?? '').split('\n').filter(Boolean)) { const key = iso(monday(date)); counts.set(key, (counts.get(key) ?? 0) + 1); }
  const start = monday(iso(new Date()));
  return Array.from({ length: weeks }, (_, i) => {
    const day = new Date(start); day.setUTCDate(start.getUTCDate() - (weeks - 1 - i) * 7);
    const tick = `${day.getUTCMonth() + 1}/${day.getUTCDate()}`;
    return { label: `${tick} 주`, tick, n: counts.get(iso(day)) ?? 0 };
  });
}

// ── GLB 정보(모델을 읽지 않고 머리말 JSON만 읽는다) ──
function glbInfo(path) {
  try {
    const buffer = readFileSync(path);
    if (buffer.toString('ascii', 0, 4) !== 'glTF') return null;
    const json = JSON.parse(buffer.toString('utf8', 20, 20 + buffer.readUInt32LE(12)));
    let triangles = 0;
    for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives ?? []) {
      const accessor = json.accessors?.[prim.indices ?? prim.attributes?.POSITION];
      if (accessor) triangles += Math.round(accessor.count / 3);
    }
    return { meshes: json.meshes?.length ?? 0, triangles, materials: json.materials?.length ?? 0, textures: json.textures?.length ?? 0, animations: (json.animations ?? []).map(a => a.name).filter(Boolean), bones: json.skins?.[0]?.joints?.length ?? 0 };
  } catch { return null; }
}

// ── 에셋 검사: 코드·데이터에서 파일 이름 낱말을 찾아 쓰임 근거를 만든다 ──
function scanAssets(root, config, lastChanged) {
  const roots = config.roots ?? [];
  const assets = [];
  for (const assetRoot of roots) {
    const base = join(root, assetRoot);
    if (!existsSync(base)) continue;
    walk(base, (path, rel) => {
      if ((config.exclude ?? []).some(pattern => new RegExp(pattern).test(rel))) return;
      const ext = extname(path).toLowerCase(), size = statSync(path).size, projectPath = posix(relative(root, path));
      assets.push({ id: projectPath, name: basename(path), stem: basename(path, ext), ext, kind: kindOf(ext), folder: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '.', rel, path: projectPath, size, changed: lastChanged.get(projectPath)?.date ?? null, usage: 'none', usedBy: [] });
    });
  }
  const stems = new Set(assets.map(a => a.stem));
  const found = new Map(), prefixes = new Set();
  const scanRoots = (config.scan ?? ['src']).map(s => join(root, s));
  const assetRootAbs = roots.map(r => join(root, r));
  const tokenPattern = /[\p{L}\p{N}_-]+/gu, templatePattern = /[`'"]([^`'"\s$]*)\$\{/g;
  const visit = path => {
    if (!TEXT_EXT.has(extname(path).toLowerCase())) return;
    if (assetRootAbs.some(base => path.startsWith(base + sep))) return;
    let text; try { text = readFileSync(path, 'utf8'); } catch { return; }
    if (text.length > 4_000_000) return;
    const seen = new Set();
    for (const match of text.matchAll(tokenPattern)) if (stems.has(match[0])) seen.add(match[0]);
    for (const stem of seen) { if (!found.has(stem)) found.set(stem, []); found.get(stem).push(posix(relative(root, path))); }
    for (const match of text.matchAll(templatePattern)) prefixes.add(match[1].replace(/^[./]+/, ''));
  };
  for (const scanRoot of scanRoots) { if (!existsSync(scanRoot)) continue; if (statSync(scanRoot).isDirectory()) walk(scanRoot, visit); else visit(scanRoot); }
  // `./assets/${path}`처럼 폴더만 가리키는 조립은 모든 파일에 맞으니 근거로 치지 않는다.
  const rootNames = roots.flatMap(r => { const parts = posix(r).split('/'); return parts.map((_, i) => `${parts.slice(i).join('/')}/`); });
  const prefixList = [...prefixes].map(prefix => rootNames.reduce((text, name) => (text.startsWith(name) ? text.slice(name.length) : text), prefix)).filter(prefix => prefix.length >= 3);
  for (const asset of assets) {
    const refs = found.get(asset.stem);
    if (refs) { asset.usage = 'direct'; asset.usedBy = refs.slice(0, 8); asset.usedByCount = refs.length; continue; }
    if (prefixList.some(prefix => asset.rel.startsWith(prefix) || asset.stem.startsWith(prefix))) asset.usage = 'dynamic';
  }
  const limits = config.limits ?? {};
  for (const asset of assets) {
    if (asset.ext === '.glb') asset.model = glbInfo(join(root, asset.path));
    const flags = [];
    const sizeLimit = limits.sizeKB?.[asset.kind];
    if (sizeLimit && asset.size / 1024 > sizeLimit) flags.push(`파일이 커요(${Math.round(asset.size / 1024)}KB, 기준 ${sizeLimit}KB)`);
    if (limits.triangles && asset.model?.triangles > limits.triangles) flags.push(`삼각형이 많아요(${asset.model.triangles.toLocaleString()}개, 기준 ${limits.triangles.toLocaleString()}개)`);
    if (flags.length) asset.flags = flags;
  }
  return assets.sort((a, b) => a.path.localeCompare(b.path));
}

// ── 검증 기록 ──
function readChecks(directorDir) {
  const path = join(directorDir, 'checks.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(line => line.trim()).flatMap((line, index) => {
    try { return [JSON.parse(line)]; } catch { console.warn(`checks.jsonl ${index + 1}번 줄을 읽지 못해 건너뜁니다.`); return []; }
  });
}
function summarizeChecks(checks, git) {
  const byKey = new Map();
  for (const entry of checks) { if (!byKey.has(entry.key)) byKey.set(entry.key, []); byKey.get(entry.key).push(entry); }
  const headDate = git.available ? git.run('log', '-1', '--format=%h') : null;
  const summary = [];
  for (const [key, list] of byKey) {
    const last = list[list.length - 1], before = list.slice(0, -1);
    let changedSince = null;
    if (git.available && last.commit && last.paths?.length) {
      const out = git.run('log', '--format=%h', `${last.commit}..HEAD`, '--', ...last.paths);
      // shortcut: 기록 뒤 그 커밋 전에 더 고친 것은 못 잡음, 잡으려면 기록 때 파일 해시를 남겨야 함
      changedSince = out === null ? null : Math.max(0, out.split('\n').filter(Boolean).length - (last.uncommitted ? 1 : 0));
    }
    // 다시 발생: 고쳤다고 기록된(통과) 뒤에 또 실패
    const failedAgain = last.result === 'fail' && before.some((entry, i) => entry.result === 'pass' && before.slice(0, i).some(prev => prev.result === 'fail'));
    summary.push({ ...last, runs: list.length, changedSince, failedAgain, stale: !!changedSince && last.result === 'pass' });
  }
  return { entries: summary.sort((a, b) => String(b.date).localeCompare(String(a.date))), head: headDate };
}

// ── 어댑터 도우미 ──
function makeContext(root, git, lastChanged, assets) {
  const byStem = new Map();
  for (const asset of assets) { if (!byStem.has(asset.stem)) byStem.set(asset.stem, []); byStem.get(asset.stem).push(asset); }
  return {
    root, git, assets,
    assetsByStem: stem => byStem.get(stem) ?? [],
    exists: path => existsSync(join(root, path)),
    read: path => { try { return readFileSync(join(root, path), 'utf8'); } catch { return ''; } },
    readJson: (path, fallback = null) => readJsonIf(join(root, path), fallback),
    list: (dir, pattern = /./) => { const out = []; if (existsSync(join(root, dir))) walk(join(root, dir), (_p, rel) => { if (pattern.test(rel)) out.push(`${dir}/${rel}`); }); return out.sort(); },
    lastChanged: path => lastChanged.get(path) ?? null,
    // 대시보드는 director/out/에 생기므로 프로젝트 파일 주소는 ../../ 로 시작한다.
    fileHref: path => `../../${path.split('/').map(encodeURIComponent).join('/')}`,
  };
}

function attentionList(root, state, checks, adapterAttention, git) {
  const list = [];
  const refMissing = ref => typeof ref === 'string' && /^[\w./ㄱ-힝-]+\.[a-z0-9]+$/i.test(ref) && !existsSync(join(root, ref));
  for (const stage of state.stages ?? []) {
    if (!STAGE_STATUS.includes(stage.status)) list.push({ level: 'error', text: `단계 '${stage.name}'의 상태 값이 올바르지 않아요: ${stage.status}` });
    if (stage.status === 'verified' && !(stage.evidence ?? []).length) list.push({ level: 'error', text: `단계 '${stage.name}'은 검증 완료인데 근거가 없어요.` });
    for (const item of stage.evidence ?? []) if (refMissing(item.ref)) list.push({ level: 'warn', text: `단계 '${stage.name}'의 근거 파일이 없어요: ${item.ref}` });
    for (const dep of stage.after ?? []) if (!(state.stages ?? []).some(s => s.id === dep)) list.push({ level: 'error', text: `단계 '${stage.name}'이 없는 단계를 가리켜요: ${dep}` });
  }
  const stageById = new Map((state.stages ?? []).map(stage => [stage.id, stage]));
  const taskExists = ref => { const [a, b] = ref.split(':'); return !!stageById.get(a)?.tasks?.some(task => task.id === b); };
  for (const stage of state.stages ?? []) {
    const tasks = stage.tasks ?? [];
    if (new Set(tasks.map(task => task.id)).size !== tasks.length) list.push({ level: 'error', text: `단계 '${stage.name}'에 같은 id의 작업이 있어요.` });
    for (const task of tasks) {
      if (!TASK_STATUS.includes(task.status)) list.push({ level: 'error', text: `작업 '${task.name}'의 상태 값이 올바르지 않아요: ${task.status}` });
      for (const dep of task.after ?? []) if (!taskExists(dep.includes(':') ? dep : `${stage.id}:${dep}`)) list.push({ level: 'error', text: `작업 '${task.name}'이 없는 작업을 가리켜요: ${dep}` });
      if (refMissing(task.doc)) list.push({ level: 'warn', text: `작업 '${task.name}'의 문서가 없어요: ${task.doc}` });
    }
    if (stage.status === 'verified' && tasks.some(task => !['verified', 'done', 'finished'].includes(task.status))) list.push({ level: 'warn', text: `단계 '${stage.name}'은 검증 완료인데 안 끝난 작업이 있어요.` });
    for (const to of stage.loops ?? []) if (!stageById.has(to)) list.push({ level: 'error', text: `단계 '${stage.name}'의 되돌아감이 없는 단계를 가리켜요: ${to}` });
  }
  for (const item of [...(state.focus?.now ?? []), ...(state.focus?.next ?? [])]) if (item.task && !taskExists(item.task)) list.push({ level: 'error', text: `우선 작업 '${item.title}'이 없는 작업을 가리켜요: ${item.task}` });
  for (const entry of checks.entries) {
    if (entry.failedAgain) list.push({ level: 'error', text: `전에 고친 문제가 다시 나타났어요: ${entry.what}` });
    else if (entry.stale) list.push({ level: 'warn', text: `확인 뒤 관련 파일이 ${entry.changedSince}번 바뀌었어요: ${entry.what}` });
  }
  if (git.available && state.asOfCommit) {
    const behind = git.run('rev-list', '--count', `${state.asOfCommit}..HEAD`);
    if (behind && Number(behind) > 15) list.push({ level: 'warn', text: `로드맵 판단(state.json)이 커밋 ${behind}개 뒤처졌어요. 단계 상태를 다시 살펴볼 때예요.` });
  }
  return [...list, ...(adapterAttention ?? [])];
}

// ── build ──
// JSON.parse로 읽으므로 </script> 닫힘만 막으면 된다.
function escapeForScript(json) { return json.replace(/</g, String.fromCharCode(92) + 'u003c'); }

// 배너는 파일 하나로 열리도록 안에 넣는다. 너무 크면 넣지 않는다.
function readBanner(root, path) {
  if (!path) return null;
  const full = join(root, path);
  if (!existsSync(full) || statSync(full).size > 600 * 1024) return null;
  const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[extname(path).toLowerCase()];
  return type ? `data:${type};base64,${readFileSync(full).toString('base64')}` : null;
}

async function collect(root) {
  const directorDir = join(root, 'director');
  const project = readJsonIf(join(directorDir, 'project.json'), null);
  if (!project) throw new Error(`${directorDir}/project.json이 없어요. 먼저 init을 실행하세요.`);
  const state = readJsonIf(join(directorDir, 'state.json'), {});
  const git = makeGit(root), lastChanged = lastChangedMap(git);
  const assets = scanAssets(root, project.assets ?? {}, lastChanged);
  const ctx = makeContext(root, git, lastChanged, assets);
  let adapter = {};
  const adapterPath = join(directorDir, 'collect.mjs');
  if (existsSync(adapterPath)) {
    const module = await import(`${pathToFileURL(adapterPath).href}?t=${Date.now()}`);
    adapter = await module.default(ctx, { project, state });
  }
  for (const stage of state.stages ?? []) { const auto = adapter.stageTasks?.[stage.id]; if (auto?.length) stage.tasks = [...auto, ...(stage.tasks ?? [])]; }
  const rawChecks = readChecks(directorDir);
  const checks = summarizeChecks([...(adapter.checks ?? []), ...rawChecks], git);
  const common = readJsonIf(join(SKILL_DIR, 'assets', 'glossary.json'), {});
  const glossary = { ...common, ...readJsonIf(join(directorDir, 'glossary.json'), {}) };
  const attention = attentionList(root, state, checks, adapter.attention, git);

  // 항목이 가리키는 에셋을 거꾸로 이어 준다(에셋 상세의 '쓰이는 곳').
  const reverse = new Map();
  const walkItems = (items, trail) => {
    for (const item of items ?? []) {
      const here = [...trail, item.id];
      for (const id of item.assets ?? []) { if (!reverse.has(id)) reverse.set(id, []); reverse.get(id).push({ title: item.title, to: `#/s/${here.join('/')}` }); }
      walkItems(item.items, here);
    }
  };
  for (const section of adapter.sections ?? []) walkItems(section.items, [section.id]);
  for (const asset of assets) { const where = reverse.get(asset.id); if (where) asset.where = where; }

  // 어댑터가 쓰임 판정을 고칠 수 있으니 수는 어댑터 뒤에 센다.
  const counts = { kinds: {}, usage: { direct: 0, dynamic: 0, none: 0 }, total: assets.length, bytes: 0 };
  for (const asset of assets) { counts.kinds[asset.kind] = (counts.kinds[asset.kind] ?? 0) + 1; counts.usage[asset.usage]++; counts.bytes += asset.size; }
  return {
    engine: ENGINE_VERSION, builtAt: new Date().toISOString(),
    git: git.available ? { head: git.run('log', '-1', '--format=%h'), branch: git.run('branch', '--show-current'), date: git.run('log', '-1', '--format=%ad', '--date=short'), dirty: (git.run('status', '--porcelain') ?? '').split('\n').filter(Boolean).length } : null,
    game: { ...(project.game ?? {}), ...(adapter.game ?? {}) }, banner: readBanner(root, project.game?.banner),
    build: project.build ?? null, activity: weeklyCommits(git), trend: adapter.trend ?? null,
    links: [...(project.links ?? []), ...(adapter.links ?? [])],
    state, metrics: adapter.metrics ?? {}, sections: adapter.sections ?? [],
    decisions: [...(state.focus?.decisions ?? []), ...(adapter.decisions ?? [])], problems: [...(state.focus?.problems ?? []), ...(adapter.problems ?? [])],
    recent: recentCommits(git, project.recentCommits ?? 30), checks: checks.entries, quality: adapter.quality ?? {},
    assets, assetCounts: counts, assetConfig: project.assets ?? {}, glossary, attention,
  };
}

async function build(root, flags) {
  const directorDir = join(root, 'director'), outDir = join(directorDir, 'out');
  const data = await collect(root);
  mkdirSync(outDir, { recursive: true });
  // 만들어진 결과는 PC마다 다시 만들 수 있으니 git에 넣지 않는다(여러 세션이 함께 일해도 충돌 없음).
  if (!existsSync(join(outDir, '.gitignore'))) writeFileSync(join(outDir, '.gitignore'), '*\n');
  const thumbsDir = join(outDir, 'thumbs');
  if (existsSync(thumbsDir)) {
    const names = new Set(readdirSync(thumbsDir));
    for (const asset of data.assets) {
      const base = createHash('sha1').update(asset.path).digest('hex').slice(0, 12);
      const name = ['.webp', '.jpg', '.png'].map(ext => base + ext).find(candidate => names.has(candidate));
      if (name) asset.thumb = `thumbs/${name}`;
    }
  }
  const template = readFileSync(join(SKILL_DIR, 'assets', 'dashboard.html'), 'utf8');
  const html = template.replace('__DIRECTOR_DATA__', () => escapeForScript(JSON.stringify(data))).replace('__DIRECTOR_TITLE__', () => `${data.game.title ?? '게임'} 개발 현황`.replace(/</g, '&lt;'));
  const output = join(outDir, 'dashboard.html');
  writeFileSync(output, html);
  console.log(`대시보드 생성: ${posix(relative(root, output))} (${Math.round(html.length / 1024)}KB, 에셋 ${data.assets.length}개, 살펴볼 것 ${data.attention.length}개)`);
  if (flags.open) openFile(output);
  return data;
}
function openFile(path) {
  const os = platform();
  if (os === 'win32') spawn('cmd', ['/c', 'start', '', path], { detached: true, stdio: 'ignore' }).unref();
  else spawn(os === 'darwin' ? 'open' : 'xdg-open', [path], { detached: true, stdio: 'ignore' }).unref();
}

// ── check: 만들지 않고 살펴볼 것만 출력 ──
async function check(root) {
  const data = await collect(root);
  if (!data.attention.length) { console.log('살펴볼 것 없음.'); return 0; }
  for (const item of data.attention) console.log(`${item.level === 'error' ? '[고칠 것]' : '[살펴볼 것]'} ${item.text}`);
  return data.attention.some(item => item.level === 'error') ? 1 : 0;
}

// ── record: 검증 결과 한 줄 남기기 ──
function record(root, flags) {
  for (const need of ['key', 'what', 'result']) if (!flags[need]) throw new Error(`record에는 --${need}가 필요해요.`);
  if (!['pass', 'fail', 'partial'].includes(flags.result)) throw new Error('--result는 pass · fail · partial 중 하나예요.');
  const git = makeGit(root);
  const list = value => (typeof value === 'string' ? value.split(',').map(s => s.trim()).filter(Boolean) : undefined);
  const entry = { key: flags.key, what: flags.what, kind: flags.kind ?? 'manual', result: flags.result, date: typeof flags.date === 'string' ? flags.date : new Date().toISOString().slice(0, 10), commit: typeof flags.commit === 'string' ? flags.commit : git.available ? git.run('log', '-1', '--format=%h') : undefined, area: flags.area, paths: list(flags.paths), issues: flags.issues, notChecked: flags['not-checked'], source: flags.source };
  const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined && v !== true));
  // 안 커밋한 파일을 확인했으면 그 파일을 담을 다음 커밋은 '확인 뒤 바뀜'이 아니다.
  if (typeof flags.commit !== 'string' && git.available && clean.paths?.length && git.run('status', '--porcelain', '--', ...clean.paths)) clean.uncommitted = true;
  const line = JSON.stringify(clean);
  mkdirSync(join(root, 'director'), { recursive: true });
  appendFileSync(join(root, 'director', 'checks.jsonl'), `${line}\n`);
  console.log(`기록함: ${flags.key} = ${flags.result}`);
}

// ── run: 시간·로그 한도와 반복 실패 차단을 건 검사 실행 ──
const failureLine = /(error|fail|not ok|assert|exception|실패|오류|timeout|시간 초과)/i;
function signature(text) {
  const lines = text.split('\n').filter(line => failureLine.test(line)).slice(-6).map(line => line.replace(/\d+/g, '#').trim()).join('\n');
  return lines ? createHash('sha1').update(lines).digest('hex').slice(0, 10) : 'no-failure-line';
}
async function runBudgeted(root, flags, command) {
  if (!command.length) throw new Error('실행할 명령을 -- 뒤에 적으세요.');
  const project = readJsonIf(join(root, 'director', 'project.json'), {}), budgets = project.testing?.budgets ?? {};
  const key = flags.key ?? command.join(' ').replace(/[^\w-]+/g, '_').slice(-60);
  const budgetSec = Number(flags.budget ?? budgets.defaultSec ?? 300), maxRepeat = Number(budgets.sameFailureLimit ?? 3), logKB = Number(budgets.logKB ?? 256), tailLines = Number(budgets.tailLines ?? 30);
  const outDir = join(root, 'director', 'out'), runsPath = join(outDir, 'runs.jsonl');
  mkdirSync(join(outDir, 'logs'), { recursive: true });
  if (!existsSync(join(outDir, '.gitignore'))) writeFileSync(join(outDir, '.gitignore'), '*\n');
  const runs = existsSync(runsPath) ? readFileSync(runsPath, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)).filter(r => r.key === key) : [];
  const recent = runs.slice(-maxRepeat);
  if (!flags.force && recent.length === maxRepeat && recent.every(r => !r.ok && r.sig === recent[0].sig)) {
    console.log(`[멈춤] '${key}'가 같은 모양으로 ${maxRepeat}번 연속 실패했어요. 다시 돌리지 말고 원인을 분석하거나 접근을 바꾸거나 사용자에게 보고하세요.\n마지막 로그: ${recent[recent.length - 1].log}\n정말 다시 돌리려면 --force.`);
    return 3;
  }
  const started = Date.now();
  // 인자가 여럿이면 셸에 넘기며 공백·괄호가 풀리지 않게 묶는다.
  const line = command.length === 1 ? command[0] : command.map(arg => (/^[A-Za-z0-9_./:=@%+-]+$/.test(arg) ? arg : JSON.stringify(arg))).join(' ');
  const child = spawn(line, { cwd: root, shell: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...(project.testing?.env ?? {}) } });
  let head = '', tail = '', dropped = 0;
  const limit = logKB * 1024;
  const take = chunk => {
    const text = chunk.toString('utf8');
    if (head.length < limit / 4) head += text;
    else { tail += text; if (tail.length > limit) { dropped += tail.length - limit; tail = tail.slice(-limit); } }
  };
  child.stdout.on('data', take); child.stderr.on('data', take);
  let timedOut = false;
  const kill = () => { if (platform() === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' }); else child.kill('SIGKILL'); };
  const timer = setTimeout(() => { timedOut = true; kill(); }, budgetSec * 1000);
  const code = await new Promise(done => child.on('close', done));
  clearTimeout(timer);
  const seconds = Math.round((Date.now() - started) / 1000), ok = code === 0 && !timedOut;
  const text = head + (dropped ? `\n… (${Math.round(dropped / 1024)}KB 생략) …\n` : '') + tail;
  const logPath = join(outDir, 'logs', `${key.replace(/[^\w-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  writeFileSync(logPath, text);
  const relLog = posix(relative(root, logPath)), sig = timedOut ? 'timeout' : ok ? 'ok' : signature(text);
  appendFileSync(runsPath, `${JSON.stringify({ key, ok, sig, seconds, log: relLog, at: new Date().toISOString() })}\n`);
  console.log(text.split('\n').slice(-tailLines).join('\n'));
  console.log(`\n[${ok ? '통과' : timedOut ? `시간 초과(${budgetSec}초)` : `실패(코드 ${code})`}] ${key} · ${seconds}초 · 전체 로그 ${relLog}`);
  const sameBefore = [...runs].reverse().findIndex(r => r.ok || r.sig !== sig);
  const repeat = ok ? 0 : (sameBefore < 0 ? runs.length : sameBefore) + 1;
  if (repeat >= 2) console.log(`[주의] 같은 모양의 실패 ${repeat}번째예요(${maxRepeat}번이면 멈춥니다). 같은 수정을 반복하지 말고 원인을 먼저 찾으세요.`);
  if (flags.record) record(root, { key, what: typeof flags.what === 'string' ? flags.what : command.join(' '), kind: flags.kind ?? 'auto', result: ok ? 'pass' : 'fail', area: flags.area, paths: flags.paths, issues: ok ? undefined : `${timedOut ? '시간 초과' : `실패 코드 ${code}`} · 로그 ${relLog}` });
  return ok ? 0 : 1;
}

// ── suggest: 바뀐 파일에 맞는 검사만 고른다 ──
function suggest(root, flags) {
  const project = readJsonIf(join(root, 'director', 'project.json'), {}), git = makeGit(root);
  const rules = project.testing?.rules ?? [];
  const since = typeof flags.since === 'string' ? flags.since : 'HEAD';
  const changed = [...new Set([...(git.run('diff', '--name-only', since) ?? '').split('\n'), ...(git.run('ls-files', '--others', '--exclude-standard') ?? '').split('\n')])].filter(Boolean).filter(path => !path.startsWith('director/'));
  const picked = rules.filter(rule => changed.some(path => (rule.when ?? []).some(pattern => new RegExp(pattern).test(path))));
  console.log(`바뀐 파일 ${changed.length}개${since === 'HEAD' ? ' (커밋 안 된 것 기준)' : ` (${since} 이후)`}.`);
  if (!changed.length) { console.log('검사할 변경이 없어요.'); return; }
  for (const rule of project.testing?.always ?? []) console.log(`항상: ${rule.cmd}  — ${rule.why ?? ''}`);
  for (const rule of picked) console.log(`[${rule.kind ?? '검사'}] ${rule.cmd}  — ${rule.why ?? ''} (예산 ${rule.budgetSec ?? project.testing?.budgets?.defaultSec ?? 300}초)`);
  if (!picked.length) console.log('맞는 규칙이 없어요. 변경 내용을 보고 가장 가까운 검사 하나만 고르세요.');
  if (project.testing?.note) console.log(`\n참고: ${project.testing.note}`);
}

// ── init / install ──
const STARTER_PROJECT = title => ({
  engine: ENGINE_VERSION,
  game: { title, genre: '미정', concept: '미정', goal: '미정', audience: '미정', fun: [], status: '관리 체계를 막 도입했어요.' },
  assets: { roots: [], scan: ['src'], exclude: [], limits: { sizeKB: { model: 2048, image: 2048, audio: 2048 }, triangles: 50000 } },
  links: [], recentCommits: 30,
  testing: { budgets: { defaultSec: 300, sameFailureLimit: 3, logKB: 256, tailLines: 30 }, always: [], rules: [] },
});
const STARTER_STATE = { asOf: null, asOfCommit: null, phases: [{ id: 'plan', name: '기획' }, { id: 'make', name: '만들기' }, { id: 'polish', name: '다듬기' }, { id: 'ship', name: '확인·공개' }], stages: [], domains: [], focus: { now: [], next: [], problems: [], blockers: [], decisions: [] }, mismatches: [] };
function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name === 'out' || entry.name === 'node_modules') continue;
    const source = join(from, entry.name), target = join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target); else copyFileSync(source, target);
  }
}
function init(root, flags) {
  const directorDir = join(root, 'director');
  mkdirSync(directorDir, { recursive: true });
  const created = [];
  const writeNew = (name, content) => { const path = join(directorDir, name); if (existsSync(path)) return; writeFileSync(path, content); created.push(`director/${name}`); };
  writeNew('project.json', `${JSON.stringify(STARTER_PROJECT(typeof flags.title === 'string' ? flags.title : basename(root)), null, 2)}\n`);
  writeNew('state.json', `${JSON.stringify(STARTER_STATE, null, 2)}\n`);
  writeNew('glossary.json', '{}\n');
  writeNew('collect.mjs', readFileSync(join(SKILL_DIR, 'assets', 'collect.example.mjs'), 'utf8'));
  if (readdirSync(root).some(name => /^(\.?eslint|biome)/.test(name))) console.log('참고: 린트 도구가 있어요. director/와 .claude/를 검사 대상에서 빼 주세요. 자동으로 고치지 않아요.');
  // 스킬을 프로젝트에도 넣어 두면 git으로 받은 다른 PC에서도 그대로 돌아간다.
  if (!flags['no-vendor']) {
    const target = join(root, '.claude', 'skills', SKILL_NAME);
    if (resolve(target) !== SKILL_DIR) { copyTree(SKILL_DIR, target); created.push(`.claude/skills/${SKILL_NAME}/`); }
    const packagePath = join(root, 'package.json');
    if (existsSync(packagePath)) {
      const raw = readFileSync(packagePath, 'utf8'), pkg = JSON.parse(raw);
      if (!pkg.scripts?.dashboard) {
        pkg.scripts = { ...pkg.scripts, dashboard: `node .claude/skills/${SKILL_NAME}/scripts/director.mjs build --open` };
        writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
        created.push('package.json의 dashboard 명령');
      }
    }
  }
  console.log(created.length ? `만들었어요:\n- ${created.join('\n- ')}` : '이미 준비되어 있어요. 덮어쓴 파일은 없어요.');
}
function install(flags) {
  const targets = [join(homedir(), '.claude', 'skills', SKILL_NAME), join(homedir(), '.codex', 'skills', SKILL_NAME)];
  for (const target of targets) {
    if (resolve(target) === SKILL_DIR) { console.log(`그대로: ${target}`); continue; }
    if (!existsSync(dirname(target)) && !flags.force) { console.log(`건너뜀(폴더 없음): ${dirname(target)}`); continue; }
    copyTree(SKILL_DIR, target);
    console.log(`설치: ${target}`);
  }
}

// ── 시작 ──
const { flags, positional, rest } = parseArgs(process.argv.slice(2));
const command = positional[0] ?? 'build';
const root = resolve(typeof flags.root === 'string' ? flags.root : process.cwd());
try {
  if (command === 'build') await build(root, flags);
  else if (command === 'check') process.exitCode = await check(root);
  else if (command === 'record') record(root, flags);
  else if (command === 'run') process.exitCode = await runBudgeted(root, flags, rest);
  else if (command === 'suggest') suggest(root, flags);
  else if (command === 'init') init(root, flags);
  else if (command === 'install') install(flags);
  else { console.error(`모르는 명령: ${command}\n쓸 수 있는 명령: init build check record run suggest install`); process.exitCode = 2; }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
