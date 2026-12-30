import { docx, type Cell, type Para } from './docx.ts';
import type { Template } from './index.ts';

const serif = 'Source Serif 4', sans = 'Source Sans 3';

function letter() {
  const ink = '20302B', pine = '1F5A47';
  return docx({ body: serif, display: serif, ink, accent: pine, size: 11.5, margin: 86 }, [
    { text: [{ t: 'Your Name', size: 26, color: pine }], after: 2 },
    { text: '12 Orchard Lane, Hudson, NY 12534\tname@example.com', tab: 440, size: 9.5, color: '5B6B65', rule: pine, after: 34 },
    { text: 'January 12, 2027', after: 20 },
    { text: 'Recipient Name', after: 0 }, { text: 'Company or street address', after: 0 }, { text: 'City, State ZIP', after: 24 },
    { text: 'Dear Recipient Name,', after: 12 },
    'I am writing to ask about the second-floor studio you have advertised. I run a small bookbinding practice, and I would like to see the room before the end of the month.',
    'I would use the space from Tuesday to Saturday, mostly in daylight hours. There is no heavy machinery: a guillotine, a sewing frame and two benches. I can share references from my current landlord and the last three years of accounts.',
    'Any weekday after 3 pm suits me for a visit. The best number to reach me on is 555\u00a00142.',
    { text: 'Yours sincerely,', before: 10, after: 40 },
    { text: 'Your Name', b: true, after: 0 },
  ]);
}

function resume() {
  const navy = '1C2B4A', brass = '8A5A12';
  const job = (role: string, place: string, years: string, ...lines: string[]): Para[] => [
    { text: [{ t: role, b: true }, { t: ', ' + place }], before: 8 }, { text: years, size: 9, color: '66708A', after: 3 },
    ...lines.map((text): Para => ({ text, list: true, after: 2 })),
  ];
  const label = (text: string): Para => ({ text, style: 'Heading2', before: 14, after: 4, color: brass });
  return docx({ body: sans, display: serif, ink: navy, accent: brass, size: 10.5, margin: 54, titleSize: 34 }, [
    { text: 'Amara Lindqvist', style: 'Title', after: 0 },
    { text: 'Civil engineer, bridges and drainage', size: 13, color: brass, rule: navy, after: 14 },
    { widths: [148, 356], pad: 6, rows: [[
      { fill: 'F3F0E9', body: [label('Contact'), 'Minneapolis, MN', '555 0118', 'amara@example.com', label('Skills'), 'Hydraulic modelling', 'Load rating', 'Site inspection', 'Civil 3D, MIDAS', label('Licences'), 'Professional Engineer, Minnesota', 'Confined space entry', label('Languages'), 'English, Swedish'] },
      { body: [{ text: 'Experience', style: 'Heading1', before: 6 },
        ...job('Senior engineer', 'Northbank Structures', '2021 to now', 'Led the replacement of 14 rural culverts, finished one season early.', 'Cut inspection time by a third with a shared photo log.', 'Mentor two graduate engineers.'),
        ...job('Engineer', 'City of Duluth', '2017 to 2021', 'Rated 60 bridges after the 2018 floods.', 'Wrote the drainage guide the city still uses.'),
        { text: 'Education', style: 'Heading1', before: 18 },
        { text: [{ t: 'BSc Civil Engineering', b: true }, ', University of Minnesota'], before: 4 }, { text: '2013 to 2017', size: 9, color: '66708A' },
        { text: 'Volunteering', style: 'Heading1', before: 18 }, 'Trail crew lead, Superior Hiking Trail. Two weekends a year since 2016.'] },
    ]] },
  ]);
}

