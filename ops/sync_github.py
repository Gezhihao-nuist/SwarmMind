"""Publish only the project main branch and its release tags via the owner's GitHub CLI."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
OWNER = "Gezhihao-nuist"
REPO = OWNER + "/SwarmMind"
URL = "https://github.com/" + REPO + ".git"
TAGS = ["refs/tags/v0.1.0-rc.1", "refs/tags/v0.2.0-rc.1", "refs/tags/v0.3.0-rc.1", "refs/tags/v0.4.0-rc.1", "refs/tags/v0.5.0-rc.1", "refs/tags/v0.6.0-rc.1", "refs/tags/v0.7.0-rc.1"]
MAIN = "refs/heads/main"
ENV = dict(os.environ, GH_HOST="github.com", GIT_TERMINAL_PROMPT="0", GH_PROMPT_DISABLED="1")


def run(*cmd, allow_failure=False):
    p = subprocess.run(cmd, cwd=ROOT, env=ENV, encoding="utf-8", errors="replace",
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=150)
    if p.returncode and not allow_failure:
        raise RuntimeError(f"{cmd[0]} 操作失败，检查网络、身份、工作流写入权限和仓库状态。")
    return p


def gh(*args):
    return run("gh", *args).stdout.strip()


def git(*args):
    return run("git", "-c", "credential.helper=", "-c",
               "credential.helper=!gh auth git-credential", *args).stdout.strip()


def check_repo(meta):
    if (meta.get("full_name", "").lower() != REPO.lower() or meta.get("private") is not True
            or meta.get("archived") or meta.get("fork") or not meta.get("permissions", {}).get("push")):
        raise RuntimeError("目标必须是本人可写的同名私有独立仓库。")


def ensure_repo():
    if gh("api", "user", "--jq", ".login").lower() != OWNER.lower():
        raise RuntimeError("当前 GitHub CLI 登录账号与目标不一致。")
    path = "repos/" + REPO
    result = run("gh", "api", path, allow_failure=True)
    if result.returncode:
        if "HTTP 404" not in result.stderr:
            raise RuntimeError("无法查询仓库，未执行创建。")
        gh("repo", "create", REPO, "--private")
    check_repo(json.loads(gh("api", path)))


def sync():
    if git("branch", "--show-current") != "main" or git("status", "--porcelain"):
        raise RuntimeError("请先确认 main 分支工作区干净。")
    if git("remote", "get-url", "origin") != URL or git("remote", "get-url", "--push", "--all", "origin") != URL:
        raise RuntimeError("origin 地址不符。")
    expected = {ref: git("rev-parse", "--verify", ref) for ref in [MAIN, *TAGS]}
    ensure_repo()
    def remote():
        return {ref: sha for sha, ref in (line.split() for line in
                git("ls-remote", "--refs", "origin").splitlines())}
    before = remote()
    if before and MAIN not in before:
        raise RuntimeError("远端非空且缺少 main，停止同步。")
    if MAIN in before and run("git", "merge-base", "--is-ancestor", before[MAIN], MAIN,
                              allow_failure=True).returncode:
        raise RuntimeError("远端 main 存在未知历史，停止同步。")
    if any(key in before and before[key] != expected[key] for key in TAGS):
        raise RuntimeError("标签有冲突，停止同步。")
    refs = [ref+":"+ref for ref in expected]
    git("push", "--atomic", "--no-follow-tags", "origin", *refs)
    after = remote()
    if any(after.get(ref) != sha for ref, sha in expected.items()):
        raise RuntimeError("远端校验失败，请检查各引用。")
    print("已核对 main 和七个标签", expected[MAIN], "https://github.com/"+REPO)


if __name__ == "__main__":
    if not shutil.which("gh"):
        sys.exit("未找到 GitHub CLI。请安装官方 gh 后登录目标账号，详见 ops/README.md。")
    try:
        sync()
    except (RuntimeError, OSError, ValueError, subprocess.TimeoutExpired) as exc:
        sys.exit("同步未确认完成：" + str(exc))
