/* global document, location, SVGElement, URLSearchParams */

const directions = {
  lens: { name: 'Lens', theme: 'dark' },
  folio: { name: 'Folio', theme: 'light' },
  stack: { name: 'Stack', theme: 'dark' },
}
const params = new URLSearchParams(location.search)
const direction = Object.hasOwn(directions, params.get('direction'))
  ? params.get('direction')
  : 'lens'
let theme = ['light', 'dark'].includes(params.get('theme'))
  ? params.get('theme')
  : directions[direction].theme
let page = 'home'
let month = 'january'
let masked = false
let point = -1
let wallet = 0
const root = document.documentElement
root.dataset.direction = direction
document.title = directions[direction].name + ' · Money Tracker'
const header = document.querySelector('#header')
const dock = document.querySelector('#dock')
const main = document.querySelector('#workspace')
const sheet = document.querySelector('#sheet')
const figures = new Intl.NumberFormat('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const currency = (minor) => (minor < 0 ? '−' : '') + '₱' + figures.format(Math.abs(minor) / 100)
const money = (minor, signed = false) =>
  masked ? '••••' : (signed && minor > 0 ? '+' : '') + currency(minor)
const formatDate = (day) => (month === 'january' ? 'Jan ' : 'Dec ') + String(day).padStart(2, '0')
const icons = {
  mark: '<path d="M4 18 9 5l4.5 10L17 7l3 11M4 18h16"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  accounts:
    '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M17 6V4H7M21 12h-5a2 2 0 0 0 0 4h5"/>',
  activity:
    '<path d="M4 17h16M4 12h16M4 7h16"/><circle cx="8" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="17" r="2"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m10 2-.6 3-2 .9L4.8 4.5l-2.3 4L5 10.6v2.8l-2.5 2.1 2.3 4 2.6-1.4 2 .9.6 3h4l.6-3 2-.9 2.6 1.4 2.3-4-2.5-2.1v-2.8l2.5-2.1-2.3-4-2.6 1.4-2-.9L14 2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>',
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.4"/>',
  hidden:
    '<path d="M3 3l18 18M10.6 6.1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3.2 3.5M6.3 7.7A16.7 16.7 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4.3-.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  diagonal: '<path d="M6 18 18 6M8 6h10v10"/>',
  outgoing: '<path d="M7 17 17 7M8 7h9v9"/>',
  incoming: '<path d="M17 7 7 17m0-9v9h9"/>',
  bank: '<path d="M3 9h18L12 3zm2 1v7m5-7v7m4-7v7m5-7v7M3 21h18M4 17h16"/>',
  savings:
    '<path d="M5 8a8 8 0 0 1 6-3h3l3-2 1 4 2 2h2v5h-3l-2 3v3h-3v-2H9v2H6l-1-4a6 6 0 0 1 0-8zm7 0h3"/><path d="M5 11H3V8"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
  credit: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-14 5h3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
}
const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  icons[name] +
  '</svg>'

const sample = {
  january: {
    opening: 8769000,
    wallets: [6245000, 5200000, 1402735, -845000],
    rows: [
      [2, 'Payroll', 'Income', 4200000, 0],
      [3, 'Grab ride', 'Transport', -62000, 2],
      [4, 'January rent', 'Housing', -1850000, 0],
      [5, 'Weekend market', 'Food & drinks', -245075, 2],
      [7, 'Coffee with Bea', 'Food & drinks', -28500, 2],
      [9, 'Meralco', 'Utilities', -328050, 0],
      [10, 'Train fare', 'Transport', -68000, 2],
      [11, 'Dental checkup', 'Health', -162000, 0],
      [13, 'Weekly groceries', 'Food & drinks', -182425, 0],
      [14, 'Running shoes', 'Shopping', -489900, 0],
      [15, 'Payroll', 'Income', 4200000, 0],
      [17, 'Dinner with friends', 'Food & drinks', -165000, 0],
      [19, 'Bus to Tagaytay', 'Transport', -272000, 2],
      [21, 'Mercury Drug', 'Health', -59000, 2],
      [23, 'Weekly groceries', 'Food & drinks', -124590, 0],
      [24, 'Home internet', 'Utilities', -169900, 0],
      [25, 'Streaming', 'Subscriptions', -44900, 0],
      [26, 'Sunday café', 'Food & drinks', -54000, 2],
      [27, 'Fuel', 'Transport', -119825, 0],
      [28, 'Project invoice', 'Income', 240000, 0],
      [29, 'Supermarket', 'Food & drinks', -136100, 0],
    ],
  },
  december: {
    opening: 7520000,
    wallets: [4269000, 3800000, 700000, -1025000],
    rows: [
      [2, 'Payroll', 'Income', 3215000, 0],
      [4, 'December rent', 'Housing', -1850000, 0],
      [6, 'Weekend market', 'Food & drinks', -238000, 2],
      [9, 'Meralco', 'Utilities', -325000, 0],
      [11, 'Holiday gifts', 'Shopping', -926500, 0],
      [15, 'Payroll', 'Income', 3215000, 0],
      [17, 'Weekend trip', 'Transport', -845000, 0],
      [21, 'Holiday dinner', 'Food & drinks', -436500, 0],
      [24, 'Home internet', 'Utilities', -169900, 0],
      [29, 'Supermarket', 'Food & drinks', -390100, 0],
    ],
  },
}
const accounts = [
  { name: 'Everyday bank', kind: 'Bank account', icon: 'bank' },
  { name: 'Reserve savings', kind: 'Savings', icon: 'savings' },
  { name: 'Digital wallet', kind: 'E-wallet', icon: 'phone' },
  { name: 'Credit card', kind: 'Credit card', icon: 'credit' },
]

function report() {
  const { opening, wallets, rows } = sample[month]
  const incomes = rows.filter((row) => row[3] > 0)
  const expenses = rows.filter((row) => row[3] < 0)
  const total = (items) => items.reduce((sum, row) => sum + row[3], 0)
  const income = total(incomes)
  const spending = -total(expenses)
  const net = income - spending
  const available = opening + net
  const categories = Object.entries(
    expenses.reduce((items, row) => {
      items[row[2]] = (items[row[2]] || 0) - row[3]
      return items
    }, {}),
  ).sort((a, b) => b[1] - a[1])
  const weeks = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, 31],
  ].map(([start, end]) => {
    const includes = (row) => row[0] >= start && row[0] <= end
    return {
      values: [total(incomes.filter(includes)), -total(expenses.filter(includes))],
      label: formatDate(start) + '–' + end,
    }
  })
  const points = [1, 4, 8, 12, 16, 20, 24, 28, 31].map((day) => ({
    day,
    label: formatDate(day),
    value: opening + total(rows.filter((row) => row[0] <= day)),
  }))
  return { opening, wallets, rows, income, spending, net, available, categories, weeks, points }
}
const action = (name, glyph, data, variant = '') =>
  '<button class="control ' +
  variant +
  '" ' +
  data +
  '>' +
  icon(glyph) +
  '<span>' +
  name +
  '</span></button>'
