import type { Template } from './index.ts';
import { xlsx, type Style, type Value } from './xlsx.ts';

type Entry = Value | [Value, string];
const money = '#,##0;[Red]-#,##0', cents = '#,##0.00', day = 'mmm d';
/** Days since 1899-12-30, the way spreadsheets count. */
const date = (year: number, month: number, dayOfMonth: number) => Date.UTC(year, month - 1, dayOfMonth) / 864e5 + 25569;
const blank = (count: number, style: string): Entry[] => Array.from({ length: count }, () => [null, style]);

function budget() {
  const green = '1B5E4B', pale = 'E4F0EB', line = 'D3DEDA';
  const styles: Record<string, Style> = {
    title: { size: 22, b: true, color: green }, note: { color: '64716C' }, head: { b: true, color: 'FFFFFF', fill: green }, headR: { b: true, color: 'FFFFFF', fill: green, align: 'right' },
    text: { line }, num: { line, fmt: money }, group: { b: true, color: green, fill: pale }, groupN: { b: true, color: green, fill: pale, fmt: money },
    label: { color: '64716C' }, big: { size: 18, b: true, color: green, fmt: '$#,##0;[Red]-$#,##0', align: 'left' }, input: { line, fmt: money, color: '1A4FA3' }, bar: { line, fmt: '0%' },
  };
  const costs: [string, number, number][] = [['Rent', 1450, 1450], ['Groceries', 520, 548], ['Electricity and water', 140, 128], ['Transport', 180, 165], ['Phone and internet', 85, 85], ['Eating out', 160, 214], ['Clothes', 80, 42], ['Health', 60, 60], ['Fun and gifts', 120, 96]];
  const income: [string, number, number][] = [['Salary after tax', 3400, 3400], ['Side work', 300, 420]];
  const rows: Record<number, Entry[]> = {
    2: [null, ['Monthly budget', 'title']], 3: [null, ['Type over the blue numbers. Everything else adds itself up.', 'note']],
    5: [null, ['Left to spend', 'label'], ['Money in', 'label'], ['Money out', 'label'], ['Saved', 'label']],
    6: [null, ['=D12-D24', 'big'], ['=D12', 'big'], ['=D24', 'big'], ['=IF(D12=0,0,(D12-D24)/D12)', 'rate']],
    8: [null, ['Money in', 'head'], ['Planned', 'headR'], ['Actual', 'headR'], ['Difference', 'headR'], ['', 'head']],
    12: [null, ['Total in', 'group'], ['=SUM(C9:C11)', 'groupN'], ['=SUM(D9:D11)', 'groupN'], ['=D12-C12', 'groupN'], ['', 'group']],
    14: [null, ['Money out', 'head'], ['Planned', 'headR'], ['Actual', 'headR'], ['Difference', 'headR'], ['Used', 'headR']],
    24: [null, ['Total out', 'group'], ['=SUM(C15:C23)', 'groupN'], ['=SUM(D15:D23)', 'groupN'], ['=C24-D24', 'groupN'], ['=IF(C24=0,0,D24/C24)', 'groupP']],
  };
  for (let i = 0; i < 3; i++) rows[9 + i] = [null, [income[i]?.[0] ?? null, 'text'], [income[i]?.[1] ?? null, 'input'], [income[i]?.[2] ?? null, 'input'], [`=IF(B${9 + i}="","",D${9 + i}-C${9 + i})`, 'num'], [null, 'text']];
  costs.forEach(([name, planned, actual], i) => { rows[15 + i] = [null, [name, 'text'], [planned, 'input'], [actual, 'input'], [`=C${15 + i}-D${15 + i}`, 'num'], [`=IF(C${15 + i}=0,0,D${15 + i}/C${15 + i})`, 'bar']]; });
  return xlsx([{ name: 'Budget', tab: green, widths: [3, 28, 14, 14, 14, 20], heights: { 2: 34, 6: 32, 8: 24, 14: 24 }, rows, active: 'C9', rules: [{ range: 'F15:F23', bar: '9CCDBB' }, { range: 'F15:F23', formula: 'F15>1', color: 'B3261E' }] }],
    { ...styles, rate: { size: 18, b: true, color: green, fmt: '0%', align: 'left' }, groupP: { b: true, color: green, fill: pale, fmt: '0%' } });
}

