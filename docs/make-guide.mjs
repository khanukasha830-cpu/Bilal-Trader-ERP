// Builds the Bilal Trader Distribution ERP user guide PDF.
// Run: node docs/make-guide.mjs
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'docs/Bilal-Trader-ERP-User-Guide.pdf';
const URL = 'https://cola-next-erp-510bj2-preview.freebuff.site';

const RED = '#d8232a';
const DARK = '#0d1526';
const INK = '#0f172a';
const BODY = '#26313f';
const MUTED = '#5b6577';
const LINE = '#dfe5ee';

fs.mkdirSync('docs', { recursive: true });

const doc = new PDFDocument({
  size: 'A4',
  margins: { top: 56, bottom: 56, left: 56, right: 56 },
  bufferPages: true,
  info: {
    Title: 'Bilal Trader Distribution ERP - User Guide',
    Author: 'Bilal Trader Distribution',
    Subject: 'How to use the distribution ERP',
  },
});
doc.pipe(fs.createWriteStream(OUT));

const PW = doc.page.width;
const PH = doc.page.height;
const LEFT = doc.page.margins.left;
const W = PW - doc.page.margins.left - doc.page.margins.right;
const bottom = () => doc.page.height - doc.page.margins.bottom;

function need(h) {
  if (doc.y + h > bottom()) doc.addPage();
}
function gap(h = 8) {
  doc.y += h;
}

function h1(kicker, title, lead) {
  if (doc.y > 0 && bottom() - doc.y < 300) doc.addPage();
  if (doc.y === 0) doc.y = 74;
  else doc.y += 26;
  need(90);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(RED).text(kicker.toUpperCase(), LEFT, doc.y, { width: W, characterSpacing: 1.6 });
  doc.y += 6;
  doc.font('Helvetica-Bold').fontSize(23).fillColor(INK).text(title, LEFT, doc.y, { width: W, lineGap: 2 });
  doc.y += 10;
  doc.save().rect(LEFT, doc.y, 40, 3).fill(RED).restore();
  doc.y += 16;
  if (lead) {
    doc.font('Helvetica').fontSize(10.5).fillColor(MUTED).text(lead, LEFT, doc.y, { width: W, lineGap: 3 });
    doc.y += 10;
  }
}

function h2(t) {
  need(130);
  gap(4);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text(t, LEFT, doc.y, { width: W });
  doc.y += 5;
  doc.save().rect(LEFT, doc.y, 24, 2).fill(RED).restore();
  doc.y += 10;
}

function h3(t) {
  need(44);
  gap(2);
  doc.font('Helvetica-Bold').fontSize(10.2).fillColor(RED).text(t, LEFT, doc.y, { width: W });
  doc.y += 4;
}

function p(t) {
  doc.font('Helvetica').fontSize(10).fillColor(BODY);
  const h = doc.heightOfString(t, { width: W, lineGap: 2.8 });
  need(h + 2);
  doc.text(t, LEFT, doc.y, { width: W, lineGap: 2.8 });
  doc.y += 6;
}

function small(t) {
  doc.font('Helvetica').fontSize(8.8).fillColor(MUTED);
  const h = doc.heightOfString(t, { width: W, lineGap: 2 });
  need(h + 2);
  doc.text(t, LEFT, doc.y, { width: W, lineGap: 2 });
  doc.y += 5;
}

function bullets(items) {
  const bw = 13;
  doc.font('Helvetica').fontSize(9.8);
  for (const it of items) {
    const h = doc.heightOfString(it, { width: W - bw, lineGap: 2.4 });
    need(h + 5);
    const y = doc.y;
    doc.save().circle(LEFT + 5, y + 5.4, 1.8).fill(RED).restore();
    doc.fillColor(BODY).font('Helvetica').fontSize(9.8).text(it, LEFT + bw, y, { width: W - bw, lineGap: 2.4 });
    doc.y += 4;
  }
  doc.y += 2;
}

function steps(items) {
  const nw = 20;
  doc.font('Helvetica').fontSize(9.8);
  items.forEach((it, i) => {
    const h = doc.heightOfString(it, { width: W - nw, lineGap: 2.4 });
    need(h + 6);
    const y = doc.y;
    doc.fillColor(RED).font('Helvetica-Bold').fontSize(10).text(String(i + 1), LEFT + 1, y + 0.5, { width: nw - 6, lineBreak: false });
    doc.fillColor(BODY).font('Helvetica').fontSize(9.8).text(it, LEFT + nw, y, { width: W - nw, lineGap: 2.4 });
    doc.y += 5;
  });
  doc.y += 2;
}

function note(title, lines, tone = 'red') {
  const pad = 11;
  const innerW = W - pad * 2 - 3;
  doc.font('Helvetica').fontSize(9.3);
  let h = pad * 2 + (title ? 13 : 0);
  for (const l of lines) h += doc.heightOfString(l, { width: innerW, lineGap: 1.8 }) + 3;
  need(h + 10);
  const y0 = doc.y;
  const bg = tone === 'green' ? '#f1f8f3' : tone === 'blue' ? '#f2f5fb' : '#fbf4f4';
  const bar = tone === 'green' ? '#0f7b4f' : tone === 'blue' ? '#1d4ed8' : RED;
  doc.save().rect(LEFT, y0, W, h).fill(bg).restore();
  doc.save().rect(LEFT, y0, 3, h).fill(bar).restore();
  let y = y0 + pad;
  if (title) {
    doc.font('Helvetica-Bold').fontSize(9.2).fillColor(bar).text(title.toUpperCase(), LEFT + pad + 3, y, { width: innerW, characterSpacing: 0.6 });
    y += 13;
  }
  doc.font('Helvetica').fontSize(9.3).fillColor('#2a3342');
  for (const l of lines) {
    doc.text(l, LEFT + pad + 3, y, { width: innerW, lineGap: 1.8 });
    y = doc.y + 3;
  }
  doc.y = y0 + h + 10;
}