const iconAction = (name, glyph, data) =>
  '<button class="control icon-control" title="' +
  name +
  '" aria-label="' +
  name +
  '" ' +
  data +
  '>' +
  icon(glyph) +
  '</button>'
const jump = (label, name) => action(label, 'diagonal', 'data-page="' + name + '"', 'link-control')
const navItems = [
  ['home', 'Home'],
  ['accounts', 'Accounts'],
  ['activity', 'Activity'],
  ['settings', 'Settings'],
]
const periodControl = () =>
  '<label class="period control">' +
  icon('down') +
  '<select aria-label="Reporting month"><option value="january"' +
  (month === 'january' ? ' selected' : '') +
  '>January 2027</option>' +
  '<option value="december"' +
  (month === 'december' ? ' selected' : '') +
  '>December 2026</option></select></label>'
const addAction = () => action('Add transaction', 'plus', 'data-entry', 'primary add')
const fin = (amount, label) =>
  '<div class="metric"><span>' + label + '</span><strong>' + money(amount) + '</strong></div>'
const changeLabel = (change) =>
  masked
    ? '<span class="metric-label">Monthly change hidden</span>'
    : '<span class="change">' +
      icon(change < 0 ? 'incoming' : 'outgoing') +
      '<strong>' +
      money(change, true) +
      '</strong><span>this month</span></span>'
