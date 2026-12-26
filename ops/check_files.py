"""Verify the immutable release snapshot without touching local edits."""
import hashlib
from pathlib import Path

root = Path(__file__).resolve().parents[1]
count = 0
errors = []
for line in (root/'SHA256SUMS').read_text('utf-8').splitlines():
    expected, name = line.split('  ', 1)
    p = (root/name).resolve()
    if root not in p.parents or not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest() != expected:
        errors.append(name)
    count += 1
if errors:
    raise SystemExit('Changed or missing: ' + ', '.join(errors))
print('Verified',count,'release files')