function table(headers, rows, widths, align = [], opts = {}) {
  const x0 = LEFT;
  const total = widths.reduce((a, b) => a + b, 0);
  const ws = widths.map((w) => (w / total) * W);
  const size = opts.size || 8.8;
  const headH = 19;
  const rowHeights = rows.map((row) => {
    doc.font('Helvetica').fontSize(size);
    let h = 0;
    row.forEach((cell, i) => {
      h = Math.max(h, doc.heightOfString(String(cell ?? ''), { width: ws[i] - 10, lineGap: 1 }) + 9);
    });
    return h;
  });
  const whole = headH + rowHeights.reduce((a, b) => a + b, 0);
  const pageSpace = doc.page.height - doc.page.margins.top - doc.page.margins.bottom;
  if (doc.y + whole > bottom() && whole <= pageSpace - 10) doc.addPage();

  const drawHead = () => {
    const hy = doc.y;
    doc.save().rect(x0, hy, W, headH).fill(DARK).restore();
    doc.font('Helvetica-Bold').fontSize(opts.headSize || 8).fillColor('#ffffff');
    let x = x0;
    headers.forEach((hd, i) => {
      doc.text(String(hd), x + 5, hy + 6, { width: ws[i] - 10, align: align[i] || 'left', lineBreak: false, ellipsis: true });
      x += ws[i];
    });
    doc.y = hy + headH;
  };
  need(28);
  drawHead();
  rows.forEach((row, ri) => {
    const h = rowHeights[ri];
    if (doc.y + h > bottom()) {
      doc.addPage();
      drawHead();
    }
    const y = doc.y;
    if (ri % 2 === 1) {
      doc.save().rect(x0, y, W, h).fill('#f7f9fc').restore();
    }
    doc.save().moveTo(x0, y + h).lineTo(x0 + W, y + h).lineWidth(0.5).strokeColor(LINE).stroke().restore();
    let x = x0;
    row.forEach((cell, i) => {
      doc.font('Helvetica').fontSize(size).fillColor(INK);
      doc.text(String(cell ?? ''), x + 5, y + 4.5, { width: ws[i] - 10, align: align[i] || 'left', lineGap: 1 });
      x += ws[i];
    });
    doc.y = y + h;
    doc.x = x0;
  });
  doc.y += 12;
}

function image(file, width, caption) {
  if (!fs.existsSync(file)) return;
  const img = doc.openImage(file);
  const h = (img.height / img.width) * width;
  need(h + 26);
  const y = doc.y;
  doc.save().rect(LEFT, y, width, h).lineWidth(0.5).strokeColor(LINE).stroke().restore();
  doc.image(file, LEFT, y, { width });
  doc.y = y + h + 5;
  doc.font('Helvetica-Oblique').fontSize(8.2).fillColor(MUTED).text(caption, LEFT, doc.y, { width });
  doc.y += 10;
}

// ---------------------------------------------------------------- COVER
doc.rect(0, 0, PW, PH).fill(DARK);
doc.save().circle(PW - 80, 120, 190).fillOpacity(0.05).fill('#ffffff').restore();
doc.save().circle(70, PH - 90, 210).fillOpacity(0.04).fill(RED).restore();

doc.roundedRect(LEFT, 96, 58, 58, 14).fill(RED);
doc.font('Helvetica-Bold').fontSize(23).fillColor('#ffffff').text('CN', LEFT, 112, { width: 58, align: 'center' });

doc.font('Helvetica-Bold').fontSize(9).fillColor('#f87171').text('COLA NEXT DISTRIBUTION', LEFT, 300, { width: W, characterSpacing: 2 });
doc.y += 14;
doc.font('Helvetica-Bold').fontSize(37).fillColor('#ffffff').text('ERP User Guide', LEFT, doc.y, { width: W, lineGap: 1 });
doc.y += 12;
doc.font('Helvetica').fontSize(12.5).fillColor('#a9b6c9').text('How to use the software: from sign in to daily settlement, recovery, accounts and reports.', LEFT, doc.y, { width: 380, lineGap: 4 });

const boxY = PH - 240;
doc.save().roundedRect(LEFT, boxY, W, 92, 10).lineWidth(1).strokeColor('#2a3a55').stroke().restore();
doc.font('Helvetica-Bold').fontSize(8).fillColor('#7f8ea6').text('OPEN THE SYSTEM', LEFT + 16, boxY + 14, { width: W - 32, characterSpacing: 1.4 });
doc.font('Helvetica-Bold').fontSize(10.6).fillColor('#ffffff').text(URL, LEFT + 16, boxY + 32, { width: W - 32 });
doc.link(LEFT + 14, boxY + 28, W - 28, 18, URL);
doc.font('Helvetica').fontSize(8.4).fillColor('#7f8ea6').text('Use a modern browser. The software also works on a mobile phone.', LEFT + 16, boxY + 56, { width: W - 32 });

