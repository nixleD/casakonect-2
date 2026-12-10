from decimal import Decimal
from pathlib import Path
import re

rate_updates = {
    'explore_marketplace.html': [
        ("var cur = filterCurrency ? filterCurrency.value : 'USD';", "var cur = filterCurrency ? filterCurrency.value : 'NGN';"),
        ("var r = rates[cur] || rates.USD;", "var r = rates[cur] || rates.NGN;"),
        ("var minP = parseFloat(filterMinPrice ? filterMinPrice.value : '') || 0;", "var selectedRate = rates[filterCurrency ? filterCurrency.value : 'NGN'] || rates.NGN;\n         var minP = (parseFloat(filterMinPrice ? filterMinPrice.value : '') || 0) / selectedRate.mul;"),
        ("var maxP = parseFloat(filterMaxPrice ? filterMaxPrice.value : '') || Infinity;", "var requestedMax = parseFloat(filterMaxPrice ? filterMaxPrice.value : '');\n         var maxP = isNaN(requestedMax) ? Infinity : requestedMax / selectedRate.mul;")
    ],
    'product_details.html': [
        ("var currencySelect = document.getElementById('currency-select');", "var currencySelect = document.getElementById('currency-select');")
    ],
    'checkout.html': [
        ("var fmt = function (v) { return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };",
         "var fmt = function (v) { return '₦' + (v * 1393).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };")
    ],
    'shopping_cart.html': [
        ("return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });",
         "return '₦' + (val * 1393).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });")
    ]
}

currency_options = '<option value="NGN" selected>NGN (₦)</option>\n                    <option value="USD">USD ($)</option>'
price_pattern = re.compile(r'(?P<minus>-?)\$(?P<value>\d[\d,]*(?:\.\d{1,2})?)')
converted_count = 0

for page in Path('.').glob('*.html'):
    raw = page.read_bytes()
    source = raw.decode('utf-8')
    updated = source
    if page.name in ('explore_marketplace.html', 'product_details.html'):
        rates = "var rates = { NGN: { sym: '₦', mul: 1393 }, USD: { sym: '$', mul: 1 }, EUR: { sym: '\\u20AC', mul: 0.92 }, GBP: { sym: '\\u00A3', mul: 0.79 } };"
        updated, count = re.subn(r"^\s*var rates = \{[^\r\n]*\};", lambda match: '      ' + rates, updated, count=1, flags=re.MULTILINE)
        if count != 1:
            raise ValueError(f'Missing currency rates in {page.name}')
    for old, new in rate_updates.get(page.name, []):
        if new in updated:
            continue
        if old not in updated:
            raise ValueError(f'Missing expected formatter in {page.name}: {old}')
        updated = updated.replace(old, new)
    if page.name in ('explore_marketplace.html', 'product_details.html'):
        old_option = '<option value="USD">USD ($)</option>'
        if old_option in updated and 'value="NGN" selected' not in updated:
            updated = updated.replace(old_option, currency_options, 1)

    def convert(match):
        global converted_count
        amount_text = match.group('value')
        amount = Decimal(amount_text.replace(',', '')) * Decimal('1393')
        converted_count += 1
        if '.' in amount_text:
            rendered = f'{amount:,.2f}'
        else:
            rendered = f'{amount:,.0f}'
        return match.group('minus') + '₦' + rendered

    updated = price_pattern.sub(convert, updated)
    if updated != source:
        page.write_bytes(updated.encode('utf-8'))

app = Path('app.js')
app_source = app.read_text(encoding='utf-8')
app_source = app_source.replace("var symbols = { NGN: '₦', USD: '$', EUR: '\\u20AC', GBP: '\\u00A3' };", "var symbols = { NGN: '₦', USD: '$', EUR: '\\u20AC', GBP: '\\u00A3' };")
app.write_text(app_source, encoding='utf-8', newline='')
print(f'Converted {converted_count} static USD amounts at ₦1,393/USD.')