function invoice() {
  const ink = '2A2150', violet = '5A3FC0', pale = 'EEEAFB', line = 'DAD5EC';
  const items: [string, number, number][] = [['Logo and type choices', 1, 900], ['Menu design, two sizes', 6, 85], ['Print checks at the press', 3, 85]];
  const rows: Record<number, Entry[]> = {
    2: [null, ['Your Business', 'name'], null, null, ['Invoice', 'title']],
    3: [null, ['18 Canal Row, Lowell, MA 01852', 'note'], null, ['Number', 'labelR'], [1042, 'right']],
    4: [null, ['billing@example.com', 'note'], null, ['Date', 'labelR'], [date(2027, 1, 12), 'date']],
    5: [null, null, null, ['Due in days', 'labelR'], [30, 'right']], 6: [null, ['Bill to', 'label'], null, ['Due', 'labelR'], ['=E4+E5', 'date']],
    7: [null, 'Client name'], 8: [null, ['Street address, City, State ZIP', 'note']],
    10: [null, ['Description', 'head'], ['Quantity', 'headR'], ['Price', 'headR'], ['Amount', 'headR']],
    20: [null, null, null, ['Subtotal', 'labelR'], ['=SUM(E11:E18)', 'sum']], 21: [null, null, null, ['Tax rate', 'labelR'], [0.0625, 'rate']],
    22: [null, null, null, ['Tax', 'labelR'], ['=ROUND(E20*E21,2)', 'sum']], 23: [null, null, null, ['Total due', 'total'], ['=E20+E22', 'totalN']],
    25: [null, ['Pay by bank transfer and quote the invoice number. Thank you.', 'note']],
  };
  for (let i = 0; i < 8; i++) rows[11 + i] = [null, [items[i]?.[0] ?? null, 'text'], [items[i]?.[1] ?? null, 'count'], [items[i]?.[2] ?? null, 'num'], [`=IF(C${11 + i}="","",C${11 + i}*D${11 + i})`, 'num']];
  return xlsx([{ name: 'Invoice', tab: violet, widths: [3, 44, 12, 14, 16], heights: { 2: 38, 10: 26, 23: 30 }, rows, active: 'B11' }], {
    name: { size: 16, b: true, color: ink }, title: { size: 24, b: true, color: violet, align: 'right' }, note: { color: '6B6683' }, label: { b: true, color: violet }, labelR: { color: '6B6683', align: 'right' },
    right: { align: 'right' }, date: { align: 'right', fmt: 'mmm d, yyyy' }, head: { b: true, color: 'FFFFFF', fill: ink }, headR: { b: true, color: 'FFFFFF', fill: ink, align: 'right' },
    text: { line }, count: { line, align: 'right' }, num: { line, fmt: cents }, sum: { fmt: '$#,##0.00' }, rate: { fmt: '0.00%', color: '1A4FA3' }, total: { b: true, size: 13, fill: pale, align: 'right', color: ink }, totalN: { b: true, size: 13, fill: pale, fmt: '$#,##0.00', color: ink },
  });
}

function tracker() {
  const navy = '1D3557', sea = '2A7F9E', line = 'DCE3EA';
  const tasks: [string, string, string, number, number][] = [['Agree the plan', 'Nia', 'Done', 0, 3], ['Interview six customers', 'Tom', 'Done', 3, 6], ['Draw the first version', 'Nia', 'In progress', 8, 8], ['Build and test', 'Raj', 'In progress', 14, 15], ['Write the help pages', 'Tom', 'Not started', 22, 7], ['Launch', 'Nia', 'Not started', 34, 1]];
  const first = date(2027, 1, 11), weeks = 8, start = 6;
  const rows: Record<number, Entry[]> = {
    2: [null, ['Project tracker', 'title']], 3: [null, ['Set the start and the working days. The bars and end dates follow.', 'note']],
    5: [null, ['Task', 'head'], ['Owner', 'head'], ['Status', 'head'], ['Start', 'headR'], ['Days', 'headR'], ['End', 'headR'],
      ...Array.from({ length: weeks }, (_, w): Entry => [w ? `=${String.fromCharCode(71 + w)}5+7` : first, 'week'])],
  };
  for (let i = 0; i < 10; i++) {
    const task = tasks[i], row = start + i;
    rows[row] = [null, [task?.[0] ?? null, 'text'], [task?.[1] ?? null, 'text'], [task?.[2] ?? null, 'text'], [task ? first + task[3] : null, 'day'], [task?.[4] ?? null, 'count'],
      [`=IF(OR(E${row}="",F${row}=""),"",WORKDAY(E${row}-1,F${row}))`, 'day'], ...blank(weeks, 'grid')];
  }
  rows[17] = [null, ['Done', 'label'], ['=IF(COUNTA(B6:B15)=0,0,COUNTIF(D6:D15,"Done")/COUNTA(B6:B15))', 'rate'], ['Finishes', 'labelR'], ['=MAX(G6:G15)', 'last']];
  return xlsx([{ name: 'Plan', tab: sea, landscape: true, widths: [3, 27, 10, 14, 10, 7, 10, ...Array.from({ length: weeks }, () => 7.5)], heights: { 2: 34, 5: 26 }, rows, freeze: 'A6', active: 'C6',
    lists: [{ range: 'D6:D15', options: 'Not started,In progress,Done,Waiting' }],
    rules: [
      { range: 'H6:O15', formula: 'AND($D6="Done",$E6<H$5+7,$G6>=H$5)', fill: 'A9C7B5' }, { range: 'H6:O15', formula: 'AND($G6<>"",$E6<H$5+7,$G6>=H$5)', fill: sea },
      { range: 'D6:D15', formula: '$D6="Done"', color: '2C7A4B' }, { range: 'D6:D15', formula: '$D6="In progress"', color: sea }, { range: 'D6:D15', formula: '$D6="Waiting"', color: 'B26A00' }] }], {
    title: { size: 22, b: true, color: navy }, note: { color: '64707E' }, head: { b: true, color: 'FFFFFF', fill: navy }, headR: { b: true, color: 'FFFFFF', fill: navy, align: 'right' }, week: { color: 'FFFFFF', fill: navy, fmt: day, align: 'center', size: 9 },
    text: { line }, day: { line, fmt: day, align: 'right' }, count: { line, align: 'right' }, grid: { line }, label: { b: true, color: navy }, labelR: { b: true, color: navy, align: 'right' }, rate: { b: true, fmt: '0%', align: 'left' }, last: { b: true, fmt: day, align: 'right' },
  });
}

