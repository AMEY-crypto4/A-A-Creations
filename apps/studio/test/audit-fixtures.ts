// HTML fixtures for the website audit tests. Made-up businesses and 90000-series phone numbers only.

export const GOOD_HTML = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sample Gold House | Jewellers in Zaveri Bazaar, Mumbai</title>
<meta name="description" content="Hallmarked gold and diamond jewellery in Zaveri Bazaar, Mumbai. See the catalogue and order on WhatsApp.">
<meta property="og:title" content="Sample Gold House">
<meta property="og:image" content="https://sample-gold.example/og.jpg">
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="/site.css">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"JewelryStore","name":"Sample Gold House","telephone":"+91 90000 00001"}</script>
</head><body>
<h1>Sample Gold House</h1>
<img src="/ring.jpg" alt="Gold ring"><img src="/necklace.jpg" alt="Necklace">
<p>Call <a href="tel:+919000000001">+91 90000 00001</a> or <a href="https://wa.me/919000000001">WhatsApp us</a>.</p>
<p><a href="https://maps.app.goo.gl/sample">Get directions</a></p>
<footer>© 2015–2026 Sample Gold House</footer>
</body></html>`;

export const BAD_HTML = `<html><head><title>Home</title></head>
<body><table><tr><td><table><tr><td><table><tr><td>
<img src="logo.gif"><img src="shop.jpg">
<p>Welcome to our shop.</p>
<p>Copyright 2016</p>
</td></tr></table></td></tr></table></td></tr></table></body></html>`;

export const NOINDEX_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex,nofollow"><title>Sample Clinic Andheri - Family doctor</title></head><body><h1>Clinic</h1></body></html>`;