doc.font('Helvetica').fontSize(8.6).fillColor('#7f8ea6').text('Version 1.0  |  December 2026  |  Private document for company use', LEFT, PH - 106, { width: W });

// ---------------------------------------------------------------- CONTENTS
doc.addPage();
doc.y = 70;
doc.font('Helvetica-Bold').fontSize(9).fillColor(RED).text('CONTENTS', LEFT, doc.y, { width: W, characterSpacing: 1.6 });
doc.y += 8;
doc.font('Helvetica-Bold').fontSize(20).fillColor(INK).text('What this guide covers', LEFT, doc.y, { width: W });
doc.y += 18;

const toc = [
  ['1', 'System overview and login accounts', 'What the software does and who can open what'],
  ['2', 'Sign in and sign out', 'Open the link, enter your account, end your session'],
  ['3', 'The screen layout', 'Sidebar menu, top bar and page buttons'],
  ['4', 'Dashboard', 'Read today\'s sales, cash and outstanding figures'],
  ['5', 'First-time setup', 'Products, opening stock, customers, vans and salesmen'],
  ['6', 'Morning stock issuance', 'Load a van and print the issuance slip'],
  ['7', 'Van settlement (main screen)', 'The daily stock, cash, credit and recovery settlement'],
  ['8', 'Counter sales (POS)', 'Cash and credit invoices at the counter'],
  ['9', 'Spot sales', 'Van-wise daily sales review'],
  ['10', 'Credit and recovery', 'Outstanding, aging and receipts'],
  ['11', 'Accounts and finance', 'Ledger, trial balance, profit and loss, balance sheet'],
  ['12', 'Reports and Excel export', 'Seven reports with print and CSV'],
  ['13', 'Users, roles and security', 'Create users, post approvals, read logs, take backups'],
  ['14', 'Daily, weekly and monthly routine', 'A short work checklist'],
  ['15', 'Common problems and fixes', 'Error messages and what to do'],
  ['16', 'Data, backup and good practice', 'Keep the system safe and correct'],
];

const tocCol = [26, 190, 267];
toc.forEach(([n, t, d], i) => {
  const h = 30;
  need(h);
  const y = doc.y;
  if (i % 2 === 0) doc.save().rect(LEFT, y, W, h).fill('#f8fafc').restore();
  doc.save().rect(LEFT, y, 2, h).fill(i % 2 === 0 ? RED : LINE).restore();
  doc.font('Helvetica-Bold').fontSize(11).fillColor(RED).text(n, LEFT + 12, y + 7, { width: 22 });
  doc.font('Helvetica-Bold').fontSize(9.6).fillColor(INK).text(t, LEFT + 12 + tocCol[0], y + 6, { width: tocCol[1] });
  doc.font('Helvetica').fontSize(8.4).fillColor(MUTED).text(d, LEFT + 12 + tocCol[0] + tocCol[1], y + 7, { width: tocCol[2] - 14 });
  doc.y = y + h + 2;
});

gap(16);
note('Read this first', [
  'The system holds demo data: sample products, customers, vans and one posted settlement for Van 01.',
  'Before real use, change every password and replace the demo data with your own.',
  'Rupee amounts are in PKR. All dates use Pakistan time (PKT).',
]);

// ---------------------------------------------------------------- 1
h1('Section 1', 'System overview and login accounts', 'One system for stock, vans, spot sales, counter sales, credit and accounts.');

p('Bilal Trader Distribution ERP is a web application. You do not install anything. You open the link in a browser and sign in with your own account.');
p('The software keeps the warehouse stock, the stock on each van, the salesman ledger, customer credit, cash recovery and the accounts in one database. Every document you save updates the stock and the ledgers by itself.');

h2('What you can do');
table(
  ['Work', 'Where it is', 'What it gives you'],
  [
    ['Stock and products', 'Products & Rates, Inventory & Stock', 'Rates, purchases, returns, damages, stock value'],
    ['Vans and salesmen', 'Vans & Salesmen', 'Van assignment by date, van stock ledger, salesman balance'],
    ['Morning issue', 'Morning Issuance', 'Stock slip for each van, printed and signed'],
    ['Spot sales', 'Spot Sales', 'Van-wise sold stock, cash, credit and closing'],
    ['Van settlement', 'Van Settlement', 'Daily cash reconciliation and shortage'],
    ['Counter sales', 'Counter Sales (POS)', 'Invoice and receipt, cash or credit'],
    ['Credit control', 'Credit & Recovery', 'Outstanding, aging, receipts'],
    ['Accounts', 'Accounts & Finance', 'Ledger, trial balance, profit and loss, balance sheet'],
    ['Reports', 'Reports', 'Seven reports, print and Excel (CSV)'],
    ['Control', 'Users & Security', 'Users, roles, approvals, activity log, backup'],
  ],
  [120, 165, 198],
);

h2('Login accounts in the demo data');
table(
  ['Role', 'Username', 'Password', 'Can open'],
  [
    ['Admin', 'admin', 'Admin@123', 'Every page'],
    ['Manager', 'manager', 'Manager@123', 'Operations, settlements, reports'],
    ['Accountant', 'accounts', 'Accounts@123', 'Accounts, recovery, reports'],
    ['Salesman', 'salesman', 'Salesman@123', 'Dashboard, spot sales, settlement, recovery'],
  ],
  [76, 88, 95, 224],
);

