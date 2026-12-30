"""Read the installed game's Addressables through the local yxponent catalog reader."""
from pathlib import Path
from io import BytesIO
import json
import sys

OUT = Path('public/art')


def number(stream):
    result = shift = 0
    while byte := stream.read(1):
        result |= (byte[0] & 127) << shift
        if byte[0] < 128:
            return result
        shift += 7
    raise EOFError('Truncated config value')


def fields(raw):
    """Read the scalar and length-delimited protobuf fields used by these config tables."""
    stream = BytesIO(raw)
    while stream.tell() < len(raw):
        tag, wire = divmod(number(stream), 8)
        if wire == 0:
            yield tag, number(stream)
        elif wire == 2:
            yield tag, stream.read(number(stream))
        elif wire in (1, 5):
            stream.read(8 if wire == 1 else 4)
        else:
            raise ValueError(f'Unsupported wire type {wire}')


def records(catalog, table):
    text = catalog.object(table + 'Config', 'TextAsset').read().m_Script
    return (dict(fields(data)) for tag, data in fields(text.encode('utf-8', 'surrogateescape')) if tag == 2)


def config(catalog, table):
    return {row.get(1, 0): row for row in records(catalog, table)}


def first_value(row, tag):
    return number(BytesIO(row[tag])) if row.get(tag) else None


def resolve(catalog):
    names = json.loads(Path('data/names.json').read_text(encoding='utf8'))
    cards = config(catalog, 'Card')
    talents = config(catalog, 'Talent')
    visitors = config(catalog, 'XianMoNpc')
    strategies = config(catalog, 'XianMoStrategy')
    textures = {name for name in catalog.names if next(catalog.locations(name, 'Texture2D'), None)}
    assets = {}

    def assign(kind, key, name, note=''):
        if name in textures:
            assets[f'{kind}-{key}'] = [name, note]
            return True
        return False

    for key in names['characters']:
        assign('avatar', key, f'CharAvatar_{key}_0')
    for key in names['careers']:
        assign('career', key, f'Icon_Career_{key}')
    for key in names['talents']:
        assign('talents', key, f"Icon_Talent_{talents[int(key)][2]}")
    assign('talents', 0, 'Icon_Talent_Default', '未记录选中仙命')
    for key, row in visitors.items():
        assign('npc', key, f'XianMoNpcAvatar_{row[8]}')

    by_name = {}
    for key, name in names['cards'].items():
        row = cards.get(int(key), {})
        related = [row.get(105), first_value(row, 24), names['relatedArt'].get(key)]
        if name == names['cards']['0'] or 286 in related:
            related.append(0)
        if not assign('cards', key, f'Card_{key}'):
            for base in related:
                if base is not None and assign('cards', key, f'Card_{base}', '同系牌插图'):
                    break
            else:
                assign('cards', key, 'Card_Default', '游戏默认卡图')
        by_name[name] = key

    # Combined cards without a dedicated texture can be identified by a recipe ingredient.
    for recipe in records(catalog, 'CardCombine'):
        key = f'cards-{recipe[3]}'
        if key not in assets or assets[key][0] != 'Card_Default':
            continue
        for ingredient in (recipe[1], recipe[2]):
            source = assets.get(f'cards-{ingredient}')
            if source and source[0] != 'Card_Default':
                assets[key] = [source[0], '合成材料插图 · ' + names['cards'][str(ingredient)]]
                break

    for key, row in strategies.items():
        if assign('strategies', key, row.get(15, b'').decode()) or assign(
                'strategies', key, f'Icon_XianMoStrategy_{key}'):
            continue
        # Some choices grant a card or a fate instead of supplying a separate icon.
        label = names['strategies'].get(str(key), '')
        card = by_name.get(label) or by_name.get(label.removeprefix('极•'))
        if card and assets[f'cards-{card}'][0] != 'Card_Default':
            assign('strategies', key, assets[f'cards-{card}'][0], '对应卡牌插图')
        elif label.startswith('命途-') and assign('strategies', key,
                f'Icon_FateStrategy_{first_value(row, 9)}', '命途图标'):
            continue
        else:
            assign('strategies', key, assets[f'npc-{row[2]}'][0], '对应修道者头像')
    return assets


def export(game, extractor):
    sys.path.insert(0, str(extractor))
    from catalog import Catalog
    catalog = Catalog(game)
    assets = resolve(catalog)
    OUT.mkdir(parents=True, exist_ok=True)
    textures = {entry[0] for entry in assets.values()}
    for index, name in enumerate(sorted(textures), 1):
        texture = catalog.object(name, 'Texture2D').read()
        texture.image.save(OUT / f'{name}.png')
        if index % 100 == 0:
            print(index, '/', len(textures), flush=True)
    print(catalog.version, len(assets), 'entries')
    (OUT / 'icons.json').write_text(json.dumps(assets, ensure_ascii=False), encoding='utf8')


if __name__ == '__main__':
    export(*map(Path, sys.argv[1:]))
