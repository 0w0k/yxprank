"""Build a plain-text and WebP overlay from a single yxp_wiki checkout."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess

from bs4 import BeautifulSoup

from analysis import card_family

SOURCE = 'https://github.com/sharpobject/yxp_wiki.git'
PATHS = [
    '/zh/cards/*.html', '/zh/characters/*.html', '/zh/fates/*.html',
    '/assets/custom-card/catalog.json', '/assets/custom-card/*.webp',
    '/assets/tier-list/data-zh.json', '/assets/hundred-schools/icons/*.webp',
    '/assets/fates/*.webp', '/assets/side-jobs/*.webp',
]
PHASES = ('筑基', '金丹', '元婴', '化神')


def checkout(root):
    root.parent.mkdir(parents=True, exist_ok=True)
    if not root.exists():
        subprocess.run(['git', 'clone', '--depth=1', '--filter=blob:none', '--no-checkout',
                        SOURCE, str(root)], check=True)
        target = 'HEAD'
    else:
        subprocess.run(['git', '-C', root, 'fetch', '--depth=1', SOURCE, 'master'], check=True)
        target = 'FETCH_HEAD'
    subprocess.run(['git', '-C', root, 'sparse-checkout', 'set', '--no-cone', *PATHS], check=True)
    subprocess.run(['git', '-C', root, 'checkout', '--detach', target], check=True)


def page(path):
    return BeautifulSoup(path.read_text(encoding='utf8'), 'html.parser')


def description(element):
    for br in element.find_all('br'):
        br.replace_with('\n')
    return element.get_text().strip()


def strategies(zh):
    rounds = page(zh / 'fates/hundred-schools-rounds.html')
    pools = json.loads(rounds.select_one('script#fate-data').string)['pools']
    catalog = page(zh / 'fates/hundred-schools.html')
    details = {row['id']: row for row in catalog.select('article.seasonal-fate')}
    for pool in pools:
        for item in pool['fates']:
            row = details[item['id']]
            if row.h3.get_text(strip=True) != item['name']:
                raise ValueError(f"Strategy mismatch: {item['id']}")
            yield item['configId'], item['name'], description(row.p), pool['configId'], row.img['src']


def talents(zh):
    for path in (zh / 'fates').glob('*-[0-9]*.html'):
        base = int(path.stem.split('-')[-1])
        doc = page(path)
        icon = doc.select_one('.fate-detail-hero img')['src']
        for phase in doc.select('.phase-card'):
            key = base + 10000 * PHASES.index(phase.h3.get_text(strip=True))
            yield key, doc.h1.get_text(strip=True), description(phase.p), icon

    # Character pages expose texture IDs. Verify the name too, since textures can be shared.
    known = json.loads(Path('data/effects.json').read_bytes())['talentNames']
    for path in (zh / 'characters').glob('[0-9]*.html'):
        for row in page(path).select('article.fate-card'):
            icon = row.img['src']
            match = re.search(r'/Icon_Talent_(\d+)\.webp$', icon)
            name = row.h3.get_text(strip=True)
            if match and known.get(match[1]) == name:
                yield int(match[1]), name, description(row.p), icon


def cards(zh):
    for path in (zh / 'cards').glob('*.html'):
        if not re.fullmatch(r'-?\d+', path.stem):
            continue
        doc = page(path)
        for row in doc.select('#card-levels article.level-card'):
            key = int(row.img['data-card-key'].removesuffix('_zh'))
            if card_family(key) != int(path.stem):
                raise ValueError(f'Unexpected level {key} on {path}')
            yield key, doc.h1.get_text(strip=True), description(row.select_one('.level-card-body p'))


def compile_wiki(root, output):
    zh = root / 'zh'
    assets = root / 'assets'
    output.mkdir(parents=True, exist_ok=True)
    icons = {}
    names = dict(cards={}, talents={}, strategies={})
    effects = dict(Card={}, Talent={}, XianMoStrategy={}, visitors={})

    def picture(key, src):
        relative = src.removeprefix('/yxp_wiki/assets/')
        path = (assets / relative).resolve()
        if path.suffix != '.webp' or not path.is_relative_to(assets.resolve()):
            raise ValueError(f'Unexpected artwork path: {src}')
        raw = path.read_bytes()
        if raw[:4] != b'RIFF' or raw[8:12] != b'WEBP':
            raise ValueError(f'Invalid WebP: {src}')
        name = hashlib.sha256(raw).hexdigest()[:24] + '.webp'
        (output / name).write_bytes(raw)
        icons[key] = name

    for key, name, text in cards(zh):
        names['cards'][card_family(key)] = name
        effects['Card'][key] = text
    art = json.loads((assets / 'custom-card/catalog.json').read_bytes())
    for row in art['cards']:
        match = re.fullmatch(r'Card_(-?\d+)\.png', row.get('source', ''))
        if match:
            picture(f'cards-{match[1]}', 'custom-card/' + row['image'])

    for key, name, text, src in talents(zh):
        names['talents'][key] = name
        effects['Talent'][key] = text
        picture(f'talents-{key}', src)

    for key, name, text, visitor, src in strategies(zh):
        names['strategies'][key] = name
        effects['XianMoStrategy'][key] = text
        effects['visitors'][key] = visitor
        picture(f'strategies-{key}', src)

    tier = json.loads((assets / 'tier-list/data-zh.json').read_bytes())
    for job in tier['sideJobs']:
        key = job['id']
        picture(f'career-{key}', f'side-jobs/side_job_badge_{key}.webp')
    for hero in tier['characters']:
        key = hero['id']
        file = f'hundred-schools/icons/CharAvatar_{key}_0.webp'
        if (assets / file).is_file():
            picture(f'avatar-{key}', file)

    for kind in ('Card', 'Talent', 'XianMoStrategy'):
        if not effects[kind] or not all(effects[kind].values()):
            raise ValueError(f'Missing wiki descriptions: {kind}')
    revision = subprocess.check_output(['git', '-C', root, 'rev-parse', 'HEAD'], text=True).strip()
    print('Wiki', revision, tier['source'])
    print('Descriptions', {key: len(table) for key, table in effects.items()})
    print('Artwork', Counter(key.split('-')[0] for key in icons))
    return dict(revision=revision, names=names, effects=effects, icons=icons)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, help='Use an existing sparse checkout for offline testing')
    args = parser.parse_args()
    source = args.source or Path('.cache/yxp_wiki')
    if not args.source:
        checkout(source)
    overlay = compile_wiki(source, Path('public/wiki'))
    Path('.cache').mkdir(exist_ok=True)
    Path('.cache/wiki.json').write_text(json.dumps(overlay, ensure_ascii=False), encoding='utf8')

