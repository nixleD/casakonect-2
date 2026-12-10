(function () {
  'use strict';

  var CART_KEY = 'casakonect.cart.v1';
  var PROFILE_KEY = 'casakonect.profile.v1';
  var ORDERS_KEY = 'casakonect.orders.v1';
  var LAST_ORDER_KEY = 'casakonect.lastOrder.v1';
  var VENDOR_KEY = 'casakonect.vendor.v1';
  var CURRENT_PRODUCT_KEY = 'casakonect.currentProduct.v1';
  var defaults = [
    { id: 'acoustic-headphones', name: 'Acoustic Headphones', price: 340, vendor: 'Nordic Sound', category: 'Electronics & Technology', image: 'images/headphones.jpg', qty: 1 },
    { id: 'fjord-anc-earbuds', name: 'Fjord ANC Earbuds', price: 185, vendor: 'Nordic Sound', category: 'Electronics & Technology', image: 'images/headphones.jpg', qty: 1 },
    { id: 'wool-overshirt', name: 'Wool Overshirt', price: 310, vendor: 'Solis Tailoring', category: 'Fashion & Clothing', image: 'images/fashion.jpg', qty: 1 },
    { id: 'meridian-watch', name: 'Meridian Watch', price: 680, vendor: 'Solis Tailoring', category: 'Fashion & Clothing', image: 'images/fashion.jpg', qty: 1 }
  ];

  function read(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* Storage may be disabled. */ }
  }

  function getCart() {
    var cart = read(CART_KEY, null);
    if (!Array.isArray(cart)) {
      cart = defaults.map(function (item) { return Object.assign({}, item); });
      write(CART_KEY, cart);
    }
    return cart;
  }

  function slug(value) {
    return String(value || '').toLowerCase().replace(/&amp;/g, 'and').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function cartQuantity(cart) {
    return cart.reduce(function (sum, item) { return sum + (parseInt(item.qty, 10) || 0); }, 0);
  }

  function updateBadges() {
    var count = cartQuantity(getCart());
    ['cart-count', 'header-cart-count'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(count);
    });
    var cartButton = document.getElementById('cart-btn');
    if (cartButton) cartButton.setAttribute('aria-label', 'Shopping cart with ' + count + ' items');
  }

  function saveCart(cart) {
    write(CART_KEY, cart);
    updateBadges();
  }

  function addToCart(product, quantity) {
    if (!product || !product.name) return;
    var cart = getCart();
    var id = product.id || slug(product.name);
    var existing = cart.find(function (item) { return item.id === id; });
    if (existing) existing.qty = (parseInt(existing.qty, 10) || 0) + (quantity || 1);
    else cart.push({
      id: id,
      name: product.name,
      price: Number(product.price) || 0,
      vendor: product.vendor || 'CasaKonect Marketplace',
      category: product.category || 'Marketplace Finds',
      image: product.image || 'images/technology.jpg',
      qty: quantity || 1
    });
    saveCart(cart);
  }

  function searchResultsUrl(query, location, department, subcategory) {
    var params = new URLSearchParams();
    if (query) params.set('q', query);
    if (location) params.set('location', location);
    if (department) params.set('department', department);
    if (subcategory) params.set('subcategory', subcategory);
    return 'explore_marketplace.html' + (params.toString() ? '?' + params.toString() : '');
  }

  function searchPageUrl(query, location) {
    var params = new URLSearchParams();
    if (query) params.set('q', query);
    if (location) params.set('location', location);
    var page = window.matchMedia && window.matchMedia('(max-width: 767px)').matches
      ? 'mobile_search_page.html'
      : window.matchMedia && window.matchMedia('(max-width: 1199px)').matches
        ? 'tablet_search_page.html'
        : 'explore_marketplace.html';
    return page + (params.toString() ? '?' + params.toString() : '');
  }

  function usesDedicatedSearchPage() {
    return window.matchMedia && (
      window.matchMedia('(max-width: 767px)').matches ||
      window.matchMedia('(min-width: 768px) and (max-width: 1199px)').matches
    );
  }

  function productFromCard(button) {
    var card = button.closest('article, .product-card, .group');
    if (!card) return null;
    var title = card.querySelector('h3, h2, .product-title, a.font-title');
    var img = card.querySelector('img');
    var priceEl = card.querySelector('[data-price-usd], .product-price');
    var rawPrice = card.getAttribute('data-price') || (priceEl && (priceEl.getAttribute('data-price-usd') || priceEl.textContent).replace(/[^0-9.]/g, ''));
    var vendor = card.getAttribute('data-vendor') || '';
    if (!vendor) {
      var vendorNode = card.querySelector('.vendor-name, p.text-body-sm');
      vendor = vendorNode ? vendorNode.textContent.trim() : 'CasaKonect Marketplace';
    }
    var name = title ? title.textContent.trim() : (img ? img.alt : 'Marketplace product');
    if (!rawPrice) {
      var priceMatch = card.textContent.match(/([₦$])\s*([\d,]+(?:\.\d{2})?)/);
      rawPrice = priceMatch ? priceMatch[2].replace(/,/g, '') : '0';
      if (priceMatch && priceMatch[1] === '₦') rawPrice = String(Number(rawPrice) / 1393);
    }
    var category = card.getAttribute('data-category') || '';
    if (!category) {
      var categoryNode = card.querySelector('.text-light-secondary.uppercase, span.font-label.uppercase');
      category = categoryNode ? categoryNode.textContent.trim() : 'Marketplace Finds';
    }
    return { id: slug(name), name: name, price: parseFloat(String(rawPrice).replace(/,/g, '')) || 0, vendor: vendor, category: category, image: img ? img.getAttribute('src') : '' };
  }

  function money(value) {
    return '₦' + (Number(value || 0) * 1393).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function updateCartPage() {
    var list = document.getElementById('populated-cart-view');
    if (!list) return;
    var cart = getCart();
    var existing = Array.prototype.slice.call(document.querySelectorAll('.cart-item'));
    var template = existing[0];
    var groups = Array.prototype.slice.call(document.querySelectorAll('.vendor-group'));

    function findGroup(vendor) {
      var group = groups.find(function (entry) { return entry.getAttribute('data-vendor-group') === vendor; });
      if (group) return group;
      if (!groups.length) return null;
      group = groups[0].cloneNode(true);
      group.setAttribute('data-vendor-group', vendor);
      var links = group.querySelectorAll('header a');
      Array.prototype.forEach.call(links, function (link) { link.textContent = vendor; });
      var itemList = group.querySelector('.divide-y');
      if (itemList) itemList.innerHTML = '';
      groups[0].parentNode.appendChild(group);
      groups.push(group);
      return group;
    }

    function populate(row, item) {
      row.classList.remove('hidden');
      row.setAttribute('data-product-id', item.id);
      row.setAttribute('data-price', String(item.price));
      row.setAttribute('data-qty', String(item.qty));
      var links = row.querySelectorAll('a');
      var titleLink = links.length > 1 ? links[1] : links[0];
      if (titleLink) { titleLink.textContent = item.name; titleLink.href = 'product_details.html'; }
      if (links[0]) links[0].href = 'product_details.html';
      var img = row.querySelector('img');
      if (img) { img.src = item.image || 'images/technology.jpg'; img.alt = item.name; }
      var category = row.querySelector('.text-light-secondary.uppercase');
      if (category) category.textContent = item.category || 'Marketplace Finds';
      var vendorText = row.querySelector('p.text-body-sm.text-light-on-surface-variant');
      if (vendorText) vendorText.textContent = 'Sold by ' + item.vendor;
      var eachPrice = row.querySelectorAll('.text-body-sm.text-light-on-surface-variant');
      if (eachPrice.length) eachPrice[eachPrice.length - 1].textContent = money(item.price) + ' each';
      var subtotal = row.querySelector('.item-subtotal');
      if (subtotal) subtotal.textContent = money(item.price * item.qty);
      var qty = row.querySelector('.item-qty');
      if (qty) qty.textContent = String(item.qty);
    }

    existing.forEach(function (row) {
      var title = row.querySelectorAll('a')[1] || row.querySelector('a');
      row.setAttribute('data-product-id', slug(title ? title.textContent : ''));
      row.classList.add('hidden');
    });

    cart.forEach(function (item) {
      var row = existing.find(function (entry) { return entry.getAttribute('data-product-id') === item.id; });
      if (!row && template) {
        row = template.cloneNode(true);
        var group = findGroup(item.vendor);
        var itemList = group && group.querySelector('.divide-y');
        if (itemList) itemList.appendChild(row);
        existing.push(row);
      }
      if (row) populate(row, item);
    });

    var quantity = cartQuantity(cart);
    var subtotalValue = cart.reduce(function (sum, item) { return sum + (Number(item.price) || 0) * (Number(item.qty) || 0); }, 0);
    var summary = document.getElementById('cart-items-summary');
    if (summary) summary.textContent = quantity + ' item' + (quantity === 1 ? '' : 's') + ' across ' + new Set(cart.map(function (item) { return item.vendor; })).size + ' independent store' + (new Set(cart.map(function (item) { return item.vendor; })).size === 1 ? '' : 's');
    var sub = document.getElementById('summary-subtotal');
    var delivery = document.getElementById('summary-delivery');
    var discount = document.getElementById('summary-discount');
    var total = document.getElementById('summary-total');
    var deliveryValue = quantity ? 24 : 0;
    if (sub) sub.textContent = money(subtotalValue);
    if (delivery) delivery.textContent = money(deliveryValue);
    if (discount) discount.textContent = '-' + money(0);
    if (total) total.textContent = money(subtotalValue + deliveryValue);
    var populated = document.getElementById('populated-cart-view');
    var empty = document.getElementById('empty-cart-view');
    if (populated) populated.classList.toggle('hidden', quantity === 0);
    if (empty) empty.classList.toggle('hidden', quantity !== 0);
    groups.forEach(function (group) {
      group.classList.toggle('hidden', !group.querySelector('.cart-item:not(.hidden)'));
    });
  }

  function collectCartFromPage() {
    var rows = Array.prototype.slice.call(document.querySelectorAll('.cart-item:not(.hidden)'));
    var cart = rows.map(function (row) {
      var title = row.querySelectorAll('a')[1] || row.querySelector('a');
      var img = row.querySelector('img');
      var group = row.closest('.vendor-group');
      return {
        id: row.getAttribute('data-product-id') || slug(title && title.textContent),
        name: title ? title.textContent.trim() : 'Marketplace product',
        price: Number(row.getAttribute('data-price')) || 0,
        qty: Number(row.getAttribute('data-qty')) || 1,
        vendor: group ? group.getAttribute('data-vendor-group') : 'CasaKonect Marketplace',
        category: row.querySelector('.text-light-secondary.uppercase') ? row.querySelector('.text-light-secondary.uppercase').textContent.trim() : 'Marketplace Finds',
        image: img ? img.getAttribute('src') : 'images/technology.jpg'
      };
    });
    saveCart(cart);
  }

  function displayOrder(order) {
    if (!order) return;
    var ref = document.getElementById('order-ref-code');
    if (ref) ref.textContent = order.id;
    var total = document.getElementById('conf-total-paid');
    if (total) total.textContent = money(order.total);
    var details = ref && ref.parentElement && ref.parentElement.nextElementSibling;
    if (details) {
      var lines = details.querySelectorAll('span');
      if (lines[0]) lines[0].textContent = 'Placed on ' + new Date(order.date).toLocaleString();
      if (lines[1]) lines[1].textContent = 'Confirmation sent to ' + (order.email || 'your email address');
    }
  }

  function updateCheckoutSummary() {
    var aside = document.querySelector('aside[aria-label="Order Summary"]');
    if (!aside) return;
    var cart = getCart();
    var subtotal = cart.reduce(function (sum, item) { return sum + item.price * item.qty; }, 0);
    var quantity = cartQuantity(cart);
    var vendors = Array.from(new Set(cart.map(function (item) { return item.vendor; })));
    var summaryGroups = Array.prototype.filter.call(aside.children, function (child) {
      return child.classList.contains('flex-col') && child.classList.contains('pb-gutter-sm') && child.classList.contains('border-b');
    });
    var rowTemplate = summaryGroups[0] && summaryGroups[0].querySelector('div.flex.items-center.justify-between.gap-gutter-sm');
    var groupTemplate = summaryGroups[0];
    var totalsList = aside.querySelector('dl');
    summaryGroups.forEach(function (group, index) {
      if (index >= vendors.length) group.remove();
    });
    vendors.forEach(function (vendor, index) {
      var group = summaryGroups[index];
      if (!group && groupTemplate) {
        group = groupTemplate.cloneNode(true);
        aside.insertBefore(group, totalsList);
      } else if (group && !group.parentNode) {
        aside.insertBefore(group, totalsList);
      }
      if (!group) return;
      var heading = group.querySelector('span.text-light-secondary.uppercase');
      if (heading) heading.textContent = 'Fulfilled by ' + vendor;
      Array.prototype.slice.call(group.querySelectorAll('div.flex.items-center.justify-between.gap-gutter-sm')).forEach(function (row) { row.remove(); });
      cart.filter(function (item) { return item.vendor === vendor; }).forEach(function (item) {
        if (!rowTemplate) return;
        var row = rowTemplate.cloneNode(true);
        var image = row.querySelector('img');
        if (image) { image.src = item.image || 'images/technology.jpg'; image.alt = item.name; }
        var name = row.querySelector('p.font-label.text-label-md.text-near-black.truncate');
        if (name) name.textContent = item.name;
        var details = row.querySelectorAll('p.text-body-sm.text-light-on-surface-variant');
        if (details[0]) details[0].textContent = 'Qty: ' + item.qty;
        var price = row.querySelector('span.font-label.text-label-md.text-near-black.tabular-nums.shrink-0');
        if (price) price.textContent = money(item.price * item.qty);
        group.appendChild(row);
      });
    });
    var subtotalLabel = Array.prototype.find.call(aside.querySelectorAll('dt'), function (dt) { return dt.textContent.trim().indexOf('Subtotal') === 0; });
    if (subtotalLabel) {
      subtotalLabel.textContent = 'Subtotal (' + quantity + ' item' + (quantity === 1 ? '' : 's') + ')';
      if (subtotalLabel.nextElementSibling) subtotalLabel.nextElementSibling.textContent = money(subtotal);
    }
    var deliveryLabel = Array.prototype.find.call(aside.querySelectorAll('dt'), function (dt) { return dt.textContent.trim().indexOf('Delivery Fees') === 0; });
    var deliveryTotal = 12 * vendors.length;
    if (deliveryLabel) {
      deliveryLabel.textContent = 'Delivery Fees (' + vendors.length + ' vendor' + (vendors.length === 1 ? '' : 's') + ')';
      if (deliveryLabel.nextElementSibling) deliveryLabel.nextElementSibling.textContent = money(deliveryTotal);
    }
    var total = document.getElementById('checkout-final-total');
    if (total) total.textContent = money(subtotal + deliveryTotal);
  }

  function initialize() {
    updateBadges();
    updateCartPage();
    updateCheckoutSummary();

    var searchForm = document.querySelector('form[role="search"]');
    var globalSearch = document.getElementById('global-search-input');
    if (searchForm && globalSearch) {
      globalSearch.addEventListener('click', function () {
        if (usesDedicatedSearchPage()) {
          var locationSelect = document.getElementById('location-select');
          var location = locationSelect && locationSelect.value ? locationSelect.value : 'Nigeria';
          window.location.href = searchPageUrl(globalSearch.value.trim(), location);
        }
      });
      searchForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var locationSelect = document.getElementById('location-select');
        var location = locationSelect && locationSelect.value ? locationSelect.value : 'Nigeria';
        window.location.href = searchPageUrl(globalSearch.value.trim(), location);
      });
    }
    var exploreSearch = document.getElementById('search-input');
    if (exploreSearch) {
      var routeParams = new URLSearchParams(window.location.search);
      var query = routeParams.get('q');
      if (query) {
        exploreSearch.value = query;
        exploreSearch.dispatchEvent(new Event('input', { bubbles: true }));
      }
      var requestedLocation = routeParams.get('location');
      var exploreLocation = document.getElementById('filter-location');
      if (requestedLocation && exploreLocation) {
        exploreLocation.value = /^(worldwide|all)$/i.test(requestedLocation) ? 'all' : 'Africa';
        exploreLocation.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var requestedDepartment = routeParams.get('department');
      var requestedSubcategory = routeParams.get('subcategory');
      var criteriaSummary = document.getElementById('search-criteria-summary');
      if (criteriaSummary && (requestedLocation || requestedDepartment || requestedSubcategory)) {
        var criteria = [];
        if (requestedLocation) criteria.push('Location: ' + requestedLocation);
        if (requestedDepartment) criteria.push(requestedDepartment);
        if (requestedSubcategory) criteria.push(requestedSubcategory);
        criteriaSummary.textContent = criteria.join(' · ');
        criteriaSummary.classList.remove('hidden');
      }
      var categoryFilter = document.getElementById('filter-category');
      var departmentMap = {
        'Real Estate': 'Real Estate',
        'Automobiles': 'Vehicles & Automotive',
        'Gadgets & Accessories': 'Electronics & Technology',
        'Fashion': 'Fashion & Clothing',
        'Furniture & Appliances': 'Home & Furniture',
        'Electronics': 'Electronics & Technology',
        'Beauty & Personal Care': 'Beauty & Personal Care',
        'Leisure & Activities': 'Sports & Lifestyle'
      };
      var requestedDepartment = routeParams.get('department');
      var requestedCategory = routeParams.get('category') || departmentMap[requestedDepartment] || '';
      if (requestedCategory && categoryFilter) {
        var categoryPill = Array.prototype.find.call(document.querySelectorAll('.cat-pill'), function (pill) {
          return pill.getAttribute('data-cat') === requestedCategory;
        });
        if (categoryPill) categoryPill.click();
        else { categoryFilter.value = requestedCategory; categoryFilter.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      var requestedSubcategory = routeParams.get('subcategory');
      var subcategoryFilter = document.getElementById('filter-subcategory');
      if (requestedSubcategory && subcategoryFilter && subcategoryFilter.querySelector('option[value="' + requestedSubcategory.replace(/"/g, '\\"') + '"]')) {
        subcategoryFilter.value = requestedSubcategory;
        subcategoryFilter.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var vendorFilter = document.getElementById('filter-vendor');
      var requestedVendor = routeParams.get('vendor');
      if (requestedVendor && vendorFilter) {
        vendorFilter.value = requestedVendor;
        vendorFilter.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var sortFilter = document.getElementById('sort-select');
      var requestedSort = routeParams.get('sort');
      if (requestedSort && sortFilter) {
        sortFilter.value = requestedSort;
        sortFilter.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    if (document.getElementById('main-product-image')) {
      var selectedProduct = read(CURRENT_PRODUCT_KEY, null);
      if (selectedProduct) {
        var detailTitle = document.querySelector('main h1');
        var detailPrice = document.getElementById('product-price');
        var detailImage = document.getElementById('main-product-image');
        if (detailTitle) detailTitle.textContent = selectedProduct.name;
        if (detailPrice) detailPrice.textContent = money(selectedProduct.price);
        if (detailImage && selectedProduct.image) { detailImage.src = selectedProduct.image; detailImage.alt = selectedProduct.name; }
        if (selectedProduct.id !== 'acoustic-headphones') {
          document.querySelectorAll('.thumb-btn').forEach(function (thumb) {
            thumb.setAttribute('data-img', selectedProduct.image);
            thumb.setAttribute('data-alt', selectedProduct.name);
            var thumbImage = thumb.querySelector('img');
            if (thumbImage) { thumbImage.src = selectedProduct.image; thumbImage.alt = selectedProduct.name; }
          });
        }
        var detailVendor = document.querySelector('[aria-label="Vendor Storefront Profile"]');
        if (detailVendor) detailVendor.querySelectorAll('h2,h3').forEach(function (heading) { if (/Nordic Sound|Atelier Kora|Solis Tailoring|Verde Botanicals/.test(heading.textContent)) heading.textContent = selectedProduct.vendor; });
        var currencySelect = document.getElementById('currency-select');
        if (currencySelect) currencySelect.addEventListener('change', function () {
          var multipliers = { NGN: 1393, USD: 1, EUR: 0.92, GBP: 0.79 };
          var symbols = { NGN: '₦', USD: '$', EUR: '\u20AC', GBP: '\u00A3' };
          var multiplier = multipliers[currencySelect.value] || 1;
          if (detailPrice) detailPrice.textContent = symbols[currencySelect.value] + (selectedProduct.price * multiplier).toLocaleString(currencySelect.value === 'NGN' ? 'en-NG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        });
      }
    }

    document.querySelectorAll('a[href="product_details.html"]').forEach(function (link) {
      link.addEventListener('click', function () {
        var card = link.closest('.product-card, [data-category]');
        var product = card && productFromCard(link);
        if (product) write(CURRENT_PRODUCT_KEY, product);
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('#cart-btn'), function (button) {
      button.addEventListener('click', function () { window.location.href = 'shopping_cart.html'; });
    });
    document.querySelectorAll('.add-cart-btn, .quick-add-rec').forEach(function (button) {
      button.addEventListener('click', function () {
        var product = productFromCard(button);
        if (product) addToCart(product, 1);
      });
    });
    var detailAdd = document.getElementById('add-to-cart-btn');
    if (detailAdd) detailAdd.addEventListener('click', function () {
      var selected = read(CURRENT_PRODUCT_KEY, null);
      var title = document.querySelector('main h1');
      var price = document.getElementById('product-price');
      var image = document.getElementById('main-product-image');
      var quantity = document.getElementById('qty-value');
      addToCart(selected || { id: 'acoustic-headphones', name: title ? title.textContent.trim() : 'Acoustic Headphones', price: price ? parseFloat(price.textContent.replace(/[^0-9.]/g, '')) || 340 : 340, vendor: 'Nordic Sound', category: 'Electronics & Technology', image: image ? image.getAttribute('src') : 'images/headphones.jpg' }, quantity ? parseInt(quantity.textContent, 10) || 1 : 1);
    });
    var buyNow = document.getElementById('buy-now-btn');
    if (buyNow) buyNow.addEventListener('click', function () {
      if (detailAdd) detailAdd.click();
      window.location.href = 'checkout.html';
    });

    document.addEventListener('click', function (event) {
      var link = event.target.closest('a[href="login_registration.html"]');
      if (link && /log\s*out|sign\s*out/i.test(link.textContent)) {
        try { localStorage.removeItem(PROFILE_KEY); } catch (error) { /* Storage may be disabled. */ }
      }
      if (event.target.closest('.qty-dec, .qty-inc, .remove-item-btn, #preview-empty-btn, #restore-cart-btn')) {
        window.setTimeout(collectCartFromPage, 0);
      }
      var removeWish = event.target.closest('.wishlist-remove-btn');
      if (removeWish) {
        var wishCard = removeWish.closest('article');
        var wishTitle = wishCard && wishCard.querySelector('h3');
        var removedId = slug(wishTitle ? wishTitle.textContent : '');
        var removed = read('casakonect.wishlistRemoved.v1', []);
        if (removed.indexOf(removedId) < 0) removed.push(removedId);
        write('casakonect.wishlistRemoved.v1', removed);
        write('casakonect.wishlist.v1', read('casakonect.wishlist.v1', []).filter(function (item) { return item.id !== removedId; }));
        if (wishCard) wishCard.classList.add('hidden');
      }
      var fav = event.target.closest('.fav-btn, .save-btn, #main-fav-btn');
      if (fav) {
        var product = fav.id === 'main-fav-btn' ? (read(CURRENT_PRODUCT_KEY, null) || { id: 'acoustic-headphones', name: 'Acoustic Headphones', price: 340, vendor: 'Nordic Sound', category: 'Electronics & Technology', image: 'images/headphones.jpg' }) : productFromCard(fav);
        if (!product) return;
        var wishlist = read('casakonect.wishlist.v1', []);
        var idx = wishlist.findIndex(function (item) { return item.id === product.id; });
        if (idx >= 0) wishlist.splice(idx, 1); else wishlist.push(product);
        write('casakonect.wishlist.v1', wishlist);
        write('casakonect.wishlistRemoved.v1', read('casakonect.wishlistRemoved.v1', []).filter(function (id) { return id !== product.id; }));
      }
    });

    var savedWishlist = read('casakonect.wishlist.v1', []);
    var removedWishlist = read('casakonect.wishlistRemoved.v1', []);
    document.querySelectorAll('.wishlist-remove-btn').forEach(function (button) {
      var card = button.closest('article');
      var title = card && card.querySelector('h3');
      if (card && title && removedWishlist.indexOf(slug(title.textContent)) >= 0) card.classList.add('hidden');
    });
    document.querySelectorAll('.fav-btn, .save-btn').forEach(function (button) {
      var product = productFromCard(button);
      var active = product && savedWishlist.some(function (item) { return item.id === product.id; });
      if (active) {
        button.classList.add('text-error');
        var icon = button.querySelector('.material-symbols-outlined');
        if (icon) icon.style.fontVariationSettings = "'FILL' 1";
      }
    });
    var mainFavorite = document.getElementById('main-fav-btn');
    if (mainFavorite) {
      var savedProduct = read(CURRENT_PRODUCT_KEY, null) || { id: 'acoustic-headphones' };
      var activeMain = savedWishlist.some(function (item) { return item.id === savedProduct.id; });
      if (activeMain) mainFavorite.setAttribute('aria-pressed', 'true');
    }

    var followButton = document.getElementById('follow-store-btn');
    if (followButton) {
      var following = read('casakonect.following.v1', false);
      if (following) followButton.textContent = 'Following';
      followButton.addEventListener('click', function () {
        write('casakonect.following.v1', followButton.textContent.toLowerCase().indexOf('following') >= 0);
      });
    }

    var vendorSearch = document.querySelector('input[type="search"][aria-label="Search orders, products, or customers"]');
    if (vendorSearch) vendorSearch.addEventListener('input', function () {
      var query = vendorSearch.value.trim().toLowerCase();
      document.querySelectorAll('#recent-orders tbody tr, #top-products article, #enquiries article').forEach(function (row) {
        row.classList.toggle('hidden', query && row.textContent.toLowerCase().indexOf(query) < 0);
      });
    });

    document.querySelectorAll('form').forEach(function (form) {
      var subscribe = form.querySelector('input[aria-label="Subscribe to CasaKonect newsletter"]');
      if (!subscribe) return;
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (!subscribe.checkValidity()) { subscribe.reportValidity(); return; }
        write('casakonect.newsletter.v1', subscribe.value.trim());
        subscribe.value = '';
        subscribe.placeholder = 'You are subscribed';
        subscribe.disabled = true;
        var button = form.querySelector('button[type="submit"]');
        if (button) button.textContent = 'Subscribed';
      });
    });

    document.addEventListener('submit', function (event) {
      var form = event.target;
      if (form.id === 'checkout-form') {
        var terms = document.getElementById('checkout-terms');
        var valid = form.checkValidity() && terms && terms.checked;
        if (!valid) return;
        window.setTimeout(function () {
          var cart = getCart();
          if (!cart.length) return;
          var subtotal = cart.reduce(function (sum, item) { return sum + item.price * item.qty; }, 0);
          var email = document.getElementById('cust-email');
          var order = { id: 'CK-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-5), date: new Date().toISOString(), email: email ? email.value.trim() : '', items: cart, total: subtotal + (cart.length ? 24 : 0), status: 'processing' };
          var orders = read(ORDERS_KEY, []);
          orders.unshift(order);
          write(ORDERS_KEY, orders);
          write(LAST_ORDER_KEY, order);
          saveCart([]);
          window.location.href = 'order_confirmation.html';
        }, 0);
      }
      if (form.id === 'personal-info-form') {
        var profile = {
          name: (document.getElementById('profile-name') || {}).value || '',
          email: (document.getElementById('profile-email') || {}).value || '',
          phone: (document.getElementById('profile-phone') || {}).value || '',
          contactMethod: (document.getElementById('profile-contact-method') || {}).value || ''
        };
        write(PROFILE_KEY, profile);
      }
      if (form.id === 'login-form' || form.id === 'register-form') {
        var emailField = form.querySelector('input[type="email"]');
        var nameField = form.querySelector('input[name*="name"], input[id*="name"]');
        var profileData = read(PROFILE_KEY, {});
        if (emailField && emailField.checkValidity()) profileData.email = emailField.value.trim();
        if (nameField && nameField.value.trim()) profileData.name = nameField.value.trim();
        write(PROFILE_KEY, profileData);
        var nextPath = new URLSearchParams(window.location.search).get('next');
        if (nextPath) window.location.href = nextPath;
      }
      if (form.id === 'vendor-registration-form') {
        var vendor = {};
        new FormData(form).forEach(function (value, key) { if (typeof value === 'string') vendor[key] = value; });
        write(VENDOR_KEY, vendor);
      }
    });

    var profile = read(PROFILE_KEY, null);
    if (profile) {
      var nameInput = document.getElementById('profile-name');
      var emailInput = document.getElementById('profile-email');
      var phoneInput = document.getElementById('profile-phone');
      if (nameInput && profile.name) nameInput.value = profile.name;
      if (emailInput && profile.email) emailInput.value = profile.email;
      if (phoneInput && profile.phone) phoneInput.value = profile.phone;
    }
    if (document.getElementById('order-ref-code')) displayOrder(read(LAST_ORDER_KEY, null));

    var ordersList = document.getElementById('orders-list');
    var latestOrder = read(LAST_ORDER_KEY, null);
    if (ordersList && latestOrder && !ordersList.querySelector('[data-order-id="' + latestOrder.id + '"]')) {
      var template = ordersList.querySelector('.order-card');
      if (template) {
        var card = template.cloneNode(true);
        card.setAttribute('data-order-id', latestOrder.id);
        card.setAttribute('data-status', 'processing');
        card.setAttribute('data-date', latestOrder.date.slice(0, 10));
        card.setAttribute('data-search', latestOrder.id + ' ' + latestOrder.items.map(function (item) { return item.name; }).join(' '));
        var oldId = template.getAttribute('data-order-id') || '';
        var walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
        var node;
        while ((node = walker.nextNode())) node.nodeValue = node.nodeValue.replace(oldId, latestOrder.id);
        ordersList.insertBefore(card, ordersList.firstChild);
        var orderSearch = document.getElementById('order-search-input');
        if (orderSearch) orderSearch.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    document.querySelectorAll('[data-post-ad-link]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        window.location.href = read(PROFILE_KEY, null)
          ? 'vendor_dashboard.html#quick-add'
          : 'login_registration.html?next=vendor_dashboard.html%23quick-add';
      });
    });

    document.querySelectorAll('#categories .department-card summary').forEach(function (summary) {
      summary.addEventListener('click', function (event) {
        event.preventDefault();
        var department = summary.querySelector('span.font-title');
        var name = department ? department.textContent.trim() : '';
        if (name) window.location.href = 'explore_marketplace.html?department=' + encodeURIComponent(name);
      });
    });

    var trendingDepartments = {
      'Real Estate': 'Real Estate',
      'Automobiles': 'Automobiles',
      'Electronics': 'Electronics'
    };
    document.querySelectorAll('#trending .trending-card').forEach(function (card) {
      var category = card.querySelector('.uppercase');
      var categoryName = category ? category.textContent.trim() : '';
      var title = card.querySelector('h3');
      var target = trendingDepartments[categoryName]
        ? 'explore_marketplace.html?department=' + encodeURIComponent(trendingDepartments[categoryName])
        : 'product_details.html';
      card.setAttribute('role', 'link');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', 'Open ' + (title ? title.textContent.trim() : categoryName));
      card.classList.add('cursor-pointer');
      var openCard = function (event) {
        if (event && event.target.closest && event.target.closest('button, a')) return;
        if (target === 'product_details.html') {
          var product = productFromCard(card);
          if (product) write(CURRENT_PRODUCT_KEY, product);
        }
        window.location.href = target;
      };
      card.addEventListener('click', openCard);
      card.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openCard(event);
        }
      });
    });
  }

  window.CasaKonect = { getCart: getCart, addToCart: addToCart, saveCart: saveCart };
  initialize();
})();
