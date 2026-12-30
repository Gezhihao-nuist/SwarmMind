"""Build audited public release trees without importing any private Git history.

Run from a tagged development checkout. The destination must be a separate clone
of the public repository. Worktree/index stay untouched. No network writes unless
--publish is explicitly specified. Keep GitHub's checked-in workflow unchanged.
"""
from pathlib import Path
import argparse
import json
import hashlib
import os
import re
import subprocess as sp

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://github.com/Gezhihao-nuist/SwarmMind.git'
BASE = '983f98a68d24dd47a31dfc3cf824919842d65cd1'
V2 = '9779b03351b7f2d4756410a278feeaa4a801444d'
PRIVATE = {'docs/毕业论文初稿.docx', 'docs/毕业论文初稿.pdf', 'docs/答辩讲稿.md'}
WORKFLOW = '.github/workflows/check.yml'
ENV = dict(os.environ, GIT_TERMINAL_PROMPT='0', GIT_NO_REPLACE_OBJECTS='1',
           GIT_AUTHOR_NAME='SwarmMind Engineering', GIT_AUTHOR_EMAIL='engineering@swarmmind.invalid',
           GIT_COMMITTER_NAME='SwarmMind Engineering', GIT_COMMITTER_EMAIL='engineering@swarmmind.invalid')


def git(repo, *cmd, raw=None, extra=None):
    return sp.check_output(['git', '-C', str(repo), *cmd], input=raw, env={**ENV, **(extra or {})})


def check(ok, message):
    if not ok:
        raise ValueError(message)


def tree(repo, ref):
    out = {}
    for item in git(repo, 'ls-tree', '-rz', ref).split(b'\0'):
        if item:
            head, name = item.split(b'\t', 1)
            mode, kind, oid = head.decode().split()
            check(kind == 'blob' and mode in ('100644', '100755'), name)
            out[name.decode()] = mode, oid
    return out


def sanitize(name, data):
    if name in ('README.md', 'docs/ACCEPTANCE.md', 'docs/使用手册.md'):
        s = data.decode()
        s = re.sub(r'^- \*\*论文与答辩\*\*.*$', '', s, flags=re.M)
        s = s.replace('[可编辑稿](毕业论文初稿.docx)、[打印稿](毕业论文初稿.pdf)、[讲稿](答辩讲稿.md)、', '')
        s = s.replace(' 和 [讲稿](答辩讲稿.md)', '')
        check('毕业论文初稿.' not in s and '答辩讲稿.md' not in s, name)
        data = s.encode()
    return data


def tag(i):
    return 'v0.%d.0-rc.1' % i


def releases(end):
    """Order all sealed candidates of each numbered version, retaining older tags."""
    names = git(ROOT, 'tag', '--list', 'v0.*.0-rc.*').decode().splitlines()
    for i in range(3, end+1):
        pattern = re.escape(tag(i)[:-1])+r'([1-9][0-9]*)'
        numbers = sorted(int(m.group(1)) for name in names if (m := re.fullmatch(pattern, name)))
        check(numbers and numbers == list(range(1, len(numbers)+1)), 'Missing release tag W%d' % i)
        for n in numbers:
            yield i, tag(i)[:-1]+str(n)


def metadata(endpoint):
    return json.loads(sp.check_output(['gh', 'api', endpoint], env=ENV))


def ensure_repo():
    check(metadata('user').get('login') == 'Gezhihao-nuist', 'Wrong GitHub account')
    repo = metadata('repos/Gezhihao-nuist/SwarmMind')
    check(repo.get('full_name') == 'Gezhihao-nuist/SwarmMind' and repo.get('private') is False and
          not repo.get('archived') and not repo.get('fork') and repo.get('permissions', {}).get('push'),
          'Expected writable owner public repository')