const headline = (name) =>
  '<div class="title-row"><h1>' +
  name +
  '</h1><div class="heading-actions">' +
  periodControl() +
  addAction() +
  '</div></div>'

function amountTitle(amount) {
  if (masked) return '<span class="big-number">••••</span>'
  const [whole, decimals] = currency(amount).split('.')
  return '<span class="big-number">' + whole + '<span class="cents">.' + decimals + '</span></span>'
}

function balancePlot(data) {
  if (masked) return '<div class="private-chart">Balance history is hidden</div>'
  const { points } = data
  const lo = Math.floor(Math.min(...points.map((p) => p.value)) / 2500000) * 2500000
  const hi = Math.ceil(Math.max(...points.map((p) => p.value)) / 2500000) * 2500000
  const coords = points.map(({ day, value }) => [
    12 + ((day - 1) / 30) * 636,
    15 + ((hi - value) / (hi - lo || 1)) * 131,
  ])
  const selected = point < 0 ? points.length - 1 : point
  const [cx, cy] = coords[selected]
  const curve = coords
    .map(([x, y], i) => {
      if (i === 0) return 'M' + x + ',' + y
      const [prevX, prevY] = coords[i - 1]
      const mid = (prevX + x) / 2
      return 'C' + mid + ',' + prevY + ' ' + mid + ',' + y + ' ' + x + ',' + y
    })
    .join(' ')
  const ticks = [hi, (hi + lo) / 2, lo].map((n) => '₱' + Math.round(n / 100000) + 'k')
  return (
    '<div class="balance-chart">' +
    '<div class="plot-caption"><h2>Balance history</h2><div class="readout" aria-live="polite"><span>' +
    points[selected].label +
    '</span><strong>' +
    money(points[selected].value) +
    '</strong></div></div>' +
    '<div class="balance-plot"><div class="line-wrap"><svg class="line-plot" viewBox="0 0 660 158" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs><linearGradient id="under-line" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="var(--accent)" stop-opacity=".27"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>' +
    '<path class="grid-lines" d="M12 15H648 M12 80.5H648 M12 146H648"/><path fill="url(#under-line)" d="' +
    curve +
    ' L648,146 H12 Z"/>' +
    '<path class="trend" d="' +
    curve +
    '"/><path class="marker-line" d="M' +
    cx +
    ' ' +
    cy +
    'V146"/><circle class="plot-pin" cx="' +
    cx +
    '" cy="' +
    cy +
    '" r="4.8" vector-effect="non-scaling-stroke"/></svg>' +
    '<div class="line-controls" aria-label="Balance timeline" role="group">' +
    points
      .map(
        (p, i) =>
          '<button type="button" data-point="' +
          i +
          '" tabindex="' +
          (i === selected ? '0' : '-1') +
          '" aria-pressed="' +
          (i === selected) +
          '" aria-label="' +
          p.label +
          ', ' +
          money(p.value) +
          '"></button>',
      )
      .join('') +
    '</div></div>' +
    '<div class="y-axis" aria-hidden="true">' +
    ticks.map((tick) => '<span>' + tick + '</span>').join('') +
    '</div></div>' +
    '<div class="x-axis" aria-hidden="true"><span>' +
    formatDate(1) +
    '</span><span>' +
    formatDate(15) +
    '</span><span>' +
    formatDate(31) +
    '</span></div></div>'
  )
}