note('Change the demo passwords', [
  'Sign in as admin. Open Users & Security, then Users & Roles. Use the Reset button on each user.',
  'Give each person their own account. Do not share one login between many people, because the activity log records the username for every action.',
]);

// ---------------------------------------------------------------- 2
h1('Section 2', 'Sign in and sign out', 'Your session lasts 12 hours.');

h2('Sign in');
steps([
  'Open the link in a browser: ' + URL,
  'Type your username. It is not case sensitive.',
  'Type your password. It is case sensitive.',
  'Click Sign in to Dashboard.',
]);
p('A wrong username or password shows "Wrong username or password." Try again. Every failed attempt is written to the activity log.');

h2('Sign out');
p('Click Sign out at the bottom of the left menu. Always sign out on a shared computer.');
p('The session cookie is HttpOnly and expires after 12 hours. After that, the system asks you to sign in again. A password reset by the admin also ends your session.');

note('One browser, one user', [
  'Do not use two different accounts in the same browser at the same time. Sign out first.',
]);

// ---------------------------------------------------------------- 3
h1('Section 3', 'The screen layout', 'The same layout on every page.');

h2('Left menu');
p('The menu has five groups: Overview, Masters, Distribution, Finance and Admin. You see only the pages that your role can open.');
table(
  ['Group', 'Pages'],
  [
    ['Overview', 'Dashboard'],
    ['Masters', 'Products & Rates, Inventory & Stock, Customers & Area, Vans & Salesmen'],
    ['Distribution', 'Morning Issuance, Counter Sales (POS), Spot Sales, Van Settlement'],
    ['Finance', 'Credit & Recovery, Accounts & Finance, Reports'],
    ['Admin', 'Users & Security (admin only)'],
  ],
  [110, 373],
);

h2('Top bar and page buttons');
bullets([
  'The top bar shows the page name and today\'s date. All dates use PKT.',
  'The top right of a page holds the main action, for example "+ New Settlement" or "Print Slip".',
  'Print buttons open the browser print window. Choose "Save as PDF" there to make a PDF file of the slip or report.',
  'A green bar confirms a saved action. A red bar shows the reason when an action fails. Read it and correct the entry.',
]);

// ---------------------------------------------------------------- 4
h1('Section 4', 'Dashboard', 'Read the health of the business in one view.');

p('The dashboard opens after sign in. It shows today\'s position and the last seven days.');
table(
  ['Card', 'Meaning'],
  [
    ['Today\'s Sales', 'Counter invoices plus posted spot sales for today'],
    ['Cash in Hand', 'Balance of the cash account (1000) in the books'],
    ['Market Outstanding', 'Money that customers still owe (account 1100)'],
    ['Van Stock Value', 'Stock loaded on vans, at cost'],
    ['Pending Settlements', 'Draft settlements that are not posted yet'],
    ['Vans Not Issued', 'Active vans with no morning issuance today'],
    ['Low Warehouse Stock', 'Products below 100 units in the main warehouse'],
    ['Top Outstanding Parties', 'Customers with the largest balance'],
  ],
  [130, 353],
);
p('The "Today\'s Van Status" table shows each van, its salesman, the issued value and the settlement state. Use it in the evening to find vans that are still open.');
image('screens/dashboard.png', 430, 'Dashboard: sales cards, seven-day chart, van status and outstanding parties.');

// ---------------------------------------------------------------- 5
h1('Section 5', 'First-time setup', 'Do these steps in order before the first working day.');

p('The system needs master data before daily work. Do the four steps below once. After that, you only add new items when needed.');

h2('5.1 Products and rates');
steps([
  'Open Products & Rates.',
  'Fill SKU / Code, Product Name, Category and Unit (Bottle, Pack or Carton).',
  'Fill Bottles / Pack, Purchase Rate (cost), Selling Rate and Carton Rate.',
  'Click Save Product.',
]);
p('Use Edit to change a rate. Use Disable to hide a product from new entries. Old documents keep the old rate. The rate on a document is copied when you save it, so a later rate change never edits history.');

h2('5.2 Opening stock and purchases');
steps([
  'Open Inventory & Stock.',
  'For opening stock, open Returns & Damages and choose Type "Adjustment". Use a positive quantity and write "Opening stock" in Notes.',
  'For a supplier purchase, open Purchase / Receive. Choose the supplier, warehouse and invoice number. Enter quantity and cost rate for each line. Click Receive Stock.',
]);
p('A purchase adds stock and a payable to the supplier. The paid amount goes out of cash. The Stock Position tab shows warehouse quantity, van quantity and stock value at cost.');

h2('5.3 Customers');
steps([
  'Open Customers & Area.',
  'Fill Customer Name, Shop Name, Phone and Address.',
  'Choose the Route.',
  'Fill Opening Balance if the shop already owes money. Fill Credit Limit and Discount %.',
  'Click Register Customer.',
]);
p('The system gives each customer a code, for example C-001. The opening balance is posted to the customer ledger. A credit limit of 0 means the software does not check a limit for that customer.');
p('Open a customer to see the party ledger, aging, counter sales history, van credit sales and the Receive Payment form.');

