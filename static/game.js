const getBaseTreasureValue = (card) => {
    if (card.rank === TRank.ace) return 12;
    if (card.rank === TRank.king) return 10;
    if (card.rank === TRank.queen) return 9;
    if (card.rank === TRank.jack) return 8;
    if (card.rank === TRank.joker) return 2;

    return Number(card.rank);
};

const isBlackQueen = (card) => card.rank === TRank.queen && [TSuit.spades, TSuit.clubs].includes(card.suit);

const getMerchantPrice = (card) => {
    if (isBlackQueen(card)) return null;
    if (card.suit === TSuit.clubs && isFinite(card.rank)) return 2 * Number(card.rank);

    return getBaseTreasureValue(card);
};

const toDeckCard = ({ rank, suit }) => ({ rank, suit, state: TCardState.back });

const stealPriority = [
    [TRank.ace, TSuit.diamonds], [TRank.ace, TSuit.hearts], [TRank.ace, TSuit.clubs], [TRank.ace, TSuit.spades],
    [10, TSuit.diamonds], [9, TSuit.diamonds], [8, TSuit.diamonds], [10, TSuit.hearts], [9, TSuit.hearts],
    [7, TSuit.diamonds], [10, TSuit.clubs], [9, TSuit.clubs], [10, TSuit.spades], [9, TSuit.spades],
    [8, TSuit.hearts], [8, TSuit.clubs], [6, TSuit.diamonds], [7, TSuit.hearts], [8, TSuit.spades],
    [7, TSuit.clubs], [7, TSuit.spades], [5, TSuit.diamonds], [6, TSuit.clubs], [6, TSuit.hearts],
    [6, TSuit.spades], [5, TSuit.hearts], [5, TSuit.clubs], [5, TSuit.spades], [4, TSuit.diamonds],
    [4, TSuit.hearts], [4, TSuit.clubs], [3, TSuit.diamonds], [2, TSuit.diamonds], [3, TSuit.hearts],
    [2, TSuit.hearts], [3, TSuit.clubs], [2, TSuit.clubs], [4, TSuit.spades], [3, TSuit.spades], [2, TSuit.spades],
];

const getStealPriority = (card) => stealPriority.findIndex(([rank, suit]) => rank === card.rank && suit === card.suit);

const getStealableTreasures = (state) => {
    const cards = [
        ...Object.values(state.bag[TCardRole.artifact]).filter(Boolean),
        ...state.bag[TCardRole.lifePotion],
        ...state.bag[TCardRole.magicPotion],
        ...state.bag[TCardRole.strengthPotion],
    ];

    return cards
        .filter((card) => getStealPriority(card) !== -1)
        .sort((a, b) => getStealPriority(a) - getStealPriority(b));
};

const getMostValuableTreasure = (state) => getStealableTreasures(state)[0] ?? null;

const getLeastValuableTreasure = (state) => getStealableTreasures(state).at(-1) ?? null;

const getTradeItems = (state) => [
    ...Object.values(state.bag[TCardRole.artifact]).filter(Boolean).map((card) => ({ card, value: 12 })),
    ...state.bag[TCardRole.prisoner].map((card) => ({ card, value: 8 })),
    ...[TCardRole.lifePotion, TCardRole.magicPotion, TCardRole.strengthPotion]
        .flatMap((type) => state.bag[type].map((card) => ({ card, value: Number(card.rank) }))),
];

const removeCardFromBag = (state, card) => {
    for (const suit in state.bag[TCardRole.artifact]) {
        if (state.bag[TCardRole.artifact][suit] !== card) {
            continue;
        }

        state.bag[TCardRole.artifact][suit] = null;
        if (suit === TSuit.hearts) {
            state.player.maxHealth -= config.rubyOfGazaHealthBonus;
            state.player.currentHealth = Math.min(state.player.currentHealth, state.player.maxHealth);
        }
    }

    for (const type of [TCardRole.lifePotion, TCardRole.magicPotion, TCardRole.strengthPotion, TCardRole.prisoner]) {
        state.bag[type] = state.bag[type].filter((item) => item !== card);
    }
};

const giveAwayCards = (state, cards) => {
    for (const card of cards) {
        removeCardFromBag(state, card);
        state.hand.push(toDeckCard(card));
    }
};

const spendGems = (state, amount) => {
    if (!isFinite(getGemCount(state.bag))) {
        return;
    }

    state.bag.gems -= amount;
};

