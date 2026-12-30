// Presenter mode. Each step is one screen of the talk: change the words here to make them your own.
//   title, sub   what the audience reads
//   v            the view: board, car or drive
//   pose         where the camera goes (leave out for the usual spot)
//   ui           show the live panels, the Stop button and the controller
//   labels       show the name tags in the car
//   tick(t)      runs every frame; t is seconds since the step began
export const steps = x => [
  { v: 'board', title: 'Drive-by-wire controller', sub: 'Drive a real car with a game controller, and hand it back safely', pose: x.pose.hero },
  { v: 'car', title: 'A car listens to six wires', sub: 'Two each for gas, brake and steering', pose: x.pose.wires },
  { v: 'car', title: 'This board sits in the middle', sub: 'Between the real pedals and the car’s computer', labels: true },
  { v: 'board', title: '118 parts', sub: 'On a 100 by 80 mm board', tick(t) { x.once('up', t > 1.6, () => x.apart(true)); }, off() { x.apart(false); } },
  { v: 'board', title: 'Three relays decide who drives', sub: 'No power means the real pedals', pose: x.pose.relays, ui: true, tick(t) { x.once('rb', t > 3.4, () => x.control(true)); } },
  { v: 'drive', title: 'Every press becomes a voltage', sub: 'The car’s computer reads it like a real pedal', ui: true, tick(t) { x.once('rb', t > 1.6, () => x.control(true)); } },
  { v: 'drive', title: 'What if the chip freezes?', sub: 'Same car, same speed, without and then with the watchdog', ui: true, compare: true },
  { v: 'car', title: 'Built to fail safe', sub: 'The relays, watchdog and emergency stop don’t need the chip', pose: x.pose.whole }
];