h2('5.4 Vans, salesmen and route assignment');
steps([
  'Open Vans & Salesmen.',
  'Register each van with its number and model.',
  'Register each salesman with name and phone.',
  'In Assign Van to Salesman, choose the date, van, salesman and route. Click Save Assignment.',
]);
p('The assignment is dated. The morning issuance reads the assignment for its date. A new day needs a new assignment row if the salesman or route changes. If no assignment exists, issuance is blocked.');

note('Routes and areas', [
  'The demo data already has routes and areas. If you need a new route, ask the administrator to add it in the database.',
]);

// ---------------------------------------------------------------- 6
h1('Section 6', 'Morning stock issuance', 'Load each van and print the slip.');

p('Morning issuance moves stock from the warehouse to a van. The van stock ledger goes up and the warehouse stock goes down.');

steps([
  'Open Morning Issuance.',
  'Choose the Van Number. The salesman and route load from the assignment for that date.',
  'Check the date. Use the Working Date box on the right to load another day.',
  'Choose the warehouse you issue from.',
  'Enter the issue quantity for each product. The rate comes from the product and can be changed for this slip only.',
  'Check Total Issuance Value at the bottom of the table.',
  'Click Generate Issuance Slip.',
  'Click Print Slip. The salesman and the store keeper sign it.',
]);
p('The system checks the warehouse stock before it saves. If a quantity is too high, it stops and shows the available quantity. Nothing is saved in that case.');

h2('Rules');
bullets([
  'One issuance per van per day. A second try shows "Stock is already issued to this van for this date."',
  'A van needs a salesman and route assignment for that date.',
  'An issuance can be settled once. The list shows Pending or Settled for each van.',
  'The slip number is ISS-0001, ISS-0002 and so on.',
]);
p('After the slip, click "Go to Van Settlement" or "Settle" to start the evening work for that van.');

// ---------------------------------------------------------------- 7
h1('Section 7', 'Van settlement', 'The main daily screen: stock, cash, credit, recovery and shortage.');

p('A settlement closes the day for one van. It answers four questions: How much stock was sold? How much was credit? How much cash and recovery came back? How much cash is short?');
p('Open Van Settlement in the menu to see the register. Click "+ New Settlement" to start one.');
image('screens/settlement-slip.png', 380, 'A posted settlement slip. The calculation is at the bottom right; the credit and recovery parties are on the left.');

h2('How to make a settlement');
steps([
  'Choose the Van Number and the Settlement Date. Click Load Morning Stock.',
  'The screen loads every product from the morning issuance, with its issued quantity and rate.',
  'Enter the evening remaining quantity for each product. Sold quantity and sold value are calculated at once.',
  'In Party-Wise Credit Sales, choose the customer and the credit amount for each credit sale. Click "+ Add Party Credit" for more lines.',
  'In Customer-Wise Recovery, enter the old outstanding that the salesman collected in cash. Click "+ Add Recovery" for more lines.',
  'Enter Fuel Expense and Other Expenses.',
  'Enter the Actual Cash Received from the salesman.',
  'Read the summary on the right. Check Total Receivable and Short / Excess Cash.',
  'Write a note if cash is short, for example the reason the salesman gave.',
  'Click Save & Post Settlement. Or click Save as Draft to finish later.',
]);

h2('The calculation');
table(
  ['Line', 'Formula'],
  [
    ['Net sales', 'Sum of (issued qty - remaining qty) x rate for every product'],
    ['Credit sales', 'Sum of the party-wise credit lines'],
    ['Cash sales', 'Net sales - credit sales'],
    ['Expenses', 'Fuel + other expenses'],
    ['Total receivable', 'Cash sales + recovery + previous outstanding - expenses'],
    ['Short / excess cash', 'Total receivable - actual cash received'],
  ],
  [120, 363],
);
p('A positive closing balance is a cash shortage. The salesman still owes this amount. A negative value is excess cash. Both go to the salesman ledger when the settlement is posted.');

h2('Worked example');
table(
  ['Line', 'Amount (Rs)'],
  [
    ['Net sales', '80,000'],
    ['Credit sales', '20,000'],
    ['Cash sales (80,000 - 20,000)', '60,000'],
    ['Recovery', '15,000'],
    ['Expenses', '3,000'],
    ['Previous outstanding', '5,000'],
    ['Total receivable (60,000 + 15,000 + 5,000 - 3,000)', '77,000'],
    ['Cash received', '75,000'],
    ['Closing balance / cash short (77,000 - 75,000)', '2,000'],
  ],
  [330, 153],
  ['left', 'right'],
);
note('Check before you post', [
  'If the closing balance is not the figure you expect, check the remaining quantities and the credit lines first. Do not post a wrong figure.',
]);

h2('Draft and posted');
table(
  ['State', 'What it means', 'What you can do'],
  [
    ['Draft', 'Saved, but not in the ledgers. Van stock is already adjusted.', 'Admin can delete it. Stock goes back. Admin or manager can post it later.'],
    ['Posted', 'Ledgers, expenses and stock movements are final.', 'Print the slip. It cannot be edited or deleted.'],
  ],
  [70, 210, 203],
);
p('Only Admin and Manager can create or post a settlement. The salesman can open the settlement screen and the slip, but cannot save.');