function habits() {
  const plum = '6B2D5C', rose = 'D9698B', line = 'EBDDE4';
  const names = ['Walk 30 minutes', 'Read before bed', 'No phone at dinner', 'Water the plants', 'Practise guitar', 'Asleep by 11'];
  const last = 'AG';
  const rows: Record<number, Entry[]> = {
    2: [null, ['Habit tracker', 'title']], 3: [null, ['Type 1 on the days you did it. The totals count themselves.', 'note']],
    5: [null, [date(2027, 1, 1), 'month'], ...Array.from({ length: 31 }, (_, d): Entry => [`=LEFT(TEXT(${column(d + 2)}6,"ddd"),1)`, 'dayname'])],
    6: [null, ['Habit', 'head'], ...Array.from({ length: 31 }, (_, d): Entry => [d ? `=${column(d + 1)}6+1` : '=B5', 'day']), ['Days', 'headR'], ['Share', 'headR']],
  };
  for (let i = 0; i < 8; i++) rows[7 + i] = [null, [names[i] ?? null, 'text'],
    ...Array.from({ length: 31 }, (_, d): Entry => [names[i] && d < 12 && (d * 7 + i * 5) % 9 > 2 ? 1 : null, 'mark']), [`=IF(B${7 + i}="","",SUM(C${7 + i}:${last}${7 + i}))`, 'sum'], [`=IF(B${7 + i}="","",AH${7 + i}/COUNT($C$6:$${last}$6))`, 'rate']];
  rows[15] = [null, ['Each day', 'label'], ...Array.from({ length: 31 }, (_, d): Entry => [`=IF(SUM(${column(d + 2)}7:${column(d + 2)}14)=0,"",SUM(${column(d + 2)}7:${column(d + 2)}14))`, 'dayname']), ['=SUM(AH7:AH14)', 'sum'], [null, 'text']];
  return xlsx([{ name: 'January', tab: rose, landscape: true, widths: [3, 24, ...Array.from({ length: 31 }, () => 3.6), 7, 8], heights: { 2: 34, 6: 24, ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [7 + i, 24])) }, rows, freeze: 'A7', active: 'C7',
    rules: [{ range: `C7:${last}14`, formula: 'C7=1', color: rose, fill: rose }, { range: `C5:${last}5`, formula: 'WEEKDAY(C6,2)>5', color: rose }, { range: 'AI7:AI14', bar: 'EBA9BE' }] }], {
    title: { size: 22, b: true, color: plum }, note: { color: '7C6673' }, month: { b: true, color: plum, fmt: 'mmmm yyyy', align: 'left' }, dayname: { size: 8, color: '7C6673', fmt: 'General', align: 'center' }, head: { b: true, color: 'FFFFFF', fill: plum }, headR: { b: true, color: 'FFFFFF', fill: plum, align: 'right' },
    day: { size: 9, color: 'FFFFFF', fill: plum, fmt: 'd', align: 'center' }, text: { line }, mark: { line, align: 'center', size: 9 }, sum: { line, b: true, align: 'right', color: plum }, rate: { line, fmt: '0%', align: 'right' }, label: { b: true, color: plum },
  });
}
const column = (index: number): string => index < 26 ? String.fromCharCode(65 + index) : 'A' + String.fromCharCode(65 + index - 26);