function categoryPlot(data) {
  if (masked) return '<div class="private-chart">Spending breakdown is hidden</div>'
  const selected = point < 0 ? 0 : point
  return (
    '<div class="category-chart"><div class="plot-caption"><h2>Where it went</h2><span class="metric-label">Spending by category</span></div>' +
    '<div class="category-rows">' +
    data.categories
      .slice(0, 5)
      .map(
        ([label, amount], i) =>
          '<button class="category-row" data-point="' +
          i +
          '" aria-pressed="' +
          (i === selected) +
          '">' +
          '<span><strong>' +
          label +
          '</strong><span>' +
          money(amount) +
          '</span></span>' +
          '<i aria-hidden="true" style="--share:' +
          (amount / data.categories[0][1]) * 100 +
          '%"></i></button>',
      )
      .join('') +
    '</div><div class="category-foot readout" aria-live="polite"><span>' +
    data.categories[selected][0] +
    '</span><strong>' +
    Math.round((data.categories[selected][1] / data.spending) * 100) +
    '% of spending</strong></div></div>'
  )
}

function weeklyPlot(data) {
  if (masked) return '<div class="private-chart">Cash flow is hidden</div>'
  const selected = point < 0 ? 2 : point
  const max = Math.max(...data.weeks.flatMap((week) => week.values))
  return (
    '<div class="plot-caption"><h2>Cash flow</h2><span class="metric-label">By week</span></div>' +
    '<div class="flow-legend"><span>Income</span><span>Spending</span></div>' +
    '<div class="weekly-bars" role="group" aria-label="Weekly income and spending">' +
    data.weeks
      .map(
        (week, i) =>
          '<button class="week" data-point="' +
          i +
          '" tabindex="' +
          (i === selected ? '0' : '-1') +
          '" aria-pressed="' +
          (i === selected) +
          '" aria-label="' +
          week.label +
          ', income ' +
          money(week.values[0]) +
          ', spending ' +
          money(week.values[1]) +
          '">' +
          '<span class="bar-pair"><i style="--height:' +
          (week.values[0] / max) * 100 +
          '%"></i><i style="--height:' +
          (week.values[1] / max) * 100 +
          '%"></i></span>' +
          '<span>Week ' +
          (i + 1) +
          '</span></button>',
      )
      .join('') +
    '</div>' +
    '<div class="flow-readout readout" aria-live="polite"><span>' +
    data.weeks[selected].label +
    '</span>' +
    '<div><span>Income</span><strong>' +
    money(data.weeks[selected].values[0]) +
    '</strong></div><div><span>Spending</span><strong>' +
    money(data.weeks[selected].values[1]) +
    '</strong></div></div>'
  )
}