h2('Rules the system enforces');
bullets([
  'One settlement per van per day. The system opens the existing one instead of making a second.',
  'Remaining stock cannot be more than issued stock.',
  'Credit sales cannot be more than net sales.',
  'Cash received cannot be negative.',
  'A posted settlement cannot be edited or deleted. Ask the admin for a correcting entry.',
  'Posting writes the sale, the credit, the recovery, the expenses and the cash handover to the accounts in one balanced voucher.',
]);

// ---------------------------------------------------------------- 8
h1('Section 8', 'Counter sales (POS)', 'Make an invoice and print a receipt.');

p('Use the counter screen when a customer buys at the depot or shop counter. The invoice can be cash, credit or partly paid.');

steps([
  'Open Counter Sales (POS).',
  'Choose the product in the first line. The rate and available stock load by themselves.',
  'Enter the quantity and the line discount %. Click "+ Add Product" for more lines.',
  'Choose the customer, or leave "Walk-in cash customer" for a cash sale.',
  'Choose Sell From: Warehouse, or Van / Salesman stock. If you choose a van, select the van.',
  'Enter a bill discount and the amount paid now.',
  'Choose the payment mode: Cash or Bank / Online.',
  'Check Net Total and Credit on the right. A credit sale shows how the customer balance and the limit compare.',
  'Click Save Invoice & Generate Receipt.',
  'Click Print Receipt and give it to the customer.',
]);

h2('What the system checks');
bullets([
  'Stock at the chosen place must be enough. Otherwise the invoice is stopped.',
  'A credit sale needs a named customer. A walk-in customer cannot take credit.',
  'If the customer has a credit limit and this bill crosses it, the invoice is stopped. Take cash, recover the old balance, or let the admin raise the limit.',
  'The invoice number is INV-20261209-0001: the date and a daily serial number.',
]);
p('Every invoice deducts stock, books the sale, the cost, the discount, the cash and the receivable. No separate entry is needed.');

// ---------------------------------------------------------------- 9
h1('Section 9', 'Spot sales', 'Review the vans before the day closes.');

p('Spot Sales is a review page. It does not take a separate entry, because van cash sales have no invoice. The rule is: morning issue minus evening return equals sold stock.');
p('Choose a date and click Load. The page shows each van with issued value, sold stock value, cash sales, party credit, recovery, closing balance and status.');
p('The second table shows each product across all vans: issued quantity, remaining quantity, sold quantity and sold value.');
p('Use this page at the end of the day. It shows which vans are still "Not Settled". Click Settle to open the settlement for that van and date.');

// ---------------------------------------------------------------- 10
h1('Section 10', 'Credit and recovery', 'See who owes money and record the payment.');

p('Open Credit & Recovery. The table lists only parties with a balance above zero, largest first.');
table(
  ['Column', 'Meaning'],
  [
    ['Outstanding', 'Current receivable from this customer'],
    ['0-30, 31-60, 61-90, 180+', 'Aging: how old the unpaid amounts are'],
    ['Risk', 'High when old debt is above 180 days, Medium above 90 days'],
  ],
  [150, 333],
);
p('The four cards show total receivable, debt over 90 days, recovery today and average outstanding per party.');

h2('Record a recovery');
steps([
  'Use the search box if the list is long.',
  'In Record Recovery, choose the customer. The outstanding shows next to the name.',
  'Enter the date and the amount. A part payment is allowed.',
  'Choose Cash or Bank and type a reference, for example the receipt number.',
  'Click Generate Receipt.',
  'Click Print on the recent receipt to print it.',
]);
p('The system does not accept an amount larger than the outstanding balance. The receipt number is R-1, R-2 and so on. The receipt reduces the customer ledger and adds to cash or bank.');
p('You can also take a payment from the customer page. Open Customers & Area, click the customer, then use Receive Payment. Both ways update the same ledger.');

// ---------------------------------------------------------------- 11
h1('Section 11', 'Accounts and finance', 'The books update from your documents.');

p('Open Accounts & Finance. Six tabs show the books from different sides. Do not enter daily sales here. The POS, the settlement, purchases and receipts post the entries.');
table(
  ['Tab', 'What it shows'],
  [
    ['Chart of Accounts', 'Every account code and name, with its type: asset, liability, equity, income or expense'],
    ['Vouchers & Expenses', 'Journal vouchers from all documents, plus expense entries'],
    ['General Ledger', 'All entries by account for a date range, with debit, credit and running balance'],
    ['Trial Balance', 'Debit and credit total for each account. The two totals must be equal'],
    ['Profit & Loss', 'Income minus expenses for the period, by account'],
    ['Balance Sheet', 'Assets, liabilities and equity on a date. Assets must equal liabilities plus equity'],
  ],
  [120, 363],
);
p('Set the date range at the top of the tab. Use Print to make a PDF of the statement.');

h2('Main account codes');
table(
  ['Code', 'Account', 'Code', 'Account'],
  [
    ['1000', 'Cash', '4000', 'Sales'],
    ['1010', 'Bank', '4010', 'Sales discount'],
    ['1100', 'Accounts receivable (customers)', '5000', 'Cost of goods sold'],
    ['1150', 'Van stock', '6000', 'Fuel expense'],
    ['1200', 'Warehouse stock', '6010', 'Other expense'],
    ['1300', 'Salesman clearing', '6030', 'Stock loss / damage'],
    ['2000', 'Accounts payable (suppliers)', '3000', 'Opening equity'],
  ],
  [45, 195, 45, 198],
  ['left', 'left', 'left', 'left'],
);
note('If the books do not balance', [
  'Do not change journal lines by hand. Note the date, the page and the document number, and tell the administrator. A wrong posted document needs a reversing entry, not an edit.',
], 'blue');

