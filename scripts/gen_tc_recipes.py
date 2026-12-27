#!/usr/bin/env python3
"""
Build src/data/tcRecipes.ts: which crafting recipes use each Treasure Card, and how many.

Sources:
  * The Wizard101 Fandom wiki (https://wizard101.fandom.com): every page in Category:Recipes,
    Category:Treasure Card Recipes and Category:Treasure Card Reagents, and every item, housing, spell,
    deck, snack and Treasure Card page (about 5,500). Those pages list what crafting them takes ("| reagent1 = Ghoul Treasure Card", "| reagentnum1 = 1").
    That wiki mostly covers the older worlds (Wizard City to Dragonspyre).
  * scripts/tc_recipes_central.json, if there: recipes read from Wizard101 Central wiki exports by
    scripts/central_recipes.ts (see data-import/README.md).
  * data-import/w404_recipes.jsonl, if there: every recipe's ingredients from Wizard404's public API
    (https://wizard404.com), made by scripts/w404/Get-W404Recipes.ps1. This is the complete, current list
    (Wizard404 reads it from the game files) and wins over the other sources.
  * scripts/tc_recipes_extra.json: recipes checked by hand from crafting guides (Ravenwood Academy and
    others), mostly newer spells, weapons and houses. Each entry links its source.

Usage:
  python3 scripts/gen_tc_recipes.py                      build from data-import/w404_recipes.jsonl (Fandom isn't used then)
  python3 scripts/gen_tc_recipes.py --fetch cache.json   without that file: download the Fandom pages, then build
  python3 scripts/gen_tc_recipes.py cache.json           without that file: build from a Fandom cache made earlier
"""
import json, os, re, sys, time, urllib.parse, urllib.request

here = os.path.dirname(os.path.abspath(__file__))
API = 'https://wizard101.fandom.com/api.php'
CATS = ['Category:Recipes', 'Category:Treasure Card Recipes', 'Category:Treasure Card Reagents']
# Every page using one of these infoboxes can list what crafting it takes (reagent1 = ..., reagentnum1 = ...).
BOXES = ['ItemInfobox', 'HousingInfobox', 'SpellInfobox', 'DeckInfobox', 'ItemCardInfobox', 'TreasureCardInfobox',
         'SnackInfobox', 'ReagentInfobox', 'AllSpellsInfobox', 'MinionInfobox']


def get(params):
    url = API + '?' + urllib.parse.urlencode({**params, 'format': 'json'})
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'w101-calculator-data/1.0 (fan tool)'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception:
            time.sleep(2 ** i)
    raise SystemExit('failed: ' + url)


def members(cat, ns):
    out, cont = [], {}
    while True:
        d = get({'action': 'query', 'list': 'categorymembers', 'cmtitle': cat, 'cmlimit': 500, 'cmnamespace': ns, **cont})
        out += [m['title'] for m in d['query']['categorymembers']]
        if 'continue' not in d:
            return out
        cont = {'cmcontinue': d['continue']['cmcontinue']}
        time.sleep(0.5)


