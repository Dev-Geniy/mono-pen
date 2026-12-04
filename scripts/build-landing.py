"""Собирает landing/index.html из шаблона scripts/landing.template.html: вставляет иконки Lucide (ISC) прямо в разметку.
Запуск: python3 scripts/build-landing.py /путь/к/lucide-static/icons"""
import pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
icons = pathlib.Path(sys.argv[1])
tpl = (root / 'scripts/landing.template.html').read_text()

def icon(m):
    name = m.group(1)
    svg = (icons / (name + '.svg')).read_text()
    svg = re.sub(r'<!--.*?-->', '', svg, flags=re.S).strip()
    svg = re.sub(r'\s*\n\s*', ' ', svg)
    svg = re.sub(r'class="[^"]*"', 'class="i" aria-hidden="true"', svg)
    svg = re.sub(r' (width|height)="24"', '', svg)
    return svg

out = re.sub(r'\{\{i:([a-z0-9-]+)\}\}', icon, tpl)
(root / 'landing/index.html').write_text(out)
print('landing/index.html:', len(out), 'байт')