const choose = async(state, options) => {
    state.actionSelector = options;
    render(state);
    const { index } = await input.next(({ type }) => type === TInputEvent.choice);
    state.actionSelector = [];

    return options[index];
};

const showCards = async(state, cards, caption = null) => {
    state.spotlight = {
        cards: cards.map(({ rank, suit }) => ({ rank, suit, state: TCardState.face })),
        caption,
    };
    render(state);
    await input.next(({ type }) => type === TInputEvent.dismiss);
    state.spotlight = null;
    render(state);
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const drawFromHand = async(state) => {
    state.handPhase = THandPhase.flipping;
    render(state);
    await wait(config.handFlipDuration);

    state.hand[0] = { ...state.hand[0], state: TCardState.face };
    state.handPhase = THandPhase.revealing;
    render(state);
    await input.next(({ type }) => type === TInputEvent.dismiss, config.handRevealDuration);

    const card = state.hand.shift();
    state.handPhase = THandPhase.shifting;
    render(state);
    await wait(config.handShiftDuration);

    state.handPhase = THandPhase.refilling;
    render(state);
    await wait(config.handRefillDuration);

    state.handPhase = null;

    return card;
};

const forEachChamber = (dungeon, callback) => {
    for (const row of dungeon) {
        for (const chamber of row) {
            callback(chamber);
        }
    }
};

const castGenieOfDeath = async(state) => {
    const isTarget = (chamber) => chamber.enemy !== null && !chamber.visited && !chamber.hasPlayer;
    const countTargets = () => {
        let count = 0;
        forEachChamber(state.dungeon, (chamber) => count += isTarget(chamber) ? 1 : 0);
        return count;
    };

    let killed = 0;
    while (killed < config.genieOfDeathMaxKills && countTargets() > 0) {
        state.log.push(message.encounter.genie.deathSelect(config.genieOfDeathMaxKills - killed));
        forEachChamber(state.dungeon, (chamber) => chamber.isTarget = isTarget(chamber));
        render(state);
        const { row, column } = await input.next(({ type, row, column }) =>
            type === TInputEvent.chamber && isTarget(state.dungeon[row][column]),
        );

        const chamber = state.dungeon[row][column];
        discardEnemy(chamber, state, false);
        chamber.isDestroyed = true;
        killed++;
    }
    forEachChamber(state.dungeon, (chamber) => chamber.isTarget = false);
    state.log.push(message.encounter.genie.death(killed));
};

const describeBagCard = (card, withCard) => {
    const describe = (type) => message.treasure.item(type, withCard ? card : null);

    if (card.rank === TRank.ace) {
        switch (card.suit) {
            case TSuit.hearts: return describe(message.treasure.rubyOfGaza(config.rubyOfGazaHealthBonus));
            case TSuit.diamonds: return describe(message.treasure.bagOfMeres);
            case TSuit.spades: return describe(message.treasure.braceletOfAmok);
            case TSuit.clubs: return describe(message.treasure.scepterOfLeynos);
        }
    }

    switch (card.suit) {
        case TSuit.hearts: return describe(message.treasure.lifePotion(card));
        case TSuit.spades: return describe(message.treasure.strengthPotion(card));
        case TSuit.clubs: return describe(message.treasure.magicPotion(card));
    }
};

const describeTheft = (card, withCard) => card ? describeBagCard(card, withCard) : null;

const describeTreasure = (state, treasure, withCard) => {
    const found = (type) => message.treasure.found(type, withCard ? treasure : null);

    if (treasure.rank === TRank.ace) {
        if (state.bag[TCardRole.artifact][treasure.suit] !== null) {
            return message.treasure.fakeArtifact;
        }

        switch (treasure.suit) {
            case TSuit.hearts: return found(message.treasure.rubyOfGaza(config.rubyOfGazaHealthBonus));
            case TSuit.diamonds: return found(message.treasure.bagOfMeres);
            case TSuit.spades: return found(message.treasure.braceletOfAmok);
            case TSuit.clubs: return found(message.treasure.scepterOfLeynos);
        }
    }

    if (isFinite(treasure.rank)) {
        switch (treasure.suit) {
            case TSuit.hearts: return found(message.treasure.lifePotion(treasure));
            case TSuit.diamonds: return found(message.treasure.gems(treasure));
            case TSuit.spades: return found(message.treasure.strengthPotion(treasure));
            case TSuit.clubs: return found(message.treasure.magicPotion(treasure));
        }
    }

    switch (treasure.rank) {
        case TRank.jack:
            return found(message.treasure.prisoner);
        case TRank.joker:
            return message.treasure.hebrac;
        case TRank.queen:
            return isBlackQueen(treasure)
                ? message.encounter.blackMagicPriestess.challengeWithoutTreasure(describeTheft(getLeastValuableTreasure(state), withCard))
                : message.encounter.whiteMagicPriestess.woundsCuredWithTreasure;
    }

    switch (treasure.suit) {
        case TSuit.hearts: return message.encounter.genie.life(config.genieOfLifeHealthBonus);
        case TSuit.diamonds: return message.encounter.genie.treasure;
        case TSuit.spades: return message.encounter.genie.deathIntro(config.genieOfDeathMaxKills);
        case TSuit.clubs: return message.encounter.genie.destiny;
    }
};

const retrieveTreasure = async(chamber, state) => {
    const treasure = chamber.treasure;
    chamber.treasure = null;

    const caption = describeTreasure(state, treasure, false);
    const stolen = isBlackQueen(treasure) ? getLeastValuableTreasure(state) : null;
    await showCards(state, [stolen ?? treasure], caption);
    state.log.push(describeTreasure(state, treasure, true));

    if (treasure.rank === TRank.ace) {
        if (state.bag[TCardRole.artifact][treasure.suit] !== null) {
            state.hand.push(toDeckCard(treasure));
            return;
        }

        if (treasure.suit === TSuit.hearts) {
            state.player.maxHealth += config.rubyOfGazaHealthBonus;
        }
        state.bag[TCardRole.artifact][treasure.suit] = { ...treasure, state: TCardState.face };
        return;
    }

    if (isFinite(treasure.rank)) {
        switch (treasure.suit) {
            case TSuit.hearts:
                state.bag[TCardRole.lifePotion].push({ ...treasure, state: TCardState.face });
                return;
            case TSuit.diamonds:
                state.hand.push(toDeckCard(treasure));
                addGems(state.bag, Number(treasure.rank));
                return;
            case TSuit.spades:
                state.bag[TCardRole.strengthPotion].push({ ...treasure, state: TCardState.face });
                return;
            case TSuit.clubs:
                state.bag[TCardRole.magicPotion].push({ ...treasure, state: TCardState.face });
                return;
        }
    }

    if (treasure.rank === TRank.jack) {
        state.bag[TCardRole.prisoner].push({ ...treasure, state: TCardState.face });
        return;
    }

    if (treasure.rank === TRank.joker) {
        await resolveHebrac({ ...chamber, enemy: treasure, treasure: null }, state);
        return;
    }

    state.hand.push(toDeckCard(treasure));

    if (treasure.rank === TRank.queen) {
        if (stolen) {
            giveAwayCards(state, [stolen]);
        } else if (!isBlackQueen(treasure)) {
            state.player.currentHealth = addHealth(state.player, state.player.maxHealth);
        }
        return;
    }

    switch (treasure.suit) {
        case TSuit.hearts:
            state.player.maxHealth += config.genieOfLifeHealthBonus;
            return;
        case TSuit.diamonds:
            for (let i = 0; i < 3; i++) {
                if (state.hand[0].rank === TRank.king) {
                    state.log.push(message.treasure.useless);
                    state.hand.push(toDeckCard(await drawFromHand(state)));
                    continue;
                }

                const card = state.hand.shift();

                await retrieveTreasure({ ...chamber, treasure: card }, state);
            }
            return;
        case TSuit.spades:
            await castGenieOfDeath(state);
            return;
        case TSuit.clubs:
            castGodVision(state);
            return;
    }
};

const discardTreasure = (chamber, state) => {
    if (!chamber.treasure) {
        return;
    }

    state.hand.push(toDeckCard(chamber.treasure));
    chamber.treasure = null;
};

const discardEnemy = (chamber, state, revealTreasure = true) => {
    if (!chamber.enemy) {
        return;
    }

    state.hand.push(toDeckCard(chamber.enemy));
    chamber.enemy = null;
    if (chamber.treasure && revealTreasure) {
        chamber.treasure = { ...chamber.treasure, state: TCardState.face };
    }
};

const movePlayer = (state, row, column) => {
    state.player.row = row;
    state.player.column = column;

    forEachChamber(state.dungeon, (chamber) => {
        chamber.hasPlayer = chamber.row === row && chamber.column === column;
        chamber.visited ||= chamber.hasPlayer;
        chamber.isDestroyed &&= !chamber.hasPlayer;
    });
};

const useBagItem = (state, { bagSectionType, bagSectionItemIndex }, { actionType, value }) => {
    const card = state.bag[bagSectionType]?.[bagSectionItemIndex];
    if (!card) {
        return;
    }

    removeCardFromBag(state, card);

    switch (actionType) {
        case TBagAction.addGems:
            addGems(state.bag, Number(value));
            break;
        case TBagAction.addMagic: {
            let magicToAdd = Number(value);
            if (state.bag[TCardRole.artifact][TSuit.clubs]) {
                magicToAdd *= 2;
            }
            state.player.magic = addMagic(state.player, magicToAdd);
            break;
        }
        case TBagAction.addHealth:
            state.player.currentHealth = addHealth(state.player, Number(value));
            break;
        case TBagAction.addStrength:
            state.player.strength = addStrength(state.player, Number(value));
            break;
        case TBagAction.activatePrisoner:
            state.player.hasActivePrisoner = true;
            break;
    }

    state.hand.push(toDeckCard(card));
};

const canMoveTo = ({ dungeon, player }, row, column) => {
    if (player.row === null || player.column === null) {
        return false;
    }

    let reachable = false;
    forEachChamber(dungeon, (chamber) => {
        reachable ||= chamber.visited && Math.abs(chamber.row - row) + Math.abs(chamber.column - column) <= 1;
    });

    return reachable;
};

const canAdvanceLevel = ({ dungeon }) => {
    let clearedCount = 0;
    for (let row in dungeon) {
        for (let col in dungeon[row]) {
            if (dungeon[row][col].enemy === null && dungeon[row][col].treasure === null) {
                clearedCount++;
            }
        }
    }

    return clearedCount >= config.dungeonRows * config.dungeonColumns / 2;
};

const getOutcome = ({ player, bag }) => {
    if (player.currentHealth <= 0) {
        return TOutcome.lost;
    }

    const artifacts = bag[TCardRole.artifact];
    if (artifacts[TSuit.spades] && artifacts[TSuit.hearts] && artifacts[TSuit.diamonds] && artifacts[TSuit.clubs]) {
        return TOutcome.won;
    }

    return null;
};

const selectEntrance = async(state) => {
    render(state);
    const { row, column } = await input.next(({ type, row, column }) =>
        type === TInputEvent.chamber && state.dungeon[row][column].isEntrance,
    );

    for (let r in state.dungeon) {
        for (let c in state.dungeon[r]) {
            state.dungeon[r][c].isEntrance = false;
        }
    }

    return { row, column };
};

const waitForMove = (state) => {
    render(state);

    return input.next(({ type, row, column }) =>
        (type === TInputEvent.nextLevel && canAdvanceLevel(state))
        || (type === TInputEvent.chamber && canMoveTo(state, row, column)),
    );
};

const playLevel = async(state) => {
    let target = await selectEntrance(state);

    while (true) {
        movePlayer(state, target.row, target.column);
        render(state);

        await enterChamber(state.dungeon[target.row][target.column], state);

        const outcome = getOutcome(state);
        if (outcome) {
            render(state);
            return outcome;
        }

        const event = await waitForMove(state);
        if (event.type === TInputEvent.nextLevel) {
            return TOutcome.nextLevel;
        }
        target = event;
    }
};

const main = async() => {
    document.title = document.title.replace('{{game.title}}', message.game.title);
    document.querySelector('.copyrightContainer').innerHTML = document.querySelector('.copyrightContainer').innerHTML
        .replace('{{game.title}}', message.game.title)
        .replace('{{game.copyright}}', message.game.copyright);

    const state = {
        ...initField(initEmptyDungeon(), initShuffledDeck()),
        player: initPlayer(),
        log: initLog(),
        bag: initBag(),
        actionSelector: [],
        spotlight: null,
    };

    attachInput(state);

    while (true) {
        const outcome = await playLevel(state);

        if (outcome === TOutcome.nextLevel) {
            initNextLevel(state);
            continue;
        }

        // Let the browser paint the final state before the blocking alert.
        await new Promise((resolve) => setTimeout(resolve, 0));
        alert(outcome === TOutcome.won
            ? 'Congratulations! You found the four legendary treasures and won the game!'
            : 'Game Over! You have lost all your life points.');
        return;
    }
};
