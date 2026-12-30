import type { Template } from './index.ts';
import { pptx, type Item, type Slide, type TextShape } from './pptx.ts';

const title = (text: string, color: string, more: Partial<TextShape> = {}): TextShape => ({ as: 'title', display: true, at: [56, 48, 848, 90], text, size: 34, color, line: 1, ...more });
const words = (text: string | string[], at: TextShape['at'], size: number, color: string, more: Partial<TextShape> = {}): TextShape => ({ text, at, size, color, ...more });

/** Ripening fruit: one circle grows and moves through the deck as the argument does. */
function pitch() {
  const night = '20123A', peach = 'FFB48A', tomato = 'F0523D', cream = 'FFF8F1', leaf = '2F7D5B';
  const stat = (x: number, value: string, label: string, color: string): Item[] => [
    words(value, [x, 196, 260, 86], 64, color, { display: true, b: true, line: 1 }), words(label, [x, 290, 236, 90], 18, night)];
  const slides: Slide[] = [
    { bg: night, notes: 'Say who it is for and what changes for them. Ten seconds, then the next slide.', items: [
      { shape: 'ellipse', at: [560, 60, 520, 520], fill: tomato }, { shape: 'ellipse', at: [470, 330, 150, 150], fill: peach },
      title('Fruit that would have been thrown away', cream, { at: [56, 150, 470, 190], size: 46 }),
      words('Second Pick buys what shops refuse and sells it the same day.', [56, 356, 400, 70], 20, peach)] },
    { bg: cream, notes: 'Start with the grower, not the market. Ask the room to guess the first number.', items: [
      title('A third of a good harvest never leaves the farm', night),
      ...stat(56, '31%', 'of peaches are graded out for size or marks', tomato), ...stat(352, '$0.04', 'per pound is what a grower gets for them', night), ...stat(648, '2 days', 'is all the time there is to sell them', leaf),
      words('Replace these with your own figures and say where they come from.', [56, 460, 700, 30], 14, '7A6B85')] },
    { bg: cream, notes: 'Walk through one order from picking to doorstep.', items: [
      title('Picked at six, sold by noon', night),
      ...['The grower photographs the crate', 'Cafés and kitchens claim it by text', 'One van collects and delivers before lunch'].flatMap((text, i): Item[] => [
        { shape: 'ellipse', at: [56 + i * 296, 180, 64 + i * 26, 64 + i * 26], fill: [peach, tomato, leaf][i]! }, words(text, [56 + i * 296, 316, 246, 90], 22, night, { b: true })])] },
    { bg: 'FFE3D0', notes: 'Be plain about what is proven and what is a guess.', items: [
      title('What twelve weeks showed', night),
      { grid: [['', 'Week 1', 'Week 12'], ['Growers', '3', '14'], ['Kitchens buying', '9', '61'], ['Pounds sold', '1,200', '18,500'], ['Orders repeated', '22%', '71%']], at: [56, 164, 848, 270], widths: [388, 230, 230], head: night, headText: cream, line: 'E5B99E', color: night, size: 20 }] },
    { bg: tomato, notes: 'Stop talking after the ask. Leave this slide up for questions.', items: [
      { shape: 'ellipse', at: [640, -160, 620, 620], fill: night },
      title('We need two vans and a cold room', cream, { at: [56, 210, 560, 130], size: 42 }),
      words(['$180,000 opens two more counties by June.', 'hello@example.com'], [56, 360, 520, 90], 20, cream)] }];
  return pptx({ display: 'Playfair Display', body: 'Lato', colors: [night, cream, tomato, leaf, peach], slides });
}