function sales() {
  const ink = '14213D', orange = 'D9640F', blue = '2F6690', line = 'DDE3EA', pale = 'FFF3E8';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const online = [42, 45, 51, 49, 56, 61, 58, 63, 70, 74, 88, 97], shop = [61, 58, 60, 64, 66, 71, 69, 65, 67, 70, 82, 91];
  const data: Record<number, Entry[]> = { 1: [['Month', 'head'], ['Online', 'headR'], ['Shop', 'headR'], ['Total', 'headR'], ['Target', 'headR'], ['To target', 'headR']] };
  months.forEach((month, i) => { const r = i + 2; data[r] = [[month, 'text'], [online[i]! * 1000, 'input'], [shop[i]! * 1000, 'input'], [`=B${r}+C${r}`, 'num'], [105000 + i * 5000, 'input'], [`=IF(E${r}=0,0,D${r}/E${r})`, 'rate']]; });
  data[14] = [['Year', 'group'], ['=SUM(B2:B13)', 'groupN'], ['=SUM(C2:C13)', 'groupN'], ['=SUM(D2:D13)', 'groupN'], ['=SUM(E2:E13)', 'groupN'], ['=IF(E14=0,0,D14/E14)', 'groupP']];
  const rows: Record<number, Entry[]> = {
    2: [null, ['Sales this year', 'title']], 3: [null, ['Change the figures on the Data sheet and this page follows.', 'note']],
    5: [null, ['Sales', 'label'], null, ['Against target', 'label'], null, ['Best month', 'label'], null, ['Online share', 'label']],
    6: [null, ['=Data!D14', 'big'], null, ['=Data!F14', 'share'], null, ['=INDEX(Data!A2:A13,MATCH(MAX(Data!D2:D13),Data!D2:D13,0))', 'word'], null, ['=IF(Data!D14=0,0,Data!B14/Data!D14)', 'share']],
  };
  return xlsx([
    { name: 'Dashboard', tab: orange, landscape: true, widths: [3, 14, 10, 14, 10, 14, 10, 14, 10], heights: { 2: 36, 6: 38 }, rows, active: 'B6', merges: ['B6:C6', 'D6:E6', 'F6:G6', 'H6:I6'], charts: [
      { kind: 'column', title: 'Sales by month', categories: 'Data!$A$2:$A$13', from: [1, 7], to: [9, 21], format: '#,##0', series: [{ name: 'Data!$B$1', values: 'Data!$B$2:$B$13', color: orange }, { name: 'Data!$C$1', values: 'Data!$C$2:$C$13', color: blue }] },
      { kind: 'line', title: 'Total against target', categories: 'Data!$A$2:$A$13', from: [1, 22], to: [9, 34], format: '#,##0', series: [{ name: 'Data!$D$1', values: 'Data!$D$2:$D$13', color: ink }, { name: 'Data!$E$1', values: 'Data!$E$2:$E$13', color: 'B9C2CE' }] }] },
    { name: 'Data', tab: blue, widths: [12, 14, 14, 14, 14, 12], rows: data, freeze: 'B2', active: 'B2', rules: [{ range: 'F2:F13', formula: 'F2<1', color: 'B3261E' }] }], {
    title: { size: 24, b: true, color: ink }, note: { color: '5F6B7A' }, label: { color: '5F6B7A' }, big: { size: 22, b: true, color: orange, fmt: '$#,##0', align: 'left' }, share: { size: 22, b: true, color: ink, fmt: '0%', align: 'left' }, word: { size: 22, b: true, color: ink, align: 'left' },
    head: { b: true, color: 'FFFFFF', fill: ink }, headR: { b: true, color: 'FFFFFF', fill: ink, align: 'right' }, text: { line }, input: { line, fmt: money, color: '1A4FA3' }, num: { line, fmt: money }, rate: { line, fmt: '0%' }, group: { b: true, fill: pale }, groupN: { b: true, fill: pale, fmt: money }, groupP: { b: true, fill: pale, fmt: '0%' },
  });
}

export const workbooks: Template[] = [
  { id: 'budget', name: 'Budget', about: 'Planned against actual for a month', make: budget },
  { id: 'invoice', name: 'Invoice', about: 'Adds up lines, tax and the due date', make: invoice },
  { id: 'tracker', name: 'Project tracker', about: 'Tasks with a timeline that draws itself', make: tracker },
  { id: 'habits', name: 'Habit tracker', about: 'A month of days for eight habits', make: habits },
  { id: 'sales', name: 'Sales dashboard', about: 'Charts and totals from one data sheet', make: sales },
];
