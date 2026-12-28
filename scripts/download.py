"""Download and verify the archive range for the character report."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess
import time

CACHE = Path('.cache/archives')
SOURCE = json.loads(Path('data/source.json').read_text())
# The analysis window advances independently from the ten-game replay sample.
REVISION = 'fb4ef654d435b8015a63eae74dc1a792c844c762'
FIRST = 35090000


def request(url, *options):
    return subprocess.check_output(['curl', '-fsSL', '--max-time', '180', '--retry', '4',
                                    '--retry-delay', '4', url, *options])


def download(entry):
    path = entry['path']
    target = CACHE / Path(path).name
    digest = entry['lfs']['oid']
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == digest:
        return
    url = f"{SOURCE['dataset']}/resolve/{REVISION}/{path}"
    for attempt in range(3):
        try:
            data = request(url)
            if hashlib.sha256(data).hexdigest() != digest:
                raise ValueError(f'Archive checksum failed: {path}')
            temp = target.with_suffix('.part')
            temp.write_bytes(data)
            temp.replace(target)
            return
        except (subprocess.CalledProcessError, ValueError):
            if attempt == 2:
                raise
            time.sleep(8)


if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True, parents=True)
    url = f'https://huggingface.co/api/datasets/sharpobject/yxp_replays/tree/{REVISION}/archives/35'
    entries = [e for e in json.loads(request(url)) if int(Path(e['path']).name.split('.')[0]) >= FIRST]
    entries.sort(key=lambda e: e['path'])
    print(len(entries), sum(e['size'] for e in entries), flush=True)
    (CACHE / 'manifest.json').write_text(json.dumps(entries))
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        tasks = [pool.submit(download, e) for e in entries]
        for i, task in enumerate(concurrent.futures.as_completed(tasks), 1):
            task.result()
            if i % 10 == 0 or i == len(entries):
                print(f'{i}/{len(entries)}', flush=True)
