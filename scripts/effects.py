"""Resolve Chinese game descriptions using the same local catalog as scripts/icons.py."""
from io import BytesIO
import json
from pathlib import Path
import re
import sys

from icons import config, number


def signed(n):
    return n - 2**64 if n >= 2**63 else n


def unpack(values):
    stream = BytesIO(values)
    while stream.tell() < len(values):
        yield signed(number(stream))


CARD_FIELDS = dict(anima=7, attack=8, randomAttack=9, attackCount=10, def_=11, randomDef=12,
                   jianYi=15, guaXiang=16, physique=21, chargeQi=23)
STRATEGY_FIELDS = dict(addReplaceChance=5, countParam=8, effectRound=13)


def descriptions(terms, tables):
    def render(key, params):
        text = terms.get(key, '')
        for name, value in params.items():
            text = text.replace('{' + name + '}', str(value))

        def reference(match):
            token = match[1]
            if token.startswith('KEYWORD_'):
                return token[8:]
            if token.startswith('TALENT_'):
                token = token[7:]
                return terms.get('Talent_' + token, '#' + token)
            if token.isdigit():
                return terms.get('CardName_' + token, '#' + token)
            return token

        text = re.sub(r'【([^】]+)】', reference, text)
        text = re.sub(r'<[^>]+>', '', text)
        return text.replace(r'\n', '\n').replace('{0}', '（随对局变化）').strip()

    result = {}
    for table, prefix, fields, arrays in [
        ('Card', 'CardDesc', CARD_FIELDS, dict(otherParams=100)),
        ('Talent', 'TalentDesc', {}, dict(otherParams=100)),
        ('XianMoStrategy', 'XianMoStrategyDesc', STRATEGY_FIELDS, dict(otherParams=9, freeParams=14)),
    ]:
        effects = {}
        for key, row in tables[table].items():
            key = signed(key)
            params = {name.rstrip('_'): signed(row.get(tag, 0)) for name, tag in fields.items()}
            for name, tag in arrays.items():
                for i, n in enumerate(unpack(row.get(tag, b''))):
                    params[f'{name}[{i}]'] = n
            text = render(f'{prefix}_{key}', params)
            if text:
                effects[key] = text
        result[table] = effects

    result['career'] = {i: terms[f'CareerDesc_{i}'] for i in range(1, 8)}
    result['avatar'] = {key: next(unpack(row[4])) for key, row in tables['Character'].items()}
    result['talentNames'] = {key: terms[f'Talent_{key}'] for key in result['Talent']
                             if f'Talent_{key}' in terms}
    result['visitors'] = {key: row[2] for key, row in tables['XianMoStrategy'].items() if 2 in row}
    result['npc'] = {key: render('XianMoStrategyDesc_Skip', dict(countParam=row[7]))
                     for key, row in tables['XianMoNpc'].items() if 7 in row}
    result['strategyNames'] = {key: terms[f'XianMoStrategyName_{key}'] for key in result['XianMoStrategy']
                               if f'XianMoStrategyName_{key}' in terms}
    return result


def export(game, extractor):
    sys.path.insert(0, str(extractor))
    from catalog import Catalog
    from extract import chinese_terms

    catalog = Catalog(game)
    tables = {key: config(catalog, key) for key in ['Card', 'Talent', 'Character', 'XianMoStrategy', 'XianMoNpc']}
    result = descriptions(chinese_terms(catalog), tables)
    result['build'] = catalog.version['build']
    Path('data/effects.json').write_text(json.dumps(result, ensure_ascii=False, sort_keys=True), encoding='utf8')


if __name__ == '__main__':
    export(*map(Path, sys.argv[1:]))