function proposal() {
  const plum = '4A1F3D', rose = 'B23A5B';
  return docx({ body: sans, display: serif, ink: '2B2230', accent: rose, size: 11, titleSize: 34, footer: 'Proposal for Harbor Street Library' }, [
    { widths: [468], pad: 18, rows: [[{ fill: plum, body: [
      { text: 'Proposal', size: 11, color: 'E9B8C6', after: 16 },
      { text: 'A reading room people stay in', size: 30, color: 'FFFFFF', line: 1, after: 10, style: 'Title' },
      { text: 'Prepared for Harbor Street Library by Your Studio, January 2027', color: 'E9B8C6', size: 11 }] }]] },
    { text: 'The problem', style: 'Heading1', before: 16 },
    'Visits are steady, but the average stay has fallen from 50 minutes to 18. People tell us the ground floor is loud, the light is flat and there is nowhere to put a coat.',
    { text: 'What we will do', style: 'Heading1' },
    { text: [{ t: 'Quiet the room. ', b: true }, 'Felt panels on two walls and a lobby door that closes by itself.'], style: 'ListBullet' },
    { text: [{ t: 'Fix the light. ', b: true }, 'Warm lamps at each table, on a timer that follows the sunset.'], style: 'ListBullet' },
    { text: [{ t: 'Make it easy to settle. ', b: true }, 'Coat hooks, a water tap and twelve seats with sockets.'], style: 'ListBullet' },
    { text: 'Timeline and cost', style: 'Heading1' },
    { widths: [66, 258, 72, 72], lines: 'D9C9D2', head: { fill: rose, color: 'FFFFFF' }, rows: [
      ['Stage', 'What happens', { text: 'Weeks', align: 'right' }, { text: 'Cost', align: 'right' }],
      ['1', 'Measure, interview readers, agree the layout', { text: '2', align: 'right' }, { text: '$3,200', align: 'right' }],
      ['2', 'Make panels, lamps and tables', { text: '5', align: 'right' }, { text: '$18,400', align: 'right' }],
      ['3', 'Install over two closed Mondays', { text: '1', align: 'right' }, { text: '$4,900', align: 'right' }],
      [{ body: [{ text: 'Total', b: true }], span: 2 }, { text: '8', align: 'right', b: true }, { text: '$26,500', align: 'right', b: true }]] },
    { text: 'Agreement', style: 'Heading1', keep: true },
    { text: 'This price holds until March 31, 2027. Sign below and we will start within ten days.', after: 18, keep: true },
    { text: 'Name and signature\tDate', tab: 468, size: 9, color: '7A6A76', rule: plum },
  ]);
}

function invoice() {
  const blue = '14477A', pale = 'EAF1F8';
  const right = (text: string, extra: Partial<Para> = {}): Para => ({ text, align: 'right', ...extra });
  const total = (label: string, value: string, fill?: string): Cell[] => [{ body: [''], span: 2 },
    { body: [{ text: label, b: !!fill }], ...(fill && { fill }) }, { body: [right(value, { b: !!fill })], ...(fill && { fill }) }];
  return docx({ body: sans, display: sans, ink: '1F2A36', accent: blue, size: 10.5, margin: 60 }, [
    { widths: [300, 192], pad: 0, rows: [[
      { body: [{ text: 'Your Business', size: 18, b: true, color: blue }, '400 Mill Street, Portland, OR 97209', 'billing@example.com'] },
      { body: [right('Invoice', { size: 30, color: blue, line: 1 }), right('Number 1042'), right('Issued January 12, 2027')] }]] },
    { text: '', rule: blue, after: 14, size: 4 },
    { widths: [246, 246], pad: 0, rows: [[
      { body: [{ text: 'Bill to', b: true, color: blue }, 'Client name', 'Street address', 'City, State ZIP'] },
      { body: [{ text: 'Payment', b: true, color: blue }, 'Due February 11, 2027', 'Bank transfer or card', 'Please quote invoice 1042'] }]] },
    { text: '', after: 8 },
    { widths: [270, 54, 84, 84], lines: 'CBD6E2', head: { fill: blue, color: 'FFFFFF' }, pad: 6, rows: [
      ['Description', right('Hours'), right('Rate'), right('Amount')],
      ['Shelf design and drawings', right('12'), right('$85.00'), right('$1,020.00')],
      ['Workshop build, white oak', right('26'), right('$70.00'), right('$1,820.00')],
      ['Delivery and fitting', right('5'), right('$70.00'), right('$350.00')],
      total('Subtotal', '$3,190.00'), total('Sales tax (0%)', '$0.00'), total('Total due', '$3,190.00', pale)] },
    { text: 'Thank you. Questions about this invoice go to billing@example.com.', before: 26, color: '5A6877' },
  ]);
}