function walletRows(data, compact = false) {
  return (
    '<div class="wallet-rows' +
    (compact ? ' compact' : '') +
    '">' +
    accounts
      .map(
        (item, i) =>
          '<button class="wallet-row" data-wallet="' +
          i +
          '" data-wallet-details><span class="item-icon">' +
          icon(item.icon) +
          '</span><span class="item-copy"><strong>' +
          item.name +
          '</strong><small>' +
          item.kind +
          '</small></span>' +
          '<strong class="row-amount">' +
          money(data.wallets[i]) +
          '</strong>' +
          icon('right') +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}

function activityRows(data, limit) {
  return (
    '<div class="transaction-rows">' +
    data.rows
      .map((row, i) => ({ row, i }))
      .reverse()
      .slice(0, limit)
      .map(
        ({ row, i }) =>
          '<button class="transaction" data-transaction="' +
          i +
          '"><span class="item-icon">' +
          icon(row[3] > 0 ? 'incoming' : 'outgoing') +
          '</span><span class="item-copy"><strong>' +
          row[1] +
          '</strong><small>' +
          row[2] +
          ' · ' +
          accounts[row[4]].name +
          '</small></span><time>' +
          formatDate(row[0]) +
          '</time><strong class="row-amount">' +
          money(row[3], true) +
          '</strong>' +
          icon('right') +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}

function supporting(data, hasWallets = true) {
  return (
    '<div class="support">' +
    (hasWallets
      ? '<section class="wallet-section"><div class="section-heading"><h2>Accounts</h2>' +
        jump('View accounts', 'accounts') +
        '</div>' +
        walletRows(data, true) +
        '</section>'
      : '') +
    '<section class="activity-section"><div class="section-heading"><h2>Recent activity</h2>' +
    jump('View activity', 'activity') +
    '</div>' +
    activityRows(data, hasWallets ? 3 : 4) +
    '</section></div>'
  )
}

function lensHome(data) {
  return (
    '<div class="lens-home">' +
    '<section class="lens-hero glass" aria-label="Monthly overview">' +
    '<div class="lens-balance"><h1>Available balance</h1>' +
    amountTitle(data.available) +
    changeLabel(data.net) +
    '</div>' +
    '<div class="heading-actions lens-actions">' +
    periodControl() +
    addAction() +
    '</div>' +
    '<div class="lens-chart">' +
    balancePlot(data) +
    '</div>' +
    '<div class="lens-summary glass"><h2>Month in review</h2>' +
    fin(data.income, 'Income') +
    fin(data.spending, 'Spending') +
    fin(data.net, 'Net cash movement') +
    '</div>' +
    '</section>' +
    supporting(data) +
    '</div>'
  )
}

function folioHome(data) {
  return (
    '<div class="folio-home"><div class="folio-top"><h1>Monthly overview</h1><div class="heading-actions">' +
    periodControl() +
    addAction() +
    '</div></div>' +
    '<div class="folio-spread"><section class="folio-statement" aria-labelledby="folio-balance"><h2 id="folio-balance">Available balance</h2>' +
    amountTitle(data.available) +
    changeLabel(data.net) +
    '<dl class="statement-lines">' +
    [
      ['Opening balance', data.opening],
      ['Income', data.income],
      ['Spending', data.spending],
      ['Net cash movement', data.net],
    ]
      .map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + money(value) + '</dd></div>')
      .join('') +
    '</dl></section>' +
    '<section class="folio-spending glass">' +
    categoryPlot(data) +
    '</section></div>' +
    supporting(data) +
    '</div>'
  )
}

function deck(data) {
  return (
    '<div class="deck"><div class="deck-stage" aria-label="Wallets">' +
    accounts
      .map((item, i) => {
        const depth = (i - wallet + accounts.length) % accounts.length
        return (
          '<button class="wallet-card glass" data-wallet="' +
          i +
          '" data-depth="' +
          depth +
          '" aria-pressed="' +
          (depth === 0) +
          '"' +
          (depth === 0 ? '' : ' tabindex="-1" aria-hidden="true"') +
          '><span class="card-top"><span>' +
          icon(item.icon) +
          item.name +
          '</span><span>PHP</span></span><span class="card-bottom">' +
          amountTitle(data.wallets[i]) +
          '<span>' +
          item.kind +
          '</span></span></button>'
        )
      })
      .join('') +
    '</div>' +
    '<div class="deck-controls"><div class="wallet-dots" role="group" aria-label="Select wallet">' +
    accounts
      .map(
        (item, i) =>
          '<button class="wallet-dot" data-wallet="' +
          i +
          '" aria-label="' +
          item.name +
          '" aria-pressed="' +
          (wallet === i) +
          '"><i></i></button>',
      )
      .join('') +
    '</div><div>' +
    iconAction(
      'Previous wallet',
      'left',
      'data-wallet="' + ((wallet + accounts.length - 1) % accounts.length) + '"',
    ) +
    iconAction('Next wallet', 'right', 'data-wallet="' + ((wallet + 1) % accounts.length) + '"') +
    '</div></div></div>'
  )
}

function stackHome(data) {
  return (
    '<div class="stack-home"><div class="stack-top"><div><h1>Available balance</h1>' +
    amountTitle(data.available) +
    '</div><div class="heading-actions">' +
    periodControl() +
    addAction() +
    '</div></div>' +
    '<div class="stack-spread"><section class="wallet-stage"><div class="section-heading"><h2>Your wallets</h2>' +
    jump('View accounts', 'accounts') +
    '</div>' +
    deck(data) +
    '<div class="stack-worth">' +
    fin(data.available + data.wallets[3], 'Net worth') +
    fin(data.net, 'Net cash movement') +
    '</div></section>' +
    '<section class="stack-flow glass">' +
    weeklyPlot(data) +
    '</section></div>' +
    supporting(data, false) +
    '</div>'
  )
}

function render(focus) {
  root.dataset.theme = theme
  const data = report()
  header.innerHTML =
    '<button class="wordmark" data-page="home" aria-label="Money Tracker home"><span class="mark">' +
    icon('mark') +
    '</span><span>Money Tracker</span></button><div class="header-actions">' +
    iconAction(
      masked ? 'Show amounts' : 'Hide amounts',
      masked ? 'hidden' : 'eye',
      'data-mask aria-pressed="' + masked + '"',
    ) +
    iconAction(
      theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
      theme === 'dark' ? 'sun' : 'moon',
      'data-theme-switch',
    ) +
    '</div>'
  dock.innerHTML = navItems
    .map(
      ([name, label]) =>
        '<button data-page="' +
        name +
        '"' +
        (page === name ? ' aria-current="page"' : '') +
        '>' +
        icon(name) +
        '<span>' +
        label +
        '</span></button>',
    )
    .join('')
  if (page === 'home') {
    main.innerHTML = { lens: lensHome, folio: folioHome, stack: stackHome }[direction](data)
  } else if (page === 'accounts') {
    main.innerHTML =
      headline('Accounts') +
      '<section class="subpage glass" aria-label="Wallet list">' +
      walletRows(data) +
      '</section>'
  } else if (page === 'activity') {
    main.innerHTML =
      headline('Activity') +
      '<section class="subpage glass" aria-label="All transactions">' +
      activityRows(data) +
      '</section>'
  } else {
    main.innerHTML =
      headline('Settings') +
      '<section class="subpage glass settings-preview"><h2>Appearance and privacy</h2>' +
      '<div><span>Appearance</span>' +
      action(
        theme === 'dark' ? 'Dark' : 'Light',
        theme === 'dark' ? 'moon' : 'sun',
        'data-theme-switch',
      ) +
      '</div><div><span>Amount visibility</span>' +
      action(masked ? 'Hidden' : 'Visible', masked ? 'hidden' : 'eye', 'data-mask') +
      '</div><div><span>Currency</span><strong>Philippine peso (PHP)</strong></div></section>'
  }
  if (focus) document.querySelector(focus)?.focus({ preventScroll: true })
}

function showSheet(title, contents) {
  sheet.setAttribute('aria-labelledby', 'sheet-title')
  sheet.innerHTML =
    '<header><h2 id="sheet-title">' +
    title +
    '</h2>' +
    iconAction('Close', 'close', 'data-close') +
    '</header>' +
    contents
  sheet.showModal()
}

function selectPoint(next, focus = false) {
  point = next
  const visual = main.querySelector('.lens-chart, .folio-spending, .stack-flow')
  if (!visual) return
  const chart = { lens: balancePlot, folio: categoryPlot, stack: weeklyPlot }[direction]
  // Keep pointer targets and keyboard focus in place while their chart readout changes.
  const template = document.createElement('template')
  template.innerHTML = chart(report())
  for (const selector of ['.readout', '.marker-line', '.plot-pin']) {
    const previous = visual.querySelector(selector)
    const updated = template.content.querySelector(selector)
    if (!previous || !updated) continue
    if (previous instanceof SVGElement) {
      for (const attr of updated.attributes) previous.setAttribute(attr.name, attr.value)
    } else {
      previous.innerHTML = updated.innerHTML
    }
  }
  for (const item of visual.querySelectorAll('[data-point]')) {
    const active = Number(item.dataset.point) === point
    item.setAttribute('aria-pressed', String(active))
    if (item.hasAttribute('tabindex')) item.tabIndex = active ? 0 : -1
    if (active && focus) item.focus()
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!button) return
  const { dataset } = button
  if (dataset.page) {
    page = dataset.page
    render('#workspace')
    main.scrollTop = 0
  } else if ('themeSwitch' in dataset) {
    theme = theme === 'dark' ? 'light' : 'dark'
    render((main.contains(button) ? '#workspace' : '#header') + ' [data-theme-switch]')
  } else if ('mask' in dataset) {
    masked = !masked
    render((main.contains(button) ? '#workspace' : '#header') + ' [data-mask]')
  } else if ('point' in dataset) {
    selectPoint(Number(dataset.point))
  } else if ('wallet' in dataset) {
    wallet = Number(dataset.wallet)
    if ('walletDetails' in dataset || button.classList.contains('wallet-card')) {
      showSheet(
        accounts[wallet].name,
        '<p class="sheet-meta">' +
          accounts[wallet].kind +
          '</p><div class="sheet-amount">' +
          amountTitle(report().wallets[wallet]) +
          '</div>',
      )
    } else {
      const selector = button.classList.contains('wallet-dot')
        ? '[data-wallet="' + wallet + '"].wallet-dot'
        : '[aria-label="' + button.getAttribute('aria-label') + '"]'
      render(selector)
    }
  } else if ('transaction' in dataset) {
    const row = report().rows[Number(dataset.transaction)]
    showSheet(
      row[1],
      '<p class="sheet-meta">' +
        formatDate(row[0]) +
        ' · ' +
        row[2] +
        '</p><div class="sheet-amount">' +
        amountTitle(row[3]) +
        '</div><p>' +
        accounts[row[4]].name +
        '</p>',
    )
  } else if ('close' in dataset) {
    sheet.close()
  } else if ('entry' in dataset) {
    showSheet(
      'New transaction',
      '<form id="sample-entry"><label>Amount (PHP)<input inputmode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" value="750.00" required></label>' +
        '<label>Wallet<select>' +
        accounts.map((item) => '<option>' + item.name + '</option>').join('') +
        '</select></label><label>Category<select><option>Food &amp; drinks</option><option>Transport</option><option>Shopping</option></select></label>' +
        '<button class="control primary" type="submit">Preview transaction</button><p class="sample-feedback" role="status"></p></form>',
    )
  }
})

document.addEventListener('submit', (event) => {
  if (event.target.id !== 'sample-entry') return
  event.preventDefault()
  sheet.querySelector('[role="status"]').textContent =
    'Sample entry validated. Preview data stays in this tab.'
})
document.addEventListener('change', (event) => {
  if (!event.target.matches('.period select')) return
  month = event.target.value
  point = -1
  render('.period select')
})
document.addEventListener('pointerover', (event) => {
  const item = event.target.closest('.line-controls [data-point], .week[data-point]')
  if (
    item &&
    event.pointerType === 'mouse' &&
    !document.activeElement?.matches('[data-point]:focus-visible')
  ) {
    selectPoint(Number(item.dataset.point))
  }
})
document.addEventListener('keydown', (event) => {
  const item = event.target.closest('[data-point][tabindex]')
  if (!item) return
  const siblings = [...item.parentElement.querySelectorAll('[data-point]')]
  const index = siblings.indexOf(item)
  const next = {
    ArrowLeft: Math.max(index - 1, 0),
    ArrowRight: Math.min(index + 1, siblings.length - 1),
    Home: 0,
    End: siblings.length - 1,
  }[event.key]
  if (typeof next === 'number') {
    event.preventDefault()
    selectPoint(Number(siblings[next].dataset.point), true)
  }
})

render()