def fetch(path):
    seen, todo, pages = set(), list(CATS), set()
    while todo:
        c = todo.pop()
        if c in seen or len(seen) > 150:
            continue
        seen.add(c)
        pages.update(members(c, 0))
        todo += members(c, 14)
        time.sleep(0.4)
    for b in BOXES:
        cont = {}
        while True:
            d = get({'action': 'query', 'list': 'embeddedin', 'eititle': 'Template:' + b, 'eilimit': 500, 'einamespace': 0, **cont})
            pages.update(m['title'] for m in d['query']['embeddedin'])
            if 'continue' not in d:
                break
            cont = {'eicontinue': d['continue']['eicontinue']}
    titles, res = sorted(pages), {}
    for i in range(0, len(titles), 50):
        d = get({'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'titles': '|'.join(titles[i:i + 50])})
        for p in d['query'].get('pages', {}).values():
            if 'revisions' in p:
                res[p['title']] = p['revisions'][0]['slots']['main']['*']
        time.sleep(0.7)
    json.dump(res, open(path, 'w'))
    print(f'{len(res)} pages -> {path}')


args = sys.argv[1:]
if args[:1] == ['--fetch']:
    fetch(args[1])
    args = args[1:]

# Card names the tracker knows (a bare reagent name only counts if it is one of these).
src = open(os.path.join(here, '..', 'src', 'data', 'treasureCards.ts')).read()
rows_js = json.loads(src.split('export const TREASURE_CARDS = ', 1)[1].rsplit(';', 1)[0])
known = {r.split('|')[0].lower(): r.split('|')[0] for r in rows_js.split('\n') if r}

clean = lambda v: re.sub(r'[|\n]+', ' ', str(v)).strip()
field = lambda txt, k: (re.search(r'^\|\s*' + k + r'\s*=[ \t]*(.*)$', txt, re.M) or [None, ''])[1].strip()
# Recipe names compared loosely: guides write "Ignus' Legendary Torchstaff", the game "Ignus' Torchstaff".
loose = lambda v: re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', '', re.sub(r'\(.*?\)|\blegendary\b', '', v.lower()))).strip()
out = {}

# Wizard404: one JSON line per recipe, {id, name, makes?, makes_type?, makes_sub?, makes_obj?, stations, ing: [{n, q, t, o}]}
W404 = os.path.join(here, '..', 'data-import', 'w404_recipes.jsonl')


def unmangle(v):
    # Windows PowerShell 5.1 can read UTF-8 as Latin-1 ("PÃ©" for "Pé"); undo that when it's what happened.
    if not isinstance(v, str) or not re.search(r'[\u00c0-\u00ff]', v):
        return v
    try:
        return v.encode('latin-1').decode('utf-8')
    except (UnicodeEncodeError, UnicodeDecodeError):
        return v


def as_list(v):
    # Windows PowerShell 5.1 sometimes writes an array as {"value": [...], "Count": n}.
    if isinstance(v, dict) and 'value' in v:
        v = v['value']
    return v if isinstance(v, list) else ([v] if isinstance(v, dict) else [])


GEAR = {'shoes': 'Boots', 'weapon': 'Wand', 'robe': 'Robe', 'hat': 'Hat', 'ring': 'Ring', 'athame': 'Athame',
        'amulet': 'Amulet', 'deck': 'Deck', 'jewel': 'Jewel', 'mount': 'Mount', 'pet': 'Pet'}


GEAR_CODE = {'robe': 'robe', 'hat': 'hat', 'boots': 'shoes', 'shoes': 'shoes', 'wand': 'weapon', 'ring': 'ring',
             'amulet': 'amulet', 'athame': 'athame', 'deck': 'deck'}


def w404_kind(r):
    t, sub, obj = (r.get('makes_type') or '').lower(), (r.get('makes_sub') or '').lower(), r.get('makes_obj') or ''
    st = ' '.join(str(x) for x in as_list(r.get('stations'))).lower()
    if sub == 'jewel' or 'jewel' in st or re.search(r'\bjewel\b', (r.get('name') or ''), re.I):
        return 'Jewel'
    if t == 'spell':
        return 'Treasure Card' if re.search(r'TC\b', obj) else 'Spell'
    if t == 'gear':
        return 'Gear (' + GEAR.get(sub, sub.capitalize() or 'item') + ')'
    if t == 'housing' or 'housing' in st:
        return 'Housing'
    if 'snack' in t or 'snack' in st:
        return 'Snack'
    if t == 'reagent' or 'spellement' in (r.get('name') or '').lower():
        return 'Reagent'
    if 'card' in st:
        return 'Treasure Card'
    if 'equipment' in st:
        return 'Gear'
    return 'Other'


have_w404 = os.path.exists(W404)
w404_pairs = set()
w404_recipes = set()  # every recipe Wizard404 has, loosely named
if have_w404:
    n_rec = n_use = 0
    groups = {}
    for line in open(W404, encoding='utf-8-sig'):
        line = line.strip()
        if not line:
            continue
        r = json.loads(line)
        if r.get('missing'):
            continue
        n_rec += 1
        makes = unmangle(r.get('makes') or '').strip()
        if re.fullmatch(r'[\w\'-]*-[\w\'-]*\d[\w\'-]*', makes):  # an internal code ("Robe-Craft-T10-KR-022"): use the recipe's name
            if makes.split('-')[0].lower() in GEAR_CODE:
                r['makes_type'], r['makes_sub'] = 'gear', GEAR_CODE[makes.split('-')[0].lower()]
            makes = ''
        made = re.sub(r'\s+Recipe$', '', makes or unmangle(r.get('name') or '').strip())
        w404_recipes.add(loose(made))
        for g in as_list(r.get('ing')):
            name, typ, obj = unmangle(g.get('n') or '').strip(), (g.get('t') or '').lower(), g.get('o') or ''
            if not name or not (typ == 'spell' or obj.endswith(' TC')):
                continue
            card = known.get(name.lower(), name)
            q = g.get('q') if isinstance(g.get('q'), int) and g.get('q') > 0 else ''
            n_use += 1
            w404_pairs.add((card.lower(), loose(made)))
            # Several versions of a recipe (card tiers, the same item for different levels) that take the
            # same card the same number of times show as one line.
            k = (card.lower(), made.lower(), q)
            if k in groups:
                groups[k][1] += 1
            else:
                groups[k] = [[card, made, q, w404_kind(r), '', 'w404:' + r['id'], ''], 1]
    for k, (row, n) in groups.items():
        if n > 1:
            row[6] = f'{n} versions'
        out[k] = row
    print(f'Wizard404: {n_rec} recipes, {n_use} Treasure Card uses, {len(groups)} lines')
else:
    # Without the Wizard404 file, fall back to the Fandom wiki pages.
    pages = json.load(open(args[0]))
    for title, txt in pages.items():
        body = txt.lstrip()
        if body.startswith('{{Stub}}'):
            body = body[len('{{Stub}}'):].lstrip()
        if body.startswith('{{TreasureCardInfobox'):
            kind, recipe = 'Treasure Card', re.sub(r' (Treasure Card|\(Treasure Card\))$', '', title)
        elif body.startswith('{{SnackInfobox'):
            kind, recipe = 'Snack', title
        elif body.startswith('{{ItemInfobox'):
            kind, recipe = 'Gear (' + (field(body, 'type') or 'item') + ')', title
        elif body.startswith('{{HousingInfobox'):
            kind, recipe = 'Housing', title
        elif re.match(r'\{\{(SpellInfobox|AllSpellsInfobox|ItemCardInfobox|DeckInfobox|MinionInfobox|ReagentInfobox)', body):
            b = re.match(r'\{\{(\w+)', body).group(1)
            kind = {'DeckInfobox': 'Gear (Deck)', 'ReagentInfobox': 'Reagent', 'MinionInfobox': 'Other'}.get(b, 'Spell')
            recipe = title
        else:
            continue
        world = field(body, 'worldm') or field(body, 'wrldv')
        for m in re.finditer(r'^\|\s*reagent(\d+)\s*=[ \t]*(.*)$', body, re.M):
            raw = re.sub(r'\[\[|\]\]', '', m.group(2)).split('|')[-1].strip()
            if not raw:
                continue
            is_tc = bool(re.search(r'(Treasure Card\)?|\(TC\)| TC)$', raw, re.I))
            name = re.sub(r' (Treasure Card|\(Treasure Card\)|\(TC\)|TC)$', '', raw, flags=re.I).strip()
            if not is_tc and name.lower() not in known:
                continue
            name = known.get(name.lower(), name)
            n = field(body, 'reagentnum' + m.group(1))
            count = int(n) if n.isdigit() else ''
            url = 'https://wizard101.fandom.com/wiki/' + urllib.parse.quote(title.replace(' ', '_'))
            out[(name.lower(), recipe.lower(), count)] = [name, recipe, count, kind, world, url, '']

# Hand-checked recipes from guides. With Wizard404's game data, only those it has no match for are kept.
central = os.path.join(here, 'tc_recipes_central.json')  # from scripts/central_recipes.ts, if made
extra = (json.load(open(central)) if os.path.exists(central) else []) + json.load(open(os.path.join(here, 'tc_recipes_extra.json')))
kept = 0
for e in extra:
    # Wizard404's game data decides for every recipe it has (a guide's card or count may be out of date).
    if have_w404 and loose(e['recipe']) in w404_recipes:
        continue
    note = e.get('note', '')
    if have_w404:
        note = (note + '; ' if note else '') + "from a guide, not in Wizard404's game data"
    count = e['count'] if e.get('count') is not None else ''
    out[(e['card'].lower(), e['recipe'].lower(), count)] = [e['card'], e['recipe'], count, e['kind'], e.get('world', ''), e['source'], note]
    kept += 1
print(f'guides: {kept} of {len(extra)} kept')

rows = sorted(('|'.join(clean(x) for x in r) for r in out.values()), key=str.lower)
dest = os.path.join(here, '..', 'src', 'data', 'tcRecipes.ts')
with open(dest, 'w') as fh:
    fh.write('// Generated by scripts/gen_tc_recipes.py from Wizard404 (data-import/w404_recipes.jsonl) and scripts/tc_recipes_extra.json.\n')
    fh.write('// Do not edit by hand. Each row: card|recipe|how many it takes (blank = not known)|kind|world|source (w404:<recipe id> = Wizard404)|note\n')
    fh.write('export const TC_RECIPES = ' + json.dumps('\n'.join(rows)) + ';\n')
print(f'{len(rows)} recipe uses of {len({r.split("|")[0].lower() for r in rows})} cards -> {dest}')
