#!/usr/bin/env python3
"""Builds the questions on faq.html from tools/faq_content.py: category links, a search box, the accordions, and
the FAQPage structured data (which must match the visible answers). The header, footer and help band of faq.html are
left as they are. Run after editing faq_content.py:  python3 tools/build_faq.py"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from faq_content import CATEGORIES  # noqa: E402

PAGE = ROOT / 'faq.html'
TITLE = 'Jewelry FAQs: 18K Gold, Gemstones, Care &amp; Custom Pieces — Siaram Jewelry'
DESCRIPTION = ('Answers on 18K gold, diamonds and gemstones, cuts, settings, jewelry care and custom pieces in Lebanon, '
               'plus Siaram delivery, payment, returns and warranty.')


def plain(answer):
    """The answer as plain text for the structured data: table rows become sentences, tags go."""
    t = re.sub(r'</t[hd]>\s*(?=<t[hd])', ': ', answer)
    t = re.sub(r'</tr>', '. ', t)
    t = re.sub(r'<thead>.*?</thead>', '', t, flags=re.S)
    t = re.sub(r'</(p|li)>', ' ', t)
    t = html.unescape(re.sub(r'<[^>]+>', '', t))
    return re.sub(r'\s+', ' ', t).replace(' .', '.').replace('..', '.').strip()


def build():
    ids = set()
    nav, sections, entities = [], [], []
    for cid, eyebrow, title, intro, questions, closing in CATEGORIES:
        nav.append(f'<a href="#{cid}">{title}</a>')
        items = []
        for qid, question, answer in questions:
            assert qid not in ids, qid
            ids.add(qid)
            items.append(f'''        <div class="faq-item" id="{qid}">
          <button class="faq-question" type="button" aria-expanded="false" aria-controls="{qid}-answer">
            {question}
            <span class="faq-icon" aria-hidden="true"></span>
          </button>
          <div class="faq-answer" id="{qid}-answer" role="region">
            {answer}
          </div>
        </div>''')
            entities.append({'@type': 'Question', 'name': html.unescape(question),
                             'acceptedAnswer': {'@type': 'Answer', 'text': plain(answer)}})
        sections.append(f'''    <div class="faq-category reveal" id="{cid}">
      <div class="faq-category-title">
        <span class="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      {f'<p class="faq-intro">{intro}</p>' if intro else ''}
      <div class="faq-list">
{chr(10).join(items)}
      </div>
      {f'<p class="faq-cta">{closing}</p>' if closing else ''}
    </div>''')

    body = f'''<!-- faq:start (built by tools/build_faq.py from tools/faq_content.py: edit those, not this) -->
<section class="page-hero">
  <div class="container">
    <span class="eyebrow">Support &amp; Expertise</span>
    <h1>Frequently Asked Questions</h1>
    <p class="guide-intro">Your guide to 18K gold, gemstones, settings and care, and to ordering from Siaram.</p>
  </div>
</section>

<section class="faq-page">
  <div class="container">
    <div class="faq-tools">
      <label class="faq-search">
        <span class="sr-only">Search the questions</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input type="search" placeholder="Search, e.g. emerald, resize, delivery" autocomplete="off" />
      </label>
      <nav class="faq-nav" aria-label="FAQ categories">
        {chr(10).join('        ' + a for a in nav).strip()}
      </nav>
      <p class="faq-count" role="status" aria-live="polite"></p>
    </div>

{chr(10).join(sections)}

    <div class="faq-empty" hidden>
      <p>No answer matches your search yet. <a href="https://wa.me/96176052068" target="_blank" rel="noopener">Ask us on WhatsApp</a> and we will help.</p>
    </div>

    <div class="faq-note reveal">
      <p>General jewelry guidance on this page is for information; what we offer for a particular piece is confirmed in its
        product description or your custom quote. Can&rsquo;t find what you&rsquo;re looking for? <a href="contact.html">Get in touch</a>.</p>
    </div>
  </div>
</section>
<!-- faq:end -->'''

    page = PAGE.read_text()
    if '<!-- faq:start' in page:
        page = re.sub(r'<!-- faq:start.*?<!-- faq:end -->', lambda m: body, page, flags=re.S)
    else:
        start = page.index('<section class="page-hero">')
        end = page.index('<section class="help-band">')
        page = page[:start] + body + '\n\n' + page[end:]

    data = json.dumps({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': entities},
                      ensure_ascii=False, indent=1).replace('</', '<\\/')
    ld = f'<script type="application/ld+json" id="faq-data">\n{data}\n</script>'
    if 'id="faq-data"' in page:
        page = re.sub(r'<script type="application/ld\+json" id="faq-data">.*?</script>', lambda m: ld, page, flags=re.S)
    else:
        page = page.replace('</head>', ld + '\n</head>', 1)

    plain_title, plain_desc = html.unescape(TITLE), DESCRIPTION
    page = re.sub(r'<title>.*?</title>', f'<title>{TITLE}</title>', page, count=1)
    for attr, val in (('name="description"', plain_desc), ('property="og:description"', plain_desc),
                      ('property="og:title"', plain_title)):
        page = re.sub(rf'<meta {attr} content="[^"]*" />', f'<meta {attr} content="{html.escape(val)}" />', page, count=1)
    PAGE.write_text(page)
    print(f'faq.html: {len(entities)} questions in {len(CATEGORIES)} categories')


if __name__ == '__main__':
    build()