// ---------------------------------------------------------------- 12
h1('Section 12', 'Reports and Excel export', 'Seven reports, print or CSV.');

p('Open Reports. Choose the report type and the date range, then click Run.');
table(
  ['Report', 'Use it to answer'],
  [
    ['Daily Sales Summary', 'How much did we sell each day, counter and spot, with cash, credit and recovery?'],
    ['Product-Wise Sales', 'Which product sells, through the counter and through vans?'],
    ['Salesman-Wise Sales & Recovery', 'Which salesman sold and collected what, and what cash is still short?'],
    ['Customer Credit & Recovery', 'Who owes money and how old is the debt?'],
    ['Stock Issuance & Return', 'What was issued, sold, returned and what is left in the warehouse?'],
    ['Cash Shortage Report', 'Which settlements are short, and by how much?'],
    ['Expense & Profit', 'Income, expenses and net profit for the period.'],
  ],
  [170, 313],
);

h2('Print a PDF');
p('Click Print. In the browser print window choose the PDF printer or "Save as PDF". The menu and buttons are hidden in print, so the page prints clean. Set the paper to A4.');

h2('Export to Excel');
p('Click Export CSV. The file downloads as a .csv file. Open it in Excel or Google Sheets. CSV is plain text: it does not keep colours, but every figure is in a column and you can sum it.');
p('If Excel shows all data in one column, use Data > From Text/CSV and choose comma as the separator.');

// ---------------------------------------------------------------- 13
h1('Section 13', 'Users, roles and security', 'Admin only.');

p('Open Users & Security. It has four tabs: Users & Roles, Settlement Approvals, Activity Logs and Backup & Security.');

h2('Users and roles');
steps([
  'Fill Full Name, Username and Password. The username must be 3 to 30 characters: letters, numbers, dot, dash or underscore.',
  'Choose the role.',
  'Click Create User.',
]);
p('Use Disable to stop an account at once. Use Reset to set a new password. A new password ends all open sessions of that user. The main admin account cannot be disabled.');

h2('What each role can open');
table(
  ['Page', 'Admin', 'Manager', 'Accountant', 'Salesman'],
  [
    ['Dashboard', 'Yes', 'Yes', 'Yes', 'Yes'],
    ['Products & Rates', 'Yes', 'Yes', 'Yes', 'No'],
    ['Inventory & Stock', 'Yes', 'Yes', 'Yes', 'No'],
    ['Customers & Area', 'Yes', 'Yes', 'Yes', 'No'],
    ['Vans & Salesmen', 'Yes', 'Yes', 'Yes', 'No'],
    ['Morning Issuance', 'Yes', 'Yes', 'No', 'No'],
    ['Counter Sales (POS)', 'Yes', 'Yes', 'No', 'No'],
    ['Spot Sales', 'Yes', 'Yes', 'Yes', 'Yes'],
    ['Van Settlement', 'Yes', 'Yes', 'Yes', 'Yes'],
    ['Credit & Recovery', 'Yes', 'Yes', 'Yes', 'Yes'],
    ['Accounts & Finance', 'Yes', 'No', 'Yes', 'No'],
    ['Reports', 'Yes', 'Yes', 'Yes', 'No'],
    ['Users & Security', 'Yes', 'No', 'No', 'No'],
  ],
  [190, 70, 70, 85, 68],
  ['left', 'center', 'center', 'center', 'center'],
);
p('Saving a settlement needs Admin or Manager. A recovery receipt needs Admin, Manager or Accountant. Product, stock, customer and van records need Admin or Manager. The server checks the role on every save, so a hidden button is not enough to protect the page.');

h2('Approvals, logs and backup');
bullets([
  'Settlement Approvals lists every draft. Review it and click Approve & Post.',
  'Activity Logs lists the last 100 actions: time, user, action and detail. Use it to trace a change.',
  'Backup & Security has a JSON backup of products, customers, vans, sales, settlements, payments and ledgers. Download it and keep it safe.',
  'The same tab lists the security rules of the system.',
]);
note('Take a backup every week', [
  'Open Users & Security, then Backup & Security. Click Download Backup (JSON). Save the file on the office computer or a cloud drive.',
  'The backup is a data copy. It is not a replacement for the database, but it lets you rebuild the records if needed.',
], 'green');

// ---------------------------------------------------------------- 14
h1('Section 14', 'Daily, weekly and monthly routine', 'A short checklist for the team.');

h2('Every morning');
steps([
  'Check the dashboard for pending settlements from yesterday.',
  'Register any new customer from the route.',
  'Make the morning issuance for each van. Print the slip and get the signatures.',
]);

h2('During the day');
bullets([
  'Counter staff makes invoices in POS. Print or hand over the receipt.',
  'Recovery staff records payments in Credit & Recovery and prints the receipt.',
  'Any return or damage goes to Inventory, Returns & Damages, the same day.',
]);

h2('Every evening');
steps([
  'Open Spot Sales for today and check the vans that are not settled.',
  'Make the settlement for each van. Enter the return, the credit lines, the recovery, the expenses and the cash received.',
  'Post the settlement. Print the slip and get it signed.',
  'Open the Cash Shortage Report for today. Follow up on any shortage.',
]);

