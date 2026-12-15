"""Screenshots every route at three widths in both themes, and reports console errors and horizontal overflow.
Usage: python3 scripts/shoot.py [base_url] [route ...]"""
import sys, json, urllib.request
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
routes = sys.argv[2:] or ['/app']
sizes = [('1440', 1440, 900), ('820', 820, 1100), ('390', 390, 844)]
problems = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def set_theme(t):
        req = urllib.request.Request(base + '/api/settings', data=json.dumps({'theme': t}).encode(), method='PATCH', headers={'Content-Type': 'application/json'})
        urllib.request.urlopen(req).read()
    for theme in ('dark', 'light'):
        set_theme(theme)  # the saved setting is the source of truth for the theme
        for tag, w, h in sizes:
            ctx = b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce')
            ctx.add_init_script(f"localStorage.setItem('pulse.theme','{theme}')")
            for r in routes:
                pg = ctx.new_page()
                errs = []
                pg.on('console', lambda m, e=errs: m.type in ('error',) and e.append(m.text))
                pg.on('pageerror', lambda x, e=errs: e.append(str(x)))
                pg.goto(base + r, wait_until='networkidle')
                pg.wait_for_timeout(500)
                over = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                name = (r.strip('/').replace('/', '_') or 'root')
                pg.screenshot(path=f'/tmp/shots/{name}-{tag}-{theme}.png', full_page=False)
                if over > 0: problems.append(f'overflow {over}px {r} {tag} {theme}')
                for e in errs: problems.append(f'console {r} {tag} {theme}: {e[:200]}')
                pg.close()
            ctx.close()
    b.close()
set_theme('dark')
print('\n'.join(problems) if problems else 'no overflow, no console errors')