/** A weekly status that answers the question in the title and marks progress along one line. */
function update() {
  const ink = '12263A', sky = '1976A3', sand = 'F3F1EC', amber = 'C77700', green = '2B7A4B', grey = '6A7683';
  const step = (i: number, name: string, when: string, state: 'done' | 'now' | 'next'): Item[] => {
    const x = 86 + i * 204;
    return [{ shape: 'ellipse', at: [x - 11, 236, 22, 22], fill: state === 'next' ? sand : state === 'now' ? amber : green, stroke: state === 'next' ? grey : state === 'now' ? amber : green, width: 2.5 },
      words(name, [x - 30, 272, 170, 30], 19, ink, { b: true }), words(when, [x - 30, 300, 170, 26], 15, grey)];
  };
  return pptx({ display: 'Poppins', body: 'Lato', colors: [ink, 'FFFFFF', sky, amber, green, grey], slides: [
    { bg: sand, notes: 'Give the answer first. If that is all anyone hears, it should be enough.', items: [
      { shape: 'rect', at: [0, 0, 24, 540], fill: amber },
      words('New booking site, week 6 of 10', [72, 72, 700, 30], 18, grey),
      title('On time, with one thing to decide', ink, { at: [72, 150, 760, 150], size: 50 }),
      words('We need a choice of payment company by Friday.', [72, 330, 700, 60], 24, amber, { b: true })] },
    { bg: 'FFFFFF', notes: 'Point at where we are. Only explain a step if someone asks.', items: [
      title('Where we are', ink), { shape: 'line', at: [86, 247, 788, 0], stroke: 'C8CED5', width: 3 }, { shape: 'line', at: [86, 247, 408, 0], stroke: green, width: 3 },
      ...step(0, 'Plan', 'Done Nov 20', 'done'), ...step(1, 'Design', 'Done Dec 11', 'done'), ...step(2, 'Build', 'Until Jan 22', 'now'), ...step(3, 'Open', 'Feb 5', 'next'),
      words('Eleven of sixteen screens are built and tested on phones.', [56, 400, 800, 40], 20, ink)] },
    { bg: 'FFFFFF', notes: 'One sentence for each line. Say who is on it.', items: [
      title('This week and next', ink),
      words('Finished', [56, 150, 390, 30], 18, green, { b: true }), words(['Calendar works without a mouse', 'Refunds tested with real cards', 'Old bookings moved over'], [56, 190, 390, 220], 20, ink, { as: 'body', bullets: true, gap: 12 }),
      { shape: 'line', at: [480, 150, 0, 260], stroke: 'D5DAE0', width: 1.5 },
      words('Next', [514, 150, 390, 30], 18, sky, { b: true }), words(['Email reminders', 'Group bookings of up to twelve', 'Trial day with the front desk'], [514, 190, 390, 220], 20, ink, { bullets: true, gap: 12 })] },
    { bg: ink, notes: 'End with the decision. Name the person who makes it.', items: [
      title('Which payment company?', 'FFFFFF'),
      { grid: [['', 'North Pay', 'Clearway'], ['Fee on a $40 booking', '$1.46', '$1.10'], ['Money arrives in', '2 days', '7 days'], ['Work left for us', '3 days', '8 days']], at: [56, 160, 848, 216], widths: [348, 250, 250], head: sky, headText: 'FFFFFF', line: '3A4E63', color: 'FFFFFF', size: 20 },
      words('We suggest North Pay. The extra fee is about $50 a month.', [56, 420, 800, 40], 22, 'FFC46B', { b: true })] }] });
}

/** A short lesson that asks before it tells. Big shapes read from the back of a room. */
function lesson() {
  const blue = '1B3B8B', sun = 'FFC928', paper = 'FDFCF7', red = 'D8432E', pale = 'DCE6FA';
  return pptx({ display: 'Nunito Sans', body: 'Nunito Sans', colors: ['16224A', paper, blue, red, sun], slides: [
    { bg: sun, notes: 'Hold up a paper triangle and tear off its corners. Wait for guesses.', items: [
      { shape: 'triangle', at: [520, 90, 380, 340], fill: blue },
      title('What do the corners of a triangle add up to?', '16224A', { at: [56, 120, 450, 260], size: 44, b: true }), words('Guess first. Then we will tear one up.', [56, 400, 430, 40], 20, '16224A')] },
    { bg: paper, notes: 'Five minutes in pairs. Every pair needs one triangle and a ruler.', items: [
      title('Try it', blue, { b: true }), words(['Draw any triangle and cut it out.', 'Colour the three corners.', 'Tear them off and put the points together.'], [56, 150, 440, 260], 26, '16224A', { as: 'body', bullets: true, gap: 16 }),
      { shape: 'triangle', at: [560, 160, 130, 118], fill: red }, { shape: 'triangle', at: [650, 260, 150, 136], fill: blue }, { shape: 'triangle', at: [750, 170, 120, 108], fill: sun }] },
    { bg: paper, notes: 'Ask two pairs with very different triangles to show theirs. Same line both times.', items: [
      title('The corners make a straight line', blue, { b: true }), { shape: 'line', at: [120, 380, 720, 0], stroke: '16224A', width: 4 },
      { shape: 'triangle', at: [180, 200, 200, 180], fill: red }, { shape: 'triangle', at: [380, 200, 200, 180], fill: blue }, { shape: 'triangle', at: [580, 200, 200, 180], fill: sun },
      words('A straight line is 180°. So the three corners always add up to 180°.', [120, 410, 720, 70], 24, '16224A', { align: 'ctr', b: true })] },
    { bg: pale, notes: 'Answers: 60, 35, 90. Ask how, not only what.', items: [
      title('Find the missing corner', blue, { b: true }),
      { grid: [['First', 'Second', 'Third'], ['70°', '50°', '?'], ['110°', '35°', '?'], ['45°', '45°', '?']], at: [56, 160, 848, 260], widths: [283, 283, 282], head: blue, headText: 'FFFFFF', line: 'AFC2EC', color: '16224A', size: 26 }] },
    { bg: blue, notes: 'Collect the answers at the door.', items: [
      { shape: 'triangle', at: [600, 200, 480, 430], fill: sun }, title('Before you go', 'FFFFFF', { b: true }),
      words('Can a triangle have two square corners? Write one sentence that says why.', [56, 160, 560, 160], 30, 'FFFFFF')] }] });
}

