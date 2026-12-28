"""Build a portable offline copy from a clean tagged checkout, without Git internals."""
from pathlib import Path
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app import VERSION


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def main():
    tag = 'v'+VERSION
    if git('status', '--porcelain') or git('rev-parse', 'HEAD') != git('rev-parse', tag+'^{commit}'):
        raise SystemExit('Use a clean release checkout at '+tag)
    subprocess.run([sys.executable, '-B', str(ROOT/'ops/preflight.py')], check=True)
    files = [p.decode() for p in git('ls-files', '-z').split(b'\0') if p]
    manifest = (ROOT/'SHA256SUMS').read_text('utf8').splitlines()
    if sorted(files) != sorted(['SHA256SUMS']+[line.split('  ',1)[1] for line in manifest]):
        raise SystemExit('Manifest and tracked files differ')
    folder = ROOT/'dist'
    folder.mkdir(exist_ok=True)
    target = folder/('SwarmMind-'+tag+'.zip')
    import time
    stamp = time.gmtime(int(git('show', '-s', '--format=%ct', 'HEAD')))[:6]
    with ZipFile(target, 'x', compression=ZIP_DEFLATED) as archive:
        for name in sorted(files):
            path = ROOT/name
            if path.is_symlink() or not path.is_file() or ROOT not in path.resolve().parents:
                raise ValueError(name)
            item = ZipInfo('SwarmMind/'+name, stamp)
            item.create_system = 3
            item.external_attr = (0o100755 if name.endswith('.command') else 0o100644) << 16
            archive.writestr(item, path.read_bytes(), compress_type=ZIP_DEFLATED)
    with ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise ValueError('CRC check failed')
    print(target.name, len(files), 'files')


if __name__ == '__main__':
    main()