function notes() {
  const ink = '22272E', teal = '0B6B6B';
  return docx({ body: sans, display: sans, ink, accent: teal, size: 11, titleSize: 28 }, [
    { text: 'Spring fair planning', style: 'Title' },
    { text: 'Tuesday, January 12, 2027, 10:00 to 10:45, community hall', style: 'Subtitle', after: 10 },
    { widths: [84, 384], lines: 'CFDCDC', pad: 5, rows: [
      [{ text: 'Present', b: true }, 'Jo, Priya, Sam, Wen'], [{ text: 'Absent', b: true }, 'Luis'], [{ text: 'Notes by', b: true }, 'Wen']] },
    { text: 'What we discussed', style: 'Heading1' },
    { text: [{ t: 'Date. ', b: true }, 'April 24 clashes with the school concert. May 1 is free for the hall and the band.'], style: 'ListBullet' },
    { text: [{ t: 'Stalls. ', b: true }, 'Nineteen applied for sixteen places. Food stalls need the outdoor sockets.'], style: 'ListBullet' },
    { text: [{ t: 'Money. ', b: true }, 'The grant covers the hall and insurance. Posters are not covered.'], style: 'ListBullet' },
    { text: 'What we decided', style: 'Heading1' },
    { text: 'The fair is on Saturday, May 1, from 11 to 4.', style: 'ListBullet' },
    { text: 'Three stalls share a table so that everyone who applied has a place.', style: 'ListBullet' },
    { text: 'Actions', style: 'Heading1' },
    { widths: [28, 280, 80, 80], lines: 'CFDCDC', head: { fill: 'DFF0EE', color: teal }, rows: [
      ['', 'Task', 'Who', 'By'], ['☐', 'Book the hall and the band for May 1', 'Priya', 'Jan 15'], ['☐', 'Write to all nineteen stallholders', 'Sam', 'Jan 19'], ['☐', 'Price 40 posters from two printers', 'Jo', 'Jan 22']] },
    { text: 'Next meeting: Tuesday, January 26, 10:00.', before: 14, b: true },
  ]);
}

function report() {
  const ink = '1E2430', rust = 'A8431C';
  const right = (text: string): Para => ({ text, align: 'right' });
  return docx({ body: serif, display: serif, ink, accent: rust, size: 11, titleSize: 36, margin: 80, footer: 'River water quality, 2026' }, [
    { text: 'River water quality, 2026', style: 'Title', before: 60, after: 8 },
    { text: 'Yearly report of the Alder Creek volunteers', style: 'Subtitle', after: 26 },
    { widths: [452], pad: 14, rows: [[{ fill: 'FBEFE8', body: [{ text: 'In short', b: true, color: rust, after: 4 },
      'The creek is cleaner than last year at four of five sites. The mill bridge is the exception: nitrate there rose by a fifth, most of it after rain. We recommend a buffer strip upstream before next winter.'] }]] },
    { text: 'What we measured', style: 'Heading1', before: 24 },
    'Twelve volunteers took 240 samples between March and November. Each site was tested every two weeks for nitrate, phosphate, temperature and clarity, using the same kits as last year.',
    { text: 'What we found', style: 'Heading1' },
    { widths: [172, 94, 94, 92], lines: 'E3CDC1', head: { fill: rust, color: 'FFFFFF' }, rows: [
      ['Nitrate, mg/L', right('2025'), right('2026'), right('Change')],
      ['Spring source', right('1.1'), right('1.0'), right('−9%')], ['Footbridge', right('2.4'), right('2.0'), right('−17%')],
      ['Mill bridge', right('3.0'), right('3.6'), right('+20%')], ['School weir', right('2.8'), right('2.5'), right('−11%')], ['River mouth', right('2.6'), right('2.3'), right('−12%')]] },
    { text: 'Why the mill bridge is different', style: 'Heading2', before: 18 },
    'Readings there jump within a day of heavy rain, which points to runoff and not to the old pipe. The field above it was ploughed to the bank in February.',
    { text: 'What should happen next', style: 'Heading1' },
    { text: 'Agree a ten-metre buffer strip with the farm before October.', style: 'ListBullet' },
    { text: 'Test the mill bridge every week from January to April.', style: 'ListBullet' },
    { text: 'Publish the samples so the town can check the numbers.', style: 'ListBullet' },
  ]);
}

export const documents: Template[] = [
  { id: 'letter', name: 'Letter', about: 'One page with your own letterhead', make: letter },
  { id: 'resume', name: 'Résumé', about: 'Experience beside skills and contact', make: resume },
  { id: 'proposal', name: 'Proposal', about: 'Problem, plan, price and signature', make: proposal },
  { id: 'invoice', name: 'Invoice', about: 'Hours, rate and total due', make: invoice },
  { id: 'notes', name: 'Meeting notes', about: 'Decisions and who does what', make: notes },
  { id: 'report', name: 'Report', about: 'Summary first, then the findings', make: report },
];