/** A portfolio where flat blocks stand in for work until pictures replace them. */
function portfolio() {
  const black = '141414', bone = 'EDEBE6', clay = 'C4553B', moss = '56683F', ice = '9DB9C6';
  const work = (name: string, about: string, year: string, fill: string, second: string, flip: boolean): Slide => ({
    bg: bone, notes: 'Say what was asked for, what you made and what happened after. Then stop.', items: [
      { shape: 'rect', at: flip ? [400, 0, 560, 540] : [0, 0, 560, 540], fill }, { shape: 'rect', at: flip ? [540, 120, 280, 300] : [140, 120, 280, 300], fill: second },
      title(name, black, { at: [flip ? 40 : 600, 110, 320, 100], size: 34, b: true, anchor: 'b' }), words(about, [flip ? 40 : 600, 226, 310, 150], 18, black, { line: 1.3 }), words(year, [flip ? 40 : 600, 440, 310, 30], 15, '6B6862')] });
  return pptx({ display: 'Montserrat', body: 'Inter', colors: [black, bone, clay, moss, ice], slides: [
    { bg: bone, notes: 'One line on what you do. Leave the rest to the work.', items: [
      { shape: 'rect', at: [0, 372, 320, 168], fill: clay }, { shape: 'rect', at: [320, 372, 320, 168], fill: moss }, { shape: 'rect', at: [640, 372, 320, 168], fill: ice },
      title('Your Name', black, { at: [56, 90, 848, 120], size: 88, b: true }), words('Furniture and rooms, made to be repaired', [56, 236, 700, 40], 24, black)] },
    work('Stacking stool', 'Ash and steel. Four bolts, no glue. A school bought two hundred and fixes them in its own workshop.', '2026, for Eastgate School', clay, 'E9B7A6', false),
    work('Shelf for a narrow hall', 'Nine centimetres deep, hung from one rail. The shelves lift out so the wall can be painted.', '2025, private home', moss, 'C9D3B8', true),
    work('Reading corner', 'A bench, a lamp and a coat hook that share one frame. It arrives flat and goes up in an hour.', '2024, for Harbor Street Library', ice, 'E4EDF1', false),
    { bg: black, notes: 'Leave your details up while people ask questions.', items: [
      { shape: 'rect', at: [0, 0, 960, 16], fill: clay }, title('Let’s make something that lasts', bone, { at: [56, 150, 780, 130], size: 46, b: true }), words(['hello@example.com', 'example.com'], [56, 330, 600, 80], 22, ice)] }] });
}

export const decks: Template[] = [
  { id: 'pitch', name: 'Pitch deck', about: 'Problem, proof and one clear ask', make: pitch },
  { id: 'update', name: 'Project update', about: 'The answer first, then the decision', make: update },
  { id: 'lesson', name: 'Lesson', about: 'Ask, try, explain, check', make: lesson },
  { id: 'portfolio', name: 'Portfolio', about: 'Three pieces of work with room for pictures', make: portfolio },
];
