import asyncio
import os
import re
import shutil
import stat
from pathlib import Path

SKIP = {'.git', '.codex', '.venv', 'node_modules', '__pycache__', '.tmp'}
GIT = {
    'status': ['status', '--short', '--branch'],
    'diff': ['diff', '--no-ext-diff', '--no-textconv'],
    'staged': ['diff', '--cached', '--no-ext-diff', '--no-textconv'],
    'stats': ['diff', '--stat', 'HEAD'],
    'log': ['log', '-35', '--oneline', '--decorate'],
    'branches': ['branch', '-vv'],
    'stage': ['add'], 'unstage': ['restore', '--staged'], 'restore': ['restore'],
    'switch': ['switch'], 'create': ['switch', '-c'], 'worktree': ['worktree', 'add'],
    'commit': ['commit', '-m'],
}


def inputs(p):
    items = [{"type": "text", "text": p["text"]}] if p['text'] else []
    for url in p.get('images', []):
        if not re.fullmatch(r'data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*', url):
            raise ValueError('Image format')
        items.append({'type': 'image', 'url': url})
    return items


def project(value):
    path = Path(value)
    if not path.is_absolute() or str(path).startswith('\\\\'):
        raise ValueError('Local project path')
    path = path.resolve(strict=True)
    if not path.is_dir() or '.codex' in str(path).lower().split(os.sep):
        raise ValueError('Project')
    return path


def local(root, name):
    path = (root / name).resolve()
    rel = path.relative_to(root)
    if {s.lower() for s in rel.parts} & {'.codex', '.git'}:
        raise ValueError('Protected path')
    return path


def files(root, name, query):
    folder = local(root, name)
    if not folder.is_dir():
        raise ValueError('Folder')
    result = []
    for base, dirs, names in os.walk(folder):
        def allowed(s):
            path = Path(base) / s
            try:
                attrs = getattr(path.lstat(), 'st_file_attributes', 0)
                return s.lower() not in SKIP and not attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT
            except OSError:
                return False
        dirs[:] = [s for s in dirs if allowed(s)]
        for s in sorted(dirs) + sorted(names):
            if query not in s.lower() or not allowed(s):
                continue
            result.append([str((Path(base)/s).relative_to(root)), s in dirs])
            if len(result) >= 300:
                return result
        if not query:
            break
    return result


def git_args(root, op, arg):
    args = ['git', '--no-pager', '--literal-pathspecs', *GIT[op]]
    if op in ('stage', 'unstage', 'restore'):
        path = local(root, arg)
        if path.is_dir() or not arg:
            raise ValueError('File')
        args.extend(['--', str(path.relative_to(root))])
    if op in ('switch', 'create', 'worktree'):
        if not re.fullmatch('[a-zA-Z0-9_][a-zA-Z0-9_./-]*', arg) or '..' in arg:
            raise ValueError('Branch')
        if op == 'worktree':
            args.extend(['-b', arg, str(root.with_name(root.name+'-'+arg.replace('/', '-')))])
        else:
            args.append(arg)
    if op == 'commit':
        args.append(arg)
    return args


async def workspace(call, p):
    op, arg = p['op'], p.get('arg', '').strip()
    if op == 'terminate':
        return await call('command/exec/terminate', {'processId': p['process']})
    root = project(p['cwd'])
    if op == 'files':
        return await asyncio.to_thread(files, root, arg, p.get('query', '').lower())
    if op == 'explorer':
        folder = local(root, arg)
        if not folder.is_dir():
            raise ValueError('Folder')
        os.startfile(str(folder), 'explore')
        return
    if op == 'skills':
        data = await call('skills/list', {'cwds': [str(root)]})
        return [s['name'] for entry in data['data'] for s in entry['skills'] if s.get('enabled', True)]
    params = dict(cwd=str(root), timeoutMs=75000, outputBytesCap=512000)
    if op == 'terminal':
        command = ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', arg]
        params.update(processId=p['process'], streamStdoutStderr=True)
    elif op in ('issue', 'pr'):
        command = ['gh', op, 'list', '--json', 'number,title,url']
    elif op in ('issueView', 'prView', 'prDiff'):
        command = ['gh', 'issue' if op == 'issueView' else 'pr',
                   'diff' if op == 'prDiff' else 'view', str(int(arg))]
        if op != 'prDiff':
            command.append('--comments')
    else:
        command = git_args(root, op, arg)
    command[0] = shutil.which(command[0]) or command[0]
    return await call('command/exec', dict(params, command=command))
