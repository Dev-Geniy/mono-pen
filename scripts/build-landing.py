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

import json, html as htmllib
version = re.search(r"MONO_VERSION = '([^']+)'", (root / 'js/version.js').read_text()).group(1)
SITE = 'https://dev-geniy.github.io/mono-pen/'
faq = [(htmllib.unescape(q), htmllib.unescape(re.sub(r'<[^>]+>', '', a)))
       for q, a in re.findall(r'<summary>(.*?)</summary>\s*<p>(.*?)</p>', tpl, re.S)]
graph = {
  '@context': 'https://schema.org',
  '@graph': [
    {'@type': 'Organization', '@id': 'https://chernov.men/#org', 'name': 'Chernov Agency', 'url': 'https://chernov.men/', 'logo': SITE + 'icons/chernov.png'},
    {'@type': 'WebSite', '@id': SITE + '#site', 'name': 'MonoPen', 'url': SITE, 'inLanguage': 'ru', 'publisher': {'@id': 'https://chernov.men/#org'}},
    {'@type': 'SoftwareApplication', 'name': 'MonoPen', 'url': SITE + 'landing/',
     'applicationCategory': 'DeveloperApplication', 'operatingSystem': 'Web, Windows 10, Windows 11, Linux',
     'softwareVersion': version, 'author': {'@id': 'https://chernov.men/#org'}, 'publisher': {'@id': 'https://chernov.men/#org'}, 'inLanguage': 'ru', 'isAccessibleForFree': True,
     'description': 'Бесплатный редактор кода с ИИ: живой предпросмотр, проверка ошибок, 21 язык, публикация сайта на GitHub Pages.',
     'image': SITE + 'landing/og-image.jpg', 'screenshot': SITE + 'landing/og-image.jpg',
     'downloadUrl': 'https://github.com/Dev-Geniy/mono-pen/releases/latest',
     'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
     'featureList': ['Живой предпросмотр', 'ИИ-правки блоками замены', 'Проверка ошибок без ИИ', '21 язык программирования',
                     'Проекты из нескольких файлов', 'Публикация на GitHub Pages', 'Работа без интернета', 'Программа для Windows и Linux']},
    {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]},
  ],
}
tpl = tpl.replace('{{jsonld}}', json.dumps(graph, ensure_ascii=False, indent=2).replace('\n', '\n  '))
out = re.sub(r'\{\{i:([a-z0-9-]+)\}\}', icon, tpl)
(root / 'landing/index.html').write_text(out)
print('landing/index.html:', len(out), 'байт')
