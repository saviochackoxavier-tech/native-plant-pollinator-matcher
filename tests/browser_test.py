"""Headless check with mocked APIs. Set VENDOR=<node_modules> to serve CDN files locally."""
import base64, functools, json, os, pathlib, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
VENDOR = os.environ.get('VENDOR')
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def mock(mode):
    def handle(route):
        url = route.request.url
        u = urlparse(url); q = parse_qs(u.query)
        def send(body, status=200):
            route.fulfill(status=status, content_type='application/json',
                          headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(body))
        if 'nominatim' in url:
            p = {'display_name': 'Kochi, Ernakulam, Kerala, India', 'lat': '9.93', 'lon': '76.26'}
            send([] if mode == 'empty' else [p, dict(p, display_name='Kochi, Japan ' + 'x' * 80)])
        elif '/taxa' in url:
            send({'results': [{'name': q['q'][0], 'id': len(q['q'][0])}]})
        elif 'inaturalist.org/v1/observations' in url:
            names = ['Ixora coccinea', 'Leucas aspera'] if 'iconic_taxa' in q else ['Apis cerana']
            send({'results': [] if mode == 'empty' else [{'id': i, 'observed_on_details': {'month': 5},
                'taxon': {'id': i, 'name': n, 'preferred_common_name': 'Averyveryverylongunbrokencommonname ' + n},
                'photos': [{'url': 'https://x.test/square.png', 'license_code': 'cc-by', 'attribution': '(c) a_very_long_username_without_spaces'}]}
                for i, n in enumerate(names, 1)]})
        elif 'open-meteo' in url:
            send({'daily': {k: [20] * 99 for k in ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'relative_humidity_2m_mean']}})
        elif 'globalbiotic' in url:
            send({'columns': ['source_taxon_name', 'target_taxon_name'], 'data': [['Ixora coccinea', 'Apis cerana']]}, 500 if mode == 'globi_down' else 200)
        elif 'x.test' in url or 'tile.openstreetmap' in url:
            route.fulfill(content_type='image/png', body=PNG)
        elif VENDOR and 'leaflet' in url:
            f = pathlib.Path(VENDOR, 'leaflet/dist', url.rsplit('/', 1)[1].replace('.min', ''))
            route.fulfill(path=str(f), content_type='text/css' if f.suffix == '.css' else 'text/javascript')
        elif VENDOR and 'cdn.tailwindcss' in url:
            css = pathlib.Path(VENDOR, 'tw.css').read_text()
            route.fulfill(content_type='text/javascript', body=f"document.head.insertAdjacentHTML('afterbegin','<style>'+{json.dumps(css)}+'</style>')")
        else:
            route.continue_()
    return handle

server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
problems = []

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for mode in ['ok', 'globi_down', 'empty']:
        for width in [390, 1280]:
            page = browser.new_page(viewport={'width': width, 'height': 844})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: m.type == 'error' and not (mode == 'globi_down' and '500' in m.text) and errors.append(m.text))
            page.route(lambda u: '127.0.0.1' not in u, mock(mode))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            def check(label, ok):
                if not ok: problems.append(f'{mode}@{width}: {label}')
            def settle(selector):
                page.wait_for_selector(selector, timeout=30000)
            def overflow():
                check('horizontal overflow ' + page.evaluate("document.documentElement.scrollWidth + ' ' + [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.leaflet-container')).slice(0,6).map(e => e.tagName + '.' + e.className + '#' + e.id).join(', ')"), page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            overflow()
            page.click('#random-btn')
            if mode == 'empty':
                settle('text=No native plants to show here.')
                page.fill('#search-input', 'zzz'); page.click('#search-btn')
                settle('text=No place found')
            else:
                settle('.card')
                badges = page.locator('.badge').all_inner_texts()
                want = 'Recorded interaction' if mode == 'ok' else 'Seen in the same area'
                check(f'badges {badges}', badges[0] == want and len(badges) == 2)
                if mode == 'globi_down': check('GloBI notice', page.locator('text=GloBI could not be reached').count() == 2)
                page.locator('[data-save]').first.click()
                page.reload(); check('plan persisted', 'Ixora' in page.inner_text('#garden-plan'))
                page.fill('#search-input', 'Kochi'); page.click('#search-btn')
                settle('#search-results button'); overflow()
                page.locator('#search-results button').first.click(); settle('.card')
                page.click('[data-value="garden"]')
                page.locator('#map').click(position={'x': 60, 'y': 60}); settle('.card')
            overflow()
            small = page.evaluate("[...document.querySelectorAll('main button:not(.leaflet-container button), header button, header input')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent)")
            check(f'small touch targets {small}', not small)
            if VENDOR and mode == 'ok': page.screenshot(path=f'/tmp/shot{width}.png', full_page=True)
            check(f'errors {errors}', not errors)
            page.close()
    browser.close()
server.shutdown()
print('\n'.join(problems) or 'BROWSER PASS: 3 scenarios x 2 widths')
raise SystemExit(bool(problems))
