"""Pin one Hugging Face revision and verify each downloaded LFS object."""
import hashlib
import json
from pathlib import Path
import re
import subprocess

CACHE = Path('.cache/archives')
DATASET = 'sharpobject/yxp_replays'
API = f'https://huggingface.co/api/datasets/{DATASET}'
ROOT = f'https://huggingface.co/datasets/{DATASET}'


def request(url):
    return subprocess.check_output(['curl', '-fsSL', '--max-time', '180', '--retry', '5',
                                    '--retry-delay', '5', '--retry-all-errors', url])


def discover(revision='main'):
    if revision != 'main' and not re.fullmatch('[a-f0-9]{40}', revision):
        raise ValueError('Expected a dataset commit SHA')
    data = json.loads(request(f'{API}/revision/{revision}?blobs=true'))
    entries = []
    for file in data['siblings']:
        match = re.fullmatch(r'archives/\d+/(\d+)\.tar\.zst', file['rfilename'])
        if match:
            entries.append(dict(bucket=int(match[1]), path=file['rfilename'],
                                sha256=file['lfs']['sha256'], revision=data['sha']))
    if not entries or len(set(e['bucket'] for e in entries)) != len(entries):
        raise ValueError('Missing or ambiguous archive index')
    return sorted(entries, key=lambda entry: entry['bucket'], reverse=True)


def download(entry):
    target = CACHE / Path(entry['path']).name
    digest = entry['sha256']
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == digest:
        return target
    data = request(f"{ROOT}/resolve/{entry['revision']}/{entry['path']}")
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Archive checksum failed: {entry['path']}")
    temp = target.with_suffix('.part')
    temp.write_bytes(data)
    temp.replace(target)
    return target


if __name__ == '__main__':
    print(discover()[0]['revision'])
