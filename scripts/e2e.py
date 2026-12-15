"""Drives the write paths through the browser and checks the result through the API.
Run against a seeded dev stack; it leaves test rows behind, so re-seed with pulse-seed -force afterwards."""
import sys, json, urllib.request
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
def api(path, method='GET', body=None):
    req = urllib.request.Request(B + '/api' + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={'Content-Type': 'application/json'})
    r = urllib.request.urlopen(req); t = r.read()
    return json.loads(t) if t else None
fails = []
def check(name, cond, got=''):
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f'  got: {got}'))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.on('pageerror', lambda e: errs.append(str(e)))

    # quick add, then it shows in the list
    pg.goto(B + '/app', wait_until='networkidle')
    pg.get_by_label('Quick add activity').fill('Call the dentist'); pg.keyboard.press('Enter')
    pg.get_by_text('Call the dentist').first.wait_for(timeout=5000)
    acts = api('/activities')
    one = [a for a in acts if a['name'] == 'Call the dentist']
    check('quick add creates a one-off for today', len(one) == 1 and one[0].get('once') == api('/day/today')['today'], one)

    # drawer: observation note persists after debounce
    pg.get_by_role('button', name='Open details: Review production metrics').click()
    pg.get_by_placeholder('What did you see?').fill('Looks steady today')
    pg.wait_for_timeout(1500)
    it = [i for i in api('/day/today')['items'] if i['activity']['name'] == 'Review production metrics']
    check('drawer observation note saved', bool(it) and (it[0].get('checkin') or {}).get('note') == 'Looks steady today', it and it[0].get('checkin'))
    pg.keyboard.press('Escape')

    # new habit via modal
    pg.keyboard.press('3'); pg.wait_for_url('**/app/habits')
    pg.keyboard.press('n')
    pg.get_by_label('What will you do?').fill('Practice guitar')
    pg.get_by_role('button', name='Create habit').click()
    pg.wait_for_url('**/app/habits/*')
    created = [a for a in api('/activities') if a['name'] == 'Practice guitar']
    check('new habit created and routed to its editor', len(created) == 1 and pg.url.endswith(created[0]['id']), pg.url)

    # editor debounced save
    pg.get_by_label('Habit name').fill('Practice guitar daily')
    pg.wait_for_timeout(1400)
    check('habit rename saved', any(a['name'] == 'Practice guitar daily' for a in api('/activities')))
    pg.get_by_role('button', name='Pause', exact=True).click(); pg.wait_for_timeout(800)
    st = [a for a in api('/activities') if a['name'] == 'Practice guitar daily'][0]['status']
    check('pause sets status', st == 'paused', st)

    # new goal
    pg.keyboard.press('2'); pg.wait_for_url('**/app/goals')
    pg.keyboard.press('n')
    pg.get_by_label('Outcome').fill('Read twelve books')
    pg.get_by_role('button', name='Create goal').click()
    pg.wait_for_url('**/app/goals/*')
    check('new goal created', any(g['title'] == 'Read twelve books' for g in api('/goals')), pg.url)

    # history: day note
    pg.keyboard.press('4'); pg.wait_for_url('**/app/history')
    pg.get_by_label('Day note').or_(pg.get_by_placeholder('How did it go?')).fill('A calm one'); pg.wait_for_timeout(1500)
    check('day note saved', api('/day/today')['note'] == 'A calm one', api('/day/today')['note'])

    # journal: new, edit, delete
    n0 = len(api('/journal'))
    pg.evaluate('document.activeElement.blur()'); pg.keyboard.press('6'); pg.wait_for_url('**/app/journal')
    pg.keyboard.press('n'); pg.wait_for_url('**/app/journal/j_*')
    pg.get_by_label('Title').fill('Testing the journal')
    pg.get_by_label('Entry', exact=True).fill('Some words here'); pg.wait_for_timeout(1500)
    j = [x for x in api('/journal') if x['title'] == 'Testing the journal']
    check('journal create + edit saved, exactly one new entry', len(j) == 1 and j[0]['body'] == 'Some words here' and len(api('/journal')) == n0 + 1, (len(api('/journal')), n0))
    pg.get_by_role('button', name='Delete entry').click(); pg.get_by_role('button', name='Click again to delete').click()
    pg.wait_for_timeout(1000)
    check('journal delete', len(api('/journal')) == n0, len(api('/journal')))

    # settings: name + theme persist
    pg.evaluate('document.activeElement.blur()'); pg.keyboard.press('1'); pg.wait_for_url('**/app')
    pg.get_by_role('button', name='Settings').first.click()
    pg.get_by_label('Your name').fill('Sam'); pg.get_by_role('button', name='Light').click(); pg.get_by_role('button', name='Done').click()
    pg.wait_for_timeout(800)
    s = api('/settings')
    check('settings name and theme saved', s['name'] == 'Sam' and s['theme'] == 'light', s)
    check('theme applied to document', pg.evaluate("document.documentElement.dataset.theme") == 'light')

    # palette
    pg.keyboard.press('Control+k'); pg.keyboard.type('Insights'); pg.keyboard.press('Enter'); pg.wait_for_url('**/app/insights')
    check('palette navigates', True)
    check('no console errors', not errs, errs)
    b.close()
api('/settings', 'PATCH', {'name': 'Alex', 'theme': 'dark'})
print('\nFAILED: ' + ', '.join(fails) if fails else '\nall passed')