h2('Every week');
bullets([
  'Download the JSON backup.',
  'Open Credit & Recovery and review debt over 90 days. Plan the visits.',
  'Check low stock on the dashboard and order from the supplier.',
]);

h2('Every month');
bullets([
  'Print the Profit & Loss and the Balance Sheet for the month.',
  'Do a physical stock count. Post differences as an adjustment with a note.',
  'Review credit limits and disabled products.',
  'Change any password that may have been shared.',
]);

// ---------------------------------------------------------------- 15
h1('Section 15', 'Common problems and fixes', 'Read the red message on the page. It tells you the cause.');

table(
  ['Message or problem', 'Cause and fix'],
  [
    ['Wrong username or password', 'Check the spelling and the capital letters in the password. Ask the admin to reset it if it is lost.'],
    ['403 - Access denied', 'Your role cannot open this page. Ask the admin for the right role.'],
    ['You do not have permission for this action', 'Your role is read-only for this save. Ask a manager or the admin.'],
    ['Assign a salesman and route to this van first', 'Open Vans & Salesmen and save the assignment for that date.'],
    ['No morning issuance found for this van', 'Issue stock to the van first. Use the button on the message.'],
    ['Stock is already issued to this van for this date', 'One slip per van per day. Open the existing slip from the list.'],
    ['Not enough stock for a product', 'Check the warehouse or van quantity. Receive a purchase or correct the adjustment.'],
    ['Remaining stock cannot be more than issued stock', 'Recount the van. The evening quantity cannot be higher than the morning issue.'],
    ['Credit entries are more than net sales', 'Check the party credit lines. Their total cannot be more than the sold value.'],
    ['Settlement already exists for this van and date', 'The system opens the existing settlement. Edit is blocked after posting.'],
    ['Credit limit exceeded', 'Take cash, record a recovery, or ask the admin to raise the limit.'],
    ['Payment is more than the outstanding balance', 'Enter the correct amount. A part payment is allowed.'],
    ['Posted settlements cannot be deleted', 'Ask the admin for a correcting entry. A draft can be deleted by the admin.'],
    ['Something went wrong (500)', 'Reload the page and try again. If it repeats, note the time and the action, and tell the admin.'],
    ['The page looks old after an update', 'Reload with Ctrl+F5.'],
  ],
  [190, 293],
);

// ---------------------------------------------------------------- 16
h1('Section 16', 'Data, backup and good practice', 'Keep the records correct and the accounts safe.');

h2('Where the data lives');
p('The data is in a Cloudflare D1 database in the cloud. Nothing is stored on your computer. You need internet access and a browser.');
p('The demo data is separate from a production database. Ask the administrator before real use, so the demo records can be removed and the passwords changed.');

h2('Rules for correct books');
bullets([
  'Post a document only after you check it. A posted settlement changes the stock and the ledgers.',
  'Never change a rate to fix an old bill. Make a new document.',
  'Enter the actual cash received. Do not adjust it to make the shortage zero. A shortage is information, not an error.',
  'Use one account per person.',
  'Write a note for every adjustment and every cash shortage.',
  'Keep the printed slips. They are the signed proof of the day.',
]);

h2('If you need help');
p('Write down four things before you call for help: your username, the page name, the exact message, and the date and time. This makes the problem fast to find in the activity log.');

gap(18);
doc.save().roundedRect(LEFT, doc.y, W, 86, 10).fill('#fbf4f4').restore();
doc.save().rect(LEFT, doc.y, 3, 86).fill(RED).restore();
const cy = doc.y + 14;
doc.font('Helvetica-Bold').fontSize(8.5).fillColor(RED).text('QUICK REFERENCE', LEFT + 16, cy, { width: W - 32, characterSpacing: 1.2 });
doc.font('Helvetica').fontSize(9.2).fillColor(BODY).text(
  'Total receivable = cash sales + recovery + previous outstanding - expenses',
  LEFT + 16,
  cy + 15,
  { width: W - 32 },
);
doc.text('Closing balance = total receivable - cash received   (positive = shortage)', LEFT + 16, doc.y + 2, { width: W - 32 });
const urlY = doc.y + 6;
doc.font('Helvetica-Bold').fontSize(9.2).fillColor(INK).text(URL, LEFT + 16, urlY, { width: W - 32 });
doc.link(LEFT + 14, urlY - 2, 300, 15, URL);

// ---------------------------------------------------------------- FOOTERS
const range = doc.bufferedPageRange();
for (let i = range.start; i < range.start + range.count; i++) {
  doc.switchToPage(i);
  if (i === 0) continue;
  const oldBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const y = PH - 38;
  doc.save().moveTo(LEFT, y - 10).lineTo(PW - LEFT, y - 10).lineWidth(0.5).strokeColor(LINE).stroke().restore();
  doc.font('Helvetica').fontSize(7.8).fillColor(MUTED).text('Bilal Trader Distribution  |  ERP User Guide', LEFT, y, { width: 300, lineBreak: false });
  doc.font('Helvetica').fontSize(7.8).fillColor(MUTED).text('Page ' + (i + 1) + ' of ' + range.count, PW - LEFT - 120, y, { width: 120, align: 'right', lineBreak: false });
  doc.page.margins.bottom = oldBottom;
}

doc.end();
console.log('Guide written to', OUT);
