import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from ops import sync_github as publish


class GuardTests(unittest.TestCase):
    def test_unexpected_identity(self):
        with patch.object(publish, "gh", return_value="someone-else"):
            with self.assertRaises(RuntimeError):
                publish.ensure_repo()

    def test_repository_visibility(self):
        meta = dict(full_name=publish.REPO, private=True, permissions={"push":True})
        publish.check_repo(meta)
        for edit in [dict(private=False),dict(fork=True),dict(archived=True),
                     dict(permissions={}),dict(full_name="other/project")]:
            with self.assertRaises(RuntimeError):
                publish.check_repo({**meta, **edit})

    def test_only_create_after_not_found(self):
        meta = dict(full_name=publish.REPO, private=True, permissions={"push":True})
        for reason in ["HTTP 404", "HTTP 403", "connect timeout"]:
            with patch.object(publish, "gh", side_effect=[publish.OWNER,"",json.dumps(meta)]) as gh, \
                    patch.object(publish,"run", return_value=subprocess.CompletedProcess([],1,"",reason)):
                if reason == "HTTP 404":
                    publish.ensure_repo()
                    gh.assert_any_call("repo","create",publish.REPO,"--private")
                else:
                    with self.assertRaises(RuntimeError):
                        publish.ensure_repo()
                    self.assertEqual(gh.call_count,1)

    @unittest.skipUnless(shutil.which("git"), "Git required for local push smoke test")
    def test_local_atomic_round_trip(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name).resolve()
            working,remote=root/"sample",root/"origin.git"
            working.mkdir()
            with patch.object(publish,"ROOT",working), patch.object(publish,"URL",str(remote)), \
                    patch.object(publish,"ensure_repo"), patch("builtins.print"):
                git=publish.git
                git("init","-b","main")
                git("init","--bare",str(remote))
                git("remote","add","origin",str(remote))
                for i,ref in enumerate(publish.TAGS):
                    git("-c","user.name=fixture","-c","user.email=local@example.invalid",
                        "commit","--allow-empty","-m",str(i))
                    git("tag",ref.split("/")[-1])
                publish.sync()
                publish.sync()
                self.assertEqual(len(git("ls-remote","--refs","origin").splitlines()),1+len(publish.TAGS))
                git("tag","-f",publish.TAGS[0].split("/")[-1],"HEAD")
                with self.assertRaisesRegex(RuntimeError,"标签"):
                    publish.sync()
