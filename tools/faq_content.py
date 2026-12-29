# The questions and answers on faq.html. tools/build_faq.py turns them into the page (accordions, category
# links, search) and into the FAQPage structured data, so the two always say the same thing.
#
# General jewelry education is checked against the Siaram Jewelry Expert Cheat Sheet (course notes, verified
# against GIA). Anything about Siaram itself (what we use, what we offer, prices, delivery, payment, returns,
# warranty, custom orders) must match the policy pages: change those first, then this file.
#
# Each category: (id, eyebrow, title, intro, questions, closing line or None).
# Each question: (id, question, answer HTML). Tables use table(); keep answers short; link out for depth.

WA = 'https://wa.me/96176052068'


def table(head, rows):
    th = ''.join(f'<th scope="col">{h}</th>' for h in head)
    body = ''.join('<tr>' + ''.join(
        (f'<th scope="row">{c}</th>' if i == 0 else f'<td data-label="{head[i]}">{c}</td>') for i, c in enumerate(r))
        + '</tr>' for r in rows)
    return f'<div class="faq-table-wrap"><table class="faq-table"><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table></div>'


def wa(text):
    return f'<a href="{WA}" target="_blank" rel="noopener">{text}</a>'


CATEGORIES = [
  ('gold', 'Materials', 'Gold &amp; Materials',
   'What your jewelry is made of decides how it looks, wears and ages.',
   [
    ('what-is-18k-gold', 'What is 18K gold?',
     '<p>18K (18 karat) gold is <strong>75% pure gold</strong>, mixed with other metals that make it strong enough to '
     'wear every day and give it its colour. It is the classic standard for fine jewelry: rich in colour, durable and '
     'made to last for years.</p>'
     '<p>Every Siaram piece is made in <strong>solid 18K gold</strong>, not plated or filled gold. '
     'See <a href="materials.html#gold">our gold colours</a>.</p>'),
    ('18k-vs-14k-vs-24k', 'What is the difference between 18K, 14K and 24K gold?',
     '<p>The karat tells you how much of the metal is pure gold. More gold means a richer colour, but also a softer metal.</p>'
     + table(['Karat', 'Pure gold', 'What to expect'], [
        ['24K', 'About 99.9%', 'Very soft and bends easily; kept for special or traditional pieces, not delicate everyday designs.'],
        ['18K', '75%', 'The fine jewelry balance of rich colour and everyday strength. Our standard.'],
        ['14K', '58.3%', 'More alloy: often harder and less expensive, with a paler colour.'],
       ]) +
     '<p>Karat (K) measures gold purity. It is not the same as carat (ct), the weight of a gemstone.</p>'),
    ('yellow-white-rose-gold', 'What is the difference between yellow, white and rose gold?',
     '<p>All three are 18K gold (75% pure gold). The colour comes from the other 25%.</p>'
     + table(['Gold colour', 'How it is made', 'Good to know'], [
        ['Yellow', 'Gold with silver and copper', 'Classic warm hue; keeps its colour for life. Usually in stock.'],
        ['Rose', 'More copper', 'Soft pink blush, slightly harder than yellow; the colour deepens gently over time. Made to order.'],
        ['White', 'Gold with white metals, finished with rhodium', 'Bright silvery look; the rhodium finish can soften with wear and be renewed by a jeweler. Made to order.'],
       ]) +
     '<p>Each Siaram design can be made in all three colours. See <a href="materials.html#gold">gold colours</a>.</p>'),
    ('does-gold-tarnish', 'Can gold jewelry tarnish?',
     '<p>Pure gold does not rust or tarnish. Because 18K gold also contains other metals, it can occasionally take on a '
     'slight film from perfume, lotion, chlorine or sweat. This is a surface film, not damage, and a gentle clean '
     'brings back the shine.</p>'
     '<p>To keep pieces bright, put jewelry on after perfume and lotion, remove it to swim or clean, and store each piece '
     'in a dry pouch. White gold&rsquo;s rhodium finish can soften over time and can be renewed by a jeweler.</p>'),
    ('is-gold-hypoallergenic', 'Is gold jewelry hypoallergenic?',
     '<p>High-karat gold is often well tolerated, but no jewelry can be guaranteed hypoallergenic. In 18K gold, the 25% '
     'that is not gold is other metals, and some people react to particular metals such as nickel or copper. White gold '
     'can contain nickel even under its rhodium finish, and rhodium plating is not a permanent barrier.</p>'
     '<p>If you have a known metal sensitivity, '
     + wa('message us on WhatsApp') + ' before ordering and we will tell you what we can confirm about the alloy.</p>'),
    ('siaram-materials', 'What materials does Siaram Jewelry use?',
     '<p>Every Siaram piece is <strong>solid 18K gold</strong>, in yellow, rose or white. Our collection pieces are set with '
     '<strong>zircon</strong> (in white, black, red or blue, depending on the design) and some with '
     '<strong>freshwater pearls</strong>. Each product page names its stones, and we never describe zircon as diamond.</p>'
     '<p>For a custom piece, other gemstones, or a stone you already own, can be discussed: see '
     '<a href="custom.html">custom pieces</a>.</p>'),
   ], None),

  ('gemstones', 'Gemstones', 'Diamonds &amp; Gemstones',
   'A short guide to choosing stones with confidence, and to what sets them apart.',
   [
    ('diamond-4cs', 'What are the 4Cs of diamonds?',
     '<p>The 4Cs describe a diamond&rsquo;s quality and value together:</p>'
     '<ul><li><strong>Cut</strong>: how well the proportions, symmetry and polish return light. It matters most for sparkle.</li>'
     '<li><strong>Colour</strong>: graded from D (colourless) to Z (light yellow or brown). G&ndash;J is near colourless.</li>'
     '<li><strong>Clarity</strong>: how few inclusions and blemishes it has, from Flawless (FL) to Included (I1&ndash;I3).</li>'
     '<li><strong>Carat</strong>: weight, not size. 1 carat = 0.2 g.</li></ul>'
     '<p>Choose for beauty, not weight alone: a well-cut, eye-clean stone often looks better than a heavier one.</p>'),
    ('carat-vs-karat', 'What is the difference between carat and karat?',
     '<p><strong>Carat (ct)</strong> is the weight of a gemstone: 1 carat = 0.2 g = 100 &ldquo;points&rdquo;. '
     '<strong>Karat (K)</strong> is the purity of gold: 18K is 75% gold. They sound alike but measure different things.</p>'),
    ('natural-vs-lab-diamonds', 'What is the difference between natural and laboratory-grown diamonds?',
     '<p>Both are real diamond, with the same hardness and sparkle. A natural diamond formed in the earth; a '
     'laboratory-grown diamond is made in a laboratory (by methods called HPHT or CVD). Lab-grown diamonds usually '
     'cost less for the same look. Either way, a reputable seller tells you clearly which one it is, and any treatment.</p>'),
    ('zircon-cz-diamond', 'What is the difference between zircon, cubic zirconia and diamond?',
     table(['Stone', 'What it is', 'Hardness (Mohs)'], [
        ['Diamond', 'Natural or lab-grown carbon; the hardest gemstone', '10'],
        ['Natural zircon', 'A natural mineral with bright sparkle; a December birthstone', '6.5&ndash;7.5'],
        ['Cubic zirconia (CZ)', 'A man-made diamond simulant; not related to zircon', 'About 8&ndash;8.5'],
       ]) +
     '<p>Zircon and cubic zirconia sound alike but are different materials, and neither is diamond. Siaram pieces are '
     'described as zircon, and we never present zircon as diamond.</p>'),
    ('everyday-gemstones', 'Which gemstones are best for everyday wear?',
     '<p>For rings and bracelets worn every day, choose stones that resist scratches (hardness) and chips (toughness):</p>'
     + table(['Stone', 'Hardness', 'Everyday wear'], [
        ['Diamond', '10', 'Excellent'],
        ['Ruby, sapphire', '9', 'Excellent'],
        ['Aquamarine, emerald', '7.5&ndash;8', 'Good, but emerald needs a protective setting and gentle care'],
        ['Amethyst, citrine, garnet', '6.5&ndash;7', 'Good with care; a bezel helps in rings'],
        ['Pearl, opal, turquoise', '2.5&ndash;6.5', 'Best in earrings and pendants'],
       ]) +
     '<p>The <a href="materials.html#gemstones">gemstone guide</a> shows each stone with its hardness and best settings.</p>'),
    ('gemstone-value', 'What determines the value of a gemstone?',
     '<p>Mainly <strong>colour</strong> (a vivid, even colour is prized), <strong>clarity</strong> (judged for each '
     'type of stone: emeralds, for example, are expected to have inclusions), <strong>cut</strong>, '
     '<strong>size</strong>, rarity, and whether the stone is natural, laboratory-grown or treated. Many gemstones are '
     'routinely treated, for example by heating; a reputable seller discloses this. &ldquo;Semi-precious&rdquo; is a '
     'traditional label, not a measure of value.</p>'),
    ('gemstone-meanings', 'What do different gemstones symbolise?',
     '<p>These are traditional associations, not scientific claims, and part of what makes a piece personal:</p>'
     + table(['Stone', 'Traditionally symbolises'], [
        ['Diamond', 'Enduring love, commitment, strength'],
        ['Emerald', 'Renewal, hope, growth'],
        ['Ruby', 'Passion, courage, devotion'],
        ['Sapphire', 'Loyalty, wisdom, trust'],
        ['Pearl', 'Purity, elegance, emotional balance'],
        ['Zircon', 'Clarity, wisdom, confidence'],
       ]) +
     '<p>See every stone, and the <a href="materials.html#birthstones">birthstone for each month</a>.</p>'),
    ('pearl-types', 'What are the different types of pearls?',
     table(['Type', 'Typical character'], [
        ['Freshwater', 'Mostly from China; many shapes and colours; the most accessible fine pearls.'],
        ['Akoya', 'Japan and China; classic white with rosy overtones; usually smaller, with high lustre.'],
        ['South Sea', 'Australia, Indonesia, the Philippines; large white, silver or golden pearls.'],
        ['Tahitian', 'French Polynesia; dark body colours with green or peacock overtones.'],
       ]) +
     '<p>Siaram uses <strong>freshwater pearls</strong>, as in the <a href="product-fatima-pearl-earrings.html">Hamsa Pearl Earrings</a> '
     'and the <a href="product-seahorse-pearl-bracelet.html">Seahorse Pearl Bracelet</a>. Pearls are soft (2.5 on the Mohs scale), '
     'so they suit earrings, pendants and bracelets worn with care.</p>'),
   ], 'Not sure which stone suits you? ' + wa('Ask us on WhatsApp') + ' for personal advice.'),

  ('cuts', 'Cuts', 'Gemstone Cuts',
   'The cut is the shape a stone is given. It decides how it catches the light, and how the piece looks on you.',
   [
    ('gemstone-cuts', 'What are the different gemstone cuts?',
     table(['Cut', 'Look', 'Watch for'], [
        ['Round brilliant', 'Classic; the most sparkle', 'Usually the highest price per carat'],
        ['Oval', 'Elegant; lengthens the finger', 'A dark &ldquo;bow-tie&rdquo; across the middle'],
        ['Pear', 'Teardrop; romantic', 'The point can chip; protect it'],
        ['Marquise', 'Long and slender', 'Two points to protect'],
        ['Princess', 'Square, crisp and brilliant', 'Sharp corners need protecting'],
        ['Cushion', 'Soft square; vintage', 'Few concerns; soft corners'],
        ['Emerald cut', 'Long rectangle of mirror-like steps', 'Shows inclusions clearly'],
        ['Asscher', 'Square step cut; Art Deco', 'Shows inclusions clearly'],
        ['Radiant', 'Clipped corners with brilliant sparkle', 'Few concerns; durable corners'],
        ['Heart', 'Romantic', 'Best at larger sizes; the point needs protecting'],
        ['Baguette', 'Slim rectangle; side and accent stones', 'Sharp corners'],
        ['Cabochon', 'Smooth dome, no facets', 'Used for opal, turquoise and pearls; less sparkle'],
       ]) +
     '<p>See the cuts illustrated in our <a href="materials.html#cuts">cut guide</a>.</p>'),
    ('most-sparkle', 'Which diamond cuts have the most sparkle?',
     '<p>The <strong>round brilliant</strong> is designed for maximum sparkle. Other brilliant-style cuts (oval, cushion, '
     'radiant, princess, pear and marquise) also sparkle strongly. Step cuts such as emerald and Asscher give calm, '
     'mirror-like flashes rather than glitter. Cut quality (proportions, symmetry, polish) matters as much as the shape.</p>'),
    ('cuts-look-larger', 'Which cuts make a gemstone look larger?',
     '<p>Elongated shapes, <strong>oval, marquise and pear</strong>, spread the stone&rsquo;s weight across a larger '
     'surface, so they look bigger than a round stone of the same carat weight, and they lengthen the finger. A halo of '
     'small stones also makes the centre stone look larger.</p>'),
    ('cuts-everyday', 'Which cuts are best for everyday jewelry?',
     '<p>Shapes without sharp points: <strong>round, oval, cushion and radiant</strong>. Pointed or cornered cuts '
     '(pear, marquise, princess, heart) are just as beautiful but need a protective setting, as they can chip at the tips.</p>'),
    ('brilliant-vs-step', 'What is the difference between brilliant and step cuts?',
     '<p><strong>Brilliant cuts</strong> (such as round, oval and pear) have many triangular facets that scatter light into '
     'sparkle and help hide small inclusions. <strong>Step cuts</strong> (such as emerald, Asscher and baguette) have long, '
     'parallel facets like steps, which create a &ldquo;hall of mirrors&rdquo; effect and show the stone&rsquo;s colour and '
     'clarity clearly, so they call for a cleaner stone.</p>'),
    ('shapes-need-protection', 'Which gemstone shapes need extra protection?',
     '<p>Any shape with a point or sharp corner: <strong>pear, marquise, heart, princess, trilliant and baguette</strong>. '
     'Protect each tip with a V-prong, a claw or a fitted bezel, especially on a ring worn every day.</p>'),
   ], None),

  ('settings', 'Settings', 'Jewelry Settings',
   'The setting is how the gold holds the stone: it decides the look, the sparkle and how protected the stone is.',
   [
    ('setting-types', 'What are the different types of jewelry settings, and their pros and cons?',
     table(['Setting', 'Advantages', 'Watch for'], [
        ['Prong (claw)', 'Lets in the most light; shows the stone', 'Can snag; prongs wear and should be checked'],
        ['Bezel', 'A rim of gold protects the edge; smooth and secure', 'Shows a little less of the stone'],
        ['Flush', 'Stone sits level with the gold; no snagging', 'Smaller look; not for fragile stones'],
        ['Channel', 'A smooth row between two gold walls', 'Harder to resize; dirt collects between stones'],
        ['Bar', 'Clean, open rhythm of stones', 'Stone sides are exposed'],
        ['Pav&eacute;', 'Continuous sparkle; little metal visible', 'Tiny stones can loosen; check often'],
        ['Halo', 'Makes the centre look larger and brighter', 'More small stones to look after'],
        ['Cluster', 'A big look from smaller stones', 'More settings to inspect'],
        ['Cathedral', 'Raises the stone on elegant arches', 'Higher, so it can catch'],
        ['Tension', 'The stone appears to float', 'Only for very hard stones; difficult to resize'],
       ]) +
     '<p>See them illustrated in our <a href="materials.html#settings">settings guide</a>.</p>'),
    ('most-protective-settings', 'Which settings protect a stone the most?',
     '<p><strong>Bezel</strong> (a full rim is the safest), <strong>flush</strong> and <strong>channel</strong> settings '
     'surround the stone with gold, so its edges are protected from knocks. They are the best choice for softer stones '
     'such as emerald, opal or pearl, and for an active lifestyle.</p>'),
    ('most-sparkle-settings', 'Which settings show off the most sparkle?',
     '<p><strong>Prong</strong> settings let the most light into the stone. <strong>Halo</strong> and '
     '<strong>pav&eacute;</strong> add sparkle with small accent stones, and a <strong>cathedral</strong> setting lifts '
     'the stone so light reaches it from the sides.</p>'),
    ('everyday-settings', 'Which settings are best for everyday wear?',
     '<p>Low-profile, smooth settings: a <strong>low bezel</strong>, <strong>flush</strong> accents, a '
     '<strong>channel</strong> band, or a low prong setting with secure claws. Avoid high cathedral settings and exposed '
     'points if you work with your hands, play sport or wear the piece every day.</p>'),
    ('engagement-ring-settings', 'Which settings are best for engagement rings?',
     '<p>A <strong>prong solitaire</strong> is timeless and shows off the stone; a <strong>bezel</strong> is the most '
     'secure for daily life; a <strong>halo</strong> gives a larger, brighter look; a <strong>three-stone</strong> design '
     'adds meaning and balance. A lower setting suits an active lifestyle and sits better next to a wedding band.</p>'),
    ('solitaire-halo-three-stone', 'What is the difference between a solitaire, a halo and a three-stone design?',
     table(['Design', 'What it is', 'Best for'], [
        ['Solitaire', 'One focal stone', 'A timeless, simple look that shows off the stone'],
        ['Halo', 'A centre stone framed by small stones', 'More sparkle and a larger look'],
        ['Three-stone', 'A centre stone with one stone on each side', 'Symbolism (past, present, future) and balance'],
       ]) +
     '<p>Each can be combined with a protective setting, for example a bezel-set centre within a halo.</p>'),
   ], None),

  ('care', 'Care Guide', 'Jewelry Care &amp; Storage',
   'Small habits keep fine jewelry beautiful for years. See also our <a href="care-guide.html">care guide</a>.',
   [
    ('clean-18k-gold', 'How should I clean my 18K gold jewelry?',
     '<p>For solid gold pieces without delicate stones: soak briefly in warm (not hot) water with a little mild dish soap, '
     'brush gently with a soft brush, rinse in a bowl (not over an open drain), and dry with a soft, lint-free cloth.</p>'
     '<p>Pieces worn daily benefit from a light clean every few weeks. Pieces with pearls or delicate stones need '
     'gentler care, below. Avoid abrasive pastes, toothpaste and polishing cloths on white gold&rsquo;s rhodium finish.</p>'),
    ('clean-gemstones', 'How should I clean different gemstones?',
     '<p>Always clean a piece by its <strong>most delicate</strong> material: a gold bracelet with pearls gets pearl care.</p>'
     + table(['Stones', 'At home', 'Avoid'], [
        ['Diamond, ruby, sapphire, aquamarine', 'Warm water, mild soap, soft brush; rinse and dry', 'Harsh chemicals'],
        ['Zircon, amethyst, citrine, garnet, topaz', 'Brief wash in warm soapy water; dry well', 'Steam, ultrasonic cleaners, sudden heat'],
        ['Emerald, opal', 'Wipe with a soft cloth dampened in mild soapy water; dry at once', 'Soaking, steam, ultrasonic'],
        ['Pearl, turquoise, mother-of-pearl', 'Wipe gently with a soft, slightly damp cloth after wear', 'Soaking, chemicals, any machine'],
       ]) +
     '<p>Treated, filled or glued stones need the gentlest care: a soft damp cloth only.</p>'),
    ('precious-stone-care', 'How should I care for emeralds, rubies, sapphires, diamonds and pearls?',
     '<ul><li><strong>Diamonds, rubies and sapphires</strong> are hard and durable: warm soapy water and a soft brush. '
     'They can still chip from a hard knock, so check the setting regularly.</li>'
     '<li><strong>Emeralds</strong> often contain natural inclusions and are commonly oiled: wipe gently, never soak, '
     'and avoid heat, steam and ultrasonic cleaners.</li>'
     '<li><strong>Pearls</strong> are soft: put them on last, wipe them after wear, and never soak them. Keep them away '
     'from perfume, hairspray and cosmetics.</li></ul>'),
    ('store-jewelry', 'How should I store my jewelry?',
     '<p>Keep each piece in its own soft pouch or lined compartment, so harder stones don&rsquo;t scratch other pieces and '
     'chains don&rsquo;t tangle. Fasten necklace clasps before putting them away. Store pearls and opals somewhere cool, '
     'not airtight or very dry, and lay pearl strands flat. Wipe off sweat and lotion and let pieces dry before storing.</p>'
     '<p>When travelling, use a case with separate compartments and keep your jewelry with you.</p>'),
    ('shower-swim-exercise', 'Can I shower, swim or exercise while wearing my jewelry?',
     '<p>We recommend taking your jewelry off. Solid 18K gold won&rsquo;t rust, but chlorine and salt water can harm gold '
     'alloys and stones over time, soap and lotion leave a film that dulls sparkle, and sport, gardening or heavy lifting '
     'can bend prongs, knock stones or snap a chain. Pearls and softer stones should never be worn in water.</p>'),
    ('ultrasonic-cleaner', 'Can I use an ultrasonic jewelry cleaner?',
     '<p>We don&rsquo;t recommend it for Siaram pieces at home. Vibration can loosen small stones and damage pearls '
     '(which are glued onto a post), zircon, emeralds, opals and any treated stone. Even hard stones can be affected if '
     'they have inclusions. Warm water, mild soap and a soft brush are safer.</p>'),
    ('chemicals-to-avoid', 'What products or chemicals should I avoid?',
     '<p>Chlorine and bleach, ammonia, acetone (nail polish remover), household cleaners, and abrasive pastes or '
     'toothpaste. Put jewelry on after perfume, lotion, hairspray and make-up have dried, and remove it before cleaning '
     'the house or applying sunscreen.</p>'),
    ('professional-inspection', 'How often should I have my jewelry professionally checked?',
     '<p>Every <strong>6&ndash;12 months</strong> for pieces you wear often, and sooner after a knock or if anything '
     'feels loose. A jeweler checks prongs, settings, clasps and links before a small problem becomes a lost stone. '
     'For a Siaram piece, <a href="return-repair.html">send us a request</a> and we will advise.</p>'),
   ], None),

  ('custom', 'Made for You', 'Engagement Rings &amp; Custom Jewelry',
   'Every custom piece starts with how it will be worn, then the stone, its shape and setting, and finally the gold, budget and care.',
   [
    ('choose-engagement-ring', 'How do I choose an engagement ring?',
     '<p>Start with <strong>lifestyle</strong>: how often it will be worn and how active the wearer&rsquo;s hands are. Then choose the '
     '<strong>stone</strong> (diamond, or a coloured stone such as sapphire or ruby), its <strong>shape</strong>, a '
     '<strong>setting</strong> that protects it, and the <strong>gold colour</strong>. Confirm the ring size, and think '
     'about how it will sit with a wedding band.</p>'
     '<p>Siaram does not have an engagement ring collection: an engagement ring can be designed as a '
     '<a href="custom.html">custom piece</a>.</p>'),
    ('gemstone-for-lifestyle', 'Which gemstone suits my lifestyle?',
     table(['If you want…', 'Consider'], [
        ['Something for every day, with colour', 'Sapphire or ruby: very hard and durable'],
        ['Timeless sparkle', 'Diamond, round or oval'],
        ['A green stone', 'Emerald in a protective bezel, worn with care'],
        ['Delicate softness', 'Pearl or opal in earrings or a pendant rather than a daily ring'],
        ['A meaningful colour within budget', 'A smaller quality stone, a cluster, or a birthstone'],
       ])),
    ('choose-cut-and-setting', 'How do I choose the right cut and setting?',
     '<p>Pair them for how the piece will be worn. For every day: round, oval or cushion in a low bezel or secure '
     'prongs. For maximum sparkle: a round brilliant in prongs or a halo. For a vintage look: an emerald cut in a bezel '
     'or low prongs. Pointed shapes (pear, marquise, heart) need their tips protected. See the '
     '<a href="#cuts">cuts</a> and <a href="#settings">settings</a> answers above.</p>'),
    ('birthstones-in-custom', 'Can I include birthstones or meaningful stones in a custom design?',
     '<p>Yes. A birthstone, a stone in a meaningful colour, initials or a name in Arabic or English can all be part of a '
     'custom piece, and you can bring a stone you already own: we agree its description and condition with you first, and '
     'check it can be set safely. See the <a href="materials.html#birthstones">birthstones</a>.</p>'),
    ('choose-gold-stone-setting', 'Can I choose my gold colour, gemstone and setting?',
     '<p>Yes. Any custom piece can be made in 18K yellow, rose or white gold, and you choose the stones, cut and setting. '
     'Not sure? We recommend what suits your idea and budget. Collection pieces can also be made in rose or white gold to order.</p>'),
    ('custom-request-info', 'What should I include when requesting a custom piece?',
     '<ul><li>The type of piece and who will wear it, and how often</li>'
     '<li>A sketch, a reference photo, or the feeling you want it to carry</li>'
     '<li>Your preferred gold colour, stones, cut and setting, if you know them</li>'
     '<li>The size or length (see the <a href="size-guide.html">size guide</a>)</li>'
     '<li>Your budget, and any date you need it by</li></ul>'
     '<p><a href="custom.html#request">Request a custom piece</a>, or ' + wa('message us on WhatsApp') + '.</p>'),
    ('custom-price-factors', 'What decides the price of a custom piece?',
     '<p>Mainly the <strong>weight of gold</strong> and the gold price on the day, the <strong>stones</strong> (type, '
     'size, quality and number), and the <strong>complexity</strong> of the design and setting. We send you the final '
     'design with its price before anything is made; there is no design fee. Quotes are held for 48 hours, after which '
     'they may change with the price of gold. See our <a href="custom-orders.html">custom orders policy</a>.</p>'),
    ('custom-or-personalised', 'Do you offer custom or personalised jewelry?',
     '<p>Yes &mdash; we offer personalised and custom-made pieces, including name necklaces or bracelets in Arabic or English, and bespoke designs. They are paid in two parts: a 50% deposit once you approve the design, by a Whish payment link we send you on WhatsApp, and the remaining 50% before delivery or pick-up. See <a href="custom.html">how custom pieces work</a>.</p>'),
   ], 'Planning something meaningful? ' + wa('Book a design conversation on WhatsApp') + '.'),

  ('repairs', 'Aftercare', 'Jewelry Maintenance &amp; Repairs',
   'Stop wearing a piece if a stone moves, a clasp fails or a setting cracks, and have it looked at.',
   [
    ('loose-gemstone', 'What should I do if a gemstone becomes loose?',
     '<p>Stop wearing the piece straight away and keep it in a pouch, so the stone isn&rsquo;t lost. A jeweler can '
     'tighten or re-tip the prongs, or repair the setting. For a Siaram piece, <a href="return-repair.html">send us a '
     'repair request</a> with photos: manufacturing defects are covered by our one-year <a href="warranty.html">warranty</a>.</p>'),
    ('ring-resizing', 'Can a ring be resized?',
     '<p>Many rings can be resized by a jeweler. Some designs are difficult or impossible to resize, such as channel, '
     'pav&eacute;, eternity and tension settings, and some open or patterned bands. For a Siaram ring, we can assess '
     'resizing as a paid service and send you a quote before any work. Check your size first with our '
     '<a href="size-guide.html#rings">ring size guide</a>.</p>'),
    ('chain-clasp-repair', 'Can a broken chain or clasp be repaired?',
     '<p>Usually, yes: a jeweler can solder a chain or replace damaged links or a clasp. For a Siaram piece, we assess '
     'it under our <a href="warranty.html">warranty</a> if it is a manufacturing defect, or quote it as a paid repair.</p>'),
    ('chipped-gemstone', 'Can a scratched or chipped gemstone be repaired?',
     '<p>Sometimes. A specialist gem cutter may be able to re-polish or re-cut a stone, but it can lose weight and the '
     'result depends on the stone. Often, replacing the stone is the better option. Ask us and we will tell you what is possible.</p>'),
    ('when-professional-maintenance', 'When should I take my jewelry to a jeweler?',
     '<p>Straight away if a stone moves or is missing, a prong is bent or catches on fabric, a clasp no longer closes '
     'securely, a chain stretches, or a setting looks cracked. Otherwise, a check every 6&ndash;12 months for pieces you '
     'wear often. Leave soldering, resizing and stone setting to a professional.</p>'),
   ], None),

  ('orders', 'Shopping With Us', 'Orders &amp; Gifting',
   None,
   [
    ('gift-siaram', 'Can I gift Siaram Jewelry?',
     '<p>Absolutely &mdash; pieces can be bought and given as a gift. Alternatively, Siaram Jewelry offers digital gift vouchers from US$100, issued to a named recipient and valid for six months (see our <a href="gift-vouchers.html">Gift Voucher policy</a>). You can <a href="gift-voucher.html">order a gift voucher here</a>; gift vouchers are final sale.</p>'),
    ('return-earrings', 'Can I return or exchange earrings?',
     '<p>No. For hygiene reasons, earrings are final sale and cannot be returned or exchanged. If a piece arrives faulty, damaged or incorrect, tell us and we will put it right under our <a href="returns.html">Returns</a> and <a href="warranty.html">Warranty</a> policies.</p>'),
    ('account-needed', 'Do I need an account to order?',
     '<p>No &mdash; you can check out as a guest. An account saves your details and addresses, keeps a wishlist and shows your order history.</p>'),
   ], None),

  ('delivery', 'Delivery &amp; Payment', 'Shipping, Tracking &amp; Payment',
   None,
   [
    ('delivery-time', 'How long does delivery take?',
     '<p>In-stock pieces normally reach you within <strong>2&ndash;3 business days</strong> in Beirut and nearby (Jnah to Dbayeh, up to Baabda) and <strong>3&ndash;4 business days</strong> elsewhere in Lebanon, from your order and payment. If a design has to be made for you, it is usually ready in <strong>7&ndash;10 days</strong>, up to 2&ndash;3 weeks in busy seasons (Christmas and before summer); custom pieces take the same time from your approved design and payment. Orders placed outside business hours (Monday to Friday, 9 am to 5 pm Lebanon time) start the next business day. Need it by a certain date? Tell us before ordering. See <a href="shipping.html#delivery-estimates">Shipping &amp; Delivery</a>.</p>'),
    ('delivery-areas', 'Where do you deliver?',
     '<p>Anywhere in Lebanon except the South, Nabatieh and Baalbek-Hermel, which we can\'t deliver to at the moment. We don\'t ship abroad yet.</p>'),
    ('pick-up', 'Can I pick up my order instead?',
     '<p>Yes. Choose <strong>Pick up (free)</strong> at checkout and pick a day and time (Monday to Friday, 10 am to 12 pm or 2 pm to 4 pm). We message you on WhatsApp to confirm your time and send you the pick-up address. If you pay in cash, you pay when you pick it up. See <a href="shipping.html#pick-up">Pick-up</a>.</p>'),
    ('delivery-cost', 'How much does delivery cost?',
     '<p>The delivery fee depends on your area and is shown at checkout before you order. You pay it to the driver in cash when your order arrives. Pick-up is free.</p>'),
    ('tracking', 'Can I track my order?',
     '<p>Yes. Tracking is available when your order is dispatched: we email it to you, and if you have an account you can also follow it under <a href="account.html#orders">My Account &rarr; Orders</a>.</p>'),
    ('payment', 'How can I pay?',
     '<p>In-stock pieces are paid in <strong>cash</strong> (to the driver on delivery, or when you pick up your order), or online: choose <strong>Pay online by Whish payment link</strong> at checkout and we send you the <strong>Whish</strong> payment link on WhatsApp; we send your order, or have it ready to pick up, once it is paid. Pieces made to order (rose or white gold, or out of stock) are paid in two parts by <strong>Whish</strong>: a 50% deposit before we start making them and the remaining 50% before delivery or pick-up; we send you the payment links on WhatsApp. Custom and personalised pieces are paid in two parts by Whish payment link, sent on WhatsApp: a 50% deposit once you approve the design and quote, before we start making them, and the remaining 50% before delivery or pick-up. The delivery fee is always paid to the driver in cash; pick-up is free. Gift-voucher credit is taken off your jewellery first (it does not cover delivery). Online payments are made by Whish payment link only.</p>'),
    ('damaged-or-missing', 'What if my parcel arrives damaged or doesn\'t arrive?',
     '<p>Please check your parcel when it arrives. If it looks opened or damaged, take a photo if you can and tell us, preferably within 48 hours. If your order hasn\'t arrived within the estimate, contact us and we\'ll follow it up with the courier. See <a href="shipping.html#delayed-lost-or-damaged-deliveries">late, lost or damaged deliveries</a>.</p>'),
   ], None),
]
