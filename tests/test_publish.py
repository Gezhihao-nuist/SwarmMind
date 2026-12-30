"""No external traffic. Test public release isolation and fail-closed publication."""
import hashlib
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from ops import sync_github as publish


class GuardTests(unittest.TestCase):
    def test_unexpected_identity(self):
        with patch.object(publish, 'metadata', return_value={'login': 'someone-else'}) as api:
            with self.assertRaisesRegex(ValueError, 'account'):
                publish.ensure_repo()
            api.assert_called_once_with('user')

    def test_repository_visibility(self):
        meta = dict(full_name='Gezhihao-nuist/SwarmMind', private=False, permissions={'push': True})
        user = {'login': 'Gezhihao-nuist'}
        with patch.object(publish, 'metadata', side_effect=[user, meta]):
            publish.ensure_repo()
        for edit in [dict(private=True), dict(fork=True), dict(archived=True),
                     dict(permissions={}), dict(full_name='other/project')]:
            with patch.object(publish, 'metadata', side_effect=[user, {**meta, **edit}]):
                with self.assertRaises(ValueError):
                    publish.ensure_repo()

    def test_no_creation_or_upload_on_api_error(self):
        for code in [403, 404, 500]:
            with patch.object(publish, 'metadata', side_effect=subprocess.CalledProcessError(code, ['gh'])) as api:
                with self.assertRaises(subprocess.CalledProcessError):
                    publish.ensure_repo()
                api.assert_called_once_with('user')

    @unittest.skipUnless(shutil.which('git'), 'Git required for local atomic publication')
    def test_public_history_and_atomic_round_trip(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            source, dst, remote = root/'development', root/'staging', root/'origin.git'
            git = publish.git
            for folder in (source, dst):
                folder.mkdir()
                git(folder, 'init', '-q', '-b', 'main')
                git(folder, 'config', 'core.autocrlf', 'false')
            git(root, 'init', '-q', '--bare', str(remote))
            git(dst, 'remote', 'add', 'origin', remote.as_posix())
            check = dst/publish.WORKFLOW
            check.parent.mkdir(parents=True)
            check.write_bytes(b'public workflow')
            git(dst, 'add', '.')
            git(dst, 'commit', '-qm', 'public history')
            git(dst, 'push', '-q', 'origin', 'main')
            base = git(dst, 'rev-parse', 'HEAD').decode().strip()
            manuscript = source/'docs'/'答辩讲稿.md'
            manuscript.parent.mkdir()
            manuscript.write_bytes(b'local manuscript')
            for ref in [publish.tag(i) for i in range(3, 9)]+['v0.8.0-rc.2']:
                (source/'README.md').write_bytes(ref.encode())
                names = ['README.md', 'docs/答辩讲稿.md']
                manifest = ''.join(hashlib.sha256((source/n).read_bytes()).hexdigest()+'  '+n+'\n' for n in names)
                (source/'SHA256SUMS').write_bytes(manifest.encode())
                git(source, 'add', '.')
                git(source, 'commit', '-qm', ref)
                git(source, 'tag', ref)
            secret = git(source, 'rev-parse', 'HEAD:docs/答辩讲稿.md').strip()
            with patch.multiple(publish, ROOT=source, URL=remote.as_posix(), V2=base, BASE=base), \
                    patch.object(publish, 'ensure_repo'), patch('builtins.print'):
                publish.build(dst, 8, False)
                self.assertEqual(len(git(dst, 'ls-remote', '--refs', 'origin').splitlines()), 1)
                publish.build(dst, 8, True)
                publish.build(dst, 8, True)
                self.assertEqual(len(git(dst, 'ls-remote', '--refs', 'origin').splitlines()), 8)
                self.assertNotIn(secret, git(remote, 'rev-list', '--objects', '--all'))
                self.assertEqual(git(remote, 'show', 'main:README.md'), b'v0.8.0-rc.2')
                self.assertEqual(git(remote, 'show', 'v0.8.0-rc.1:README.md'), b'v0.8.0-rc.1')
                git(remote, 'update-ref', 'refs/tags/v0.3.0-rc.1', base)
                with self.assertRaisesRegex(ValueError, 'Tag conflict'):
                    publish.build(dst, 8, True)