def build(dst, end, publish):
    check(dst != ROOT and git(dst, 'remote', 'get-url', 'origin').decode().strip() == URL, 'Wrong destination')
    check(git(dst, 'remote', 'get-url', '--push', '--all', 'origin').decode().strip() == URL, 'Wrong push URL')
    check(Path(git(dst, 'rev-parse', '--show-toplevel').decode().strip()).resolve() == dst, 'Separate clone required')
    check(end >= 8, 'Expected W08 or newer')
    workflow = git(dst, 'show', BASE+':'+WORKFLOW)
    targets = {}
    parent = V2
    main_chain = [BASE]
    seen = {}
    blocked = set()
    for i, ref in releases(end):
        files = tree(ROOT, ref)
        blocked.update(v for k, (_, v) in files.items() if k in PRIVATE)
        if ref == tag(7):
            targets[ref] = parent = BASE
            continue
        src = git(ROOT, 'show', ref+':SHA256SUMS').decode().splitlines()
        source = {l.split('  ', 1)[1]: l.split('  ', 1)[0] for l in src}
        check(set(source) == set(files)-{'SHA256SUMS'}, ref+' manifest mismatch')
        index = []
        hashes = {}
        def add(name, mode, oid):
            index.append((mode+' blob '+oid+'\t'+name+'\0').encode())
        def put(data):
            return git(dst, 'hash-object', '-w', '--stdin', raw=data).decode().strip()
        with sp.Popen(['git', '-C', str(ROOT), 'cat-file', '--batch'], stdin=sp.PIPE, stdout=sp.PIPE) as proc:
            try:
                for path, (mode, sha) in files.items():
                    if path in PRIVATE or path == 'SHA256SUMS':
                        continue
                    check(not re.search(r'论文|讲稿|答辩|\.env|\.pem$|\.(docx?|pdf|pptx?|pages|zip|bundle|key|odt|rar|7z)$', path, re.I), path)
                    check(not path.startswith('.github/') or path == WORKFLOW, path)
                    if (path, sha) not in seen:
                        proc.stdin.write(sha.encode()+b'\n')
                        proc.stdin.flush()
                        oid, kind, size = proc.stdout.readline().split()
                        check(oid.decode() == sha and kind == b'blob', path)
                        data = proc.stdout.read(int(size))
                        check(proc.stdout.read(1) == b'\n', path)
                        def digest(b):
                            if path.endswith('.cmd'):
                                b = b.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
                            return hashlib.sha256(b).hexdigest()
                        orig = digest(data)
                        data = workflow if path == WORKFLOW else sanitize(path, data)
                        check(not re.search(rb'gh[pousr]_[a-zA-Z0-9]{30,}|-----BEGIN (?:RSA |OPENSSH )?PRIVATE KEY-----', data), path)
                        seen[path, sha] = (put(data), digest(data), orig)
                    public_id, hashes[path], orig = seen[path, sha]
                    check(source[path] == orig, ref+' source hash mismatch '+path)
                    add(path, mode, public_id)
            finally:
                proc.stdin.close()
        check(proc.returncode == 0, ref)
        manifest = ''.join(hashes[k]+'  '+k+'\n' for k in sorted(hashes))
        add('SHA256SUMS', '100644', put(manifest.encode()))
        env = {'GIT_INDEX_FILE': str(dst/'.git'/'public-build-index')}
        git(dst, 'read-tree', '--empty', extra=env)
        git(dst, 'update-index', '-z', '--index-info', raw=b''.join(index), extra=env)
        obj = git(dst, 'write-tree', extra=env).decode().strip()
        date = git(ROOT, 'log', '-1', '--format=%aI', ref).decode().strip()
        branch = 'refs/remotes/origin/versions/'+ref
        remote = git(dst, 'for-each-ref', '--format=%(objectname)', branch, 'refs/tags/'+ref).decode().splitlines()
        if remote:
            check(len(set(remote)) == 1, 'Conflicting versions '+ref)
            sha = remote[0]
            check(git(dst, 'rev-parse', sha+'^{tree}').decode().strip() == obj, 'Published tree differs '+ref)
            check(git(dst, 'rev-parse', sha+'^').decode().strip() == parent, 'Unexpected parent '+ref)
        else:
            sha = git(dst, 'commit-tree', obj, '-p', parent, '-m', 'SwarmMind W%02d · %s · simulation, tests and records' % (i, ref),
                      extra={'GIT_AUTHOR_DATE': date, 'GIT_COMMITTER_DATE': date}).decode().strip()
        targets[ref] = parent = sha
        if i >= 7:
            main_chain.append(sha)
        print(ref, len(hashes), sha, obj, flush=True)
    refs = {'refs/tags/'+name: sha for name, sha in targets.items()}
    refs['refs/heads/main'] = parent
    reachable = git(dst, 'rev-list', '--objects', *refs.values())
    for item in blocked | PRIVATE:
        check(item.encode() not in reachable, 'Private data in public tree')
    for ref, sha in refs.items():
        git(dst, 'update-ref', 'refs/preview/'+ref[5:], sha)
    print('Excluded', len(blocked), 'distinct private objects. Checked', len(refs), 'references.')
    if publish:
        ensure_repo()
        before = {r: s for s, r in (x.split() for x in git(dst, 'ls-remote', '--refs', 'origin').decode().splitlines())}
        check(before['refs/heads/main'] in main_chain, 'Unexpected main history')
        for ref, sha in refs.items():
            if ref.startswith('refs/tags/'):
                check(before.get(ref, sha) == sha, 'Tag conflict '+ref)
        git(dst, '-c', 'http.version=HTTP/1.1', '-c', 'http.postBuffer=52428800', '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential',
            'push', '--quiet', '--atomic', '--no-follow-tags', 'origin', *(sha+':'+r for r, sha in refs.items()))
        actual = {r: s for s, r in (x.split() for x in git(dst, 'ls-remote', '--refs', 'origin').decode().splitlines())}
        check(all(actual.get(ref) == sha for ref, sha in refs.items()), 'Remote mismatch')
        print('Verified public main and all submitted tags.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('destination', type=Path, help='Fresh public clone of Gezhihao-nuist/SwarmMind')
    parser.add_argument('--through', type=int, default=13)
    parser.add_argument('--publish', action='store_true')
    args = parser.parse_args()
    build(args.destination.resolve(), args.through, args.publish)
