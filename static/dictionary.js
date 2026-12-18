const TSuit = {
    spades: 'spades',
    clubs: 'clubs',
    hearts: 'hearts',
    diamonds: 'diamonds',
};

const TCardState = {
    face: 'face',
    back: 'back',
};

const TRank = {
    2: 2,
    3: 3,
    4: 4,
    5: 5,
    6: 6,
    7: 7,
    8: 8,
    9: 9,
    10: 10,
    jack: 'jack',
    queen: 'queen',
    king: 'king',
    ace: 'ace',
    joker: 'joker',
};

const TCardRole = {
    treasure: 'treasure',
    enemy: 'enemy',
    artifact: 'artifact',
    prisoner: 'prisoner',
    lifePotion: 'lifePotion',
    magicPotion: 'magicPotion',
    strengthPotion: 'strengthPotion',
};

const TBagAction = {
    addGems: 'addGems',
    addHealth: 'addHealth',
    addMagic: 'addMagic',
    addStrength: 'addStrength',
    activatePrisoner: 'activatePrisoner',
};

const TInputEvent = {
    chamber: 'chamber',
    choice: 'choice',
    nextLevel: 'nextLevel',
    dismiss: 'dismiss',
};

const THandPhase = {
    flipping: 'flipping',
    revealing: 'revealing',
    shifting: 'shifting',
    refilling: 'refilling',
};

const TOutcome = {
    won: 'won',
    lost: 'lost',
    nextLevel: 'nextLevel',
};
