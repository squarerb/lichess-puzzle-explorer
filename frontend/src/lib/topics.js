// The ideas on the Ideas page, in plain words. `theme` is the Lichess tag.
export const TOPICS = [
  {
    title: 'Good first ideas',
    items: [
      { theme: 'mateIn1', icon: '♚', text: 'One move ends the game. Find it.' },
      { theme: 'hangingPiece', icon: '♟', text: 'Something was left unprotected. Take it.' },
      { theme: 'fork', icon: '♞', text: 'Attack two things at once.' },
      { theme: 'pin', icon: '♝', text: "A piece can't move without losing something bigger." },
    ],
  },
  {
    title: 'Tactics',
    items: [
      { theme: 'skewer', icon: '♝', text: 'Chase the big piece away and take what was behind it.' },
      { theme: 'discoveredAttack', icon: '♜', text: 'Move one piece and let another one attack.' },
      { theme: 'capturingDefender', icon: '♞', text: 'Take the piece that was holding everything together.' },
      { theme: 'deflection', icon: '♛', text: 'Force a defender to leave its post.' },
      { theme: 'attraction', icon: '♚', text: 'Lure a piece onto the wrong square.' },
      { theme: 'sacrifice', icon: '♛', text: 'Give something up to get more back.' },
      { theme: 'intermezzo', icon: '♝', text: "Don't recapture yet. There's a better move first." },
      { theme: 'quietMove', icon: '♟', text: 'No check and no capture, but it wins.' },
    ],
  },
  {
    title: 'Checkmates',
    items: [
      { theme: 'mateIn2', icon: '♚', text: 'Two moves to the end. See both before you play.' },
      { theme: 'mateIn3', icon: '♚', text: 'Three moves to the end. Every one is forced.' },
      { theme: 'backRankMate', icon: '♜', text: 'The king is stuck behind its own pawns.' },
      { theme: 'smotheredMate', icon: '♞', text: 'A knight mates a king with no room to breathe.' },
      { theme: 'doubleCheck', icon: '♝', text: 'Two checks at once. The king has to run.' },
      { theme: 'kingsideAttack', icon: '♛', text: 'Break through on the side where the king is hiding.' },
    ],
  },
  {
    title: 'Endgames',
    items: [
      { theme: 'pawnEndgame', icon: '♟', text: 'Only kings and pawns. Every move counts.' },
      { theme: 'rookEndgame', icon: '♜', text: 'The endgame you will meet most often.' },
      { theme: 'promotion', icon: '♛', text: 'Get a pawn to the other side.' },
      { theme: 'zugzwang', icon: '♚', text: 'Your opponent would be fine, if only they could pass.' },
    ],
  },
]

const LABELS = {
  mateIn1: 'Mate in one',
  mateIn2: 'Mate in two',
  mateIn3: 'Mate in three',
  mateIn4: 'Mate in four',
  mateIn5: 'Mate in five or more',
  hangingPiece: 'Hanging pieces',
  fork: 'Forks',
  pin: 'Pins',
  skewer: 'Skewers',
  discoveredAttack: 'Discovered attacks',
  discoveredCheck: 'Discovered checks',
  capturingDefender: 'Remove the defender',
  sacrifice: 'Sacrifices',
  intermezzo: 'In-between moves',
  quietMove: 'Quiet moves',
  doubleCheck: 'Double checks',
  pawnEndgame: 'Pawn endgames',
  rookEndgame: 'Rook endgames',
  trappedPiece: 'Trapped pieces',
  attackingF2F7: 'Attacking f2 or f7',
  xRayAttack: 'X-ray attack',
  enPassant: 'En passant',
  castling: 'Castling',
  master: 'Master games',
  masterVsMaster: 'Master against master',
  superGM: 'Top grandmaster games',
  oneMove: 'One move',
  short: 'Two moves',
  long: 'Three moves',
  veryLong: 'Four moves or more',
  crushing: 'Winning big',
  equality: 'Saving the game',
  anastasiaMate: "Anastasia's mate",
  balestraMate: 'Balestra mate',
  bodenMate: "Boden's mate",
  pillsburysMate: "Pillsbury's mate",
  morphysMate: "Morphy's mate",
  vukovicMate: 'Vuković mate',
}

// 'advancedPawn' -> 'Advanced pawn', for anything without a name above.
export function themeLabel(theme) {
  if (LABELS[theme]) return LABELS[theme]
  const words = theme.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words[0].toUpperCase() + words.slice(1)
}

// The same names and bands as the Browse filter.
const DIFFICULTY = [
  [1200, 'Easy'],
  [1800, 'Medium'],
  [2400, 'Hard'],
  [Infinity, 'Expert'],
]
export const difficultyName = (rating) => DIFFICULTY.find(([below]) => rating < below)[1]
