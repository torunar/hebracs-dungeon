const getCardAttackValue = (card) => {
    switch (card.rank) {
        case TRank.king:
        case TRank.queen:
        case TRank.jack:
        case TRank.joker:
            return 10;
        case TRank.ace:
            return 1;
        default:
            return card.rank;
    }
};

const resolveBattle = async(chamber, state) => {
    const enemyRank = getCardAttackValue(chamber.enemy);
    const attackCard = await drawFromHand(state);
    let playerAttack = getCardAttackValue(attackCard) + getStrengthBonus(state.player, state.bag);

    if (state.player.hasSuperStrength) {
        playerAttack *= 2;
    }

    state.log.push(message.battle.attack(attackCard, playerAttack));
    state.hand.push(toDeckCard(attackCard));

    // strength bonus is reset after any attack
    state.player.strength = 0;

    const isParalyzed = state.player.paralysisDuration > 0;
    if (isParalyzed) {
        state.player.paralysisDuration--;
    }

    if (playerAttack >= enemyRank) {
        state.log.push(message.battle.defeat);
        discardEnemy(chamber, state);
        state.player.hasActivePrisoner = false;
        state.player.hasSuperStrength = false;
        state.player.paralysisDuration = 0;
        state.player.isInFight = false;
        return;
    }

    if (isParalyzed) {
        state.log.push(message.battle.paralyzed);
        return;
    }

    const damage = enemyRank - playerAttack;
    state.log.push(message.battle.damage(damage));
    state.player.currentHealth -= damage;
};

const getSpellOptions = (state) => {
    const options = [];
    const { magic } = state.player;

    if (magic >= 1) {
        options.push({ text: message.spell.remoteVision.name, value: 'remoteVision' });
        options.push({ text: message.spell.futurePerception.name, value: 'futurePerception' });
    }
    if (magic >= 2) options.push({ text: message.spell.healing.name, value: 'healing' });
    if (magic >= 3) options.push({ text: message.spell.escape.name, value: 'escape' });
    if (magic >= 4) options.push({ text: message.spell.paralysis.name, value: 'paralysis' });
    if (magic >= 5) options.push({ text: message.spell.superStrength.name, value: 'superStrength' });
    if (magic >= 9) options.push({ text: message.spell.revelation.name, value: 'revelation' });
    if (magic >= 15) options.push({ text: message.spell.godVision.name, value: 'godVision' });

    return options;
};

const castSpell = (spell, state) => {
    switch (spell) {
        case 'remoteVision': {
            state.player.magic -= 1;
            state.log.push(message.spell.remoteVision.cast);
            for (let row in state.dungeon) {
                for (let col in state.dungeon[row]) {
                    const enemy = state.dungeon[row][col].enemy;
                    if (enemy?.state !== TCardState.back) {
                        continue;
                    }

                    enemy.state = TCardState.face;
                    setTimeout(() => {
                        enemy.state = TCardState.back;
                        render(state);
                    }, 2000);
                }
            }
            break;
        }
        case 'futurePerception': {
            state.player.magic -= 1;
            for (let i = 0; i < config.futurePerceptionCardAmount; i++) {
                state.hand[i].state = TCardState.face;
            }
            state.log.push(message.spell.futurePerception.cast(config.futurePerceptionCardAmount));
            break;
        }
        case 'healing': {
            const healAmount = Math.floor(state.player.magic / 2);
            state.player.magic -= healAmount * 2;
            state.player.currentHealth = addHealth(state.player, healAmount);
            state.log.push(message.spell.healing.cast(healAmount));
            break;
        }
        case 'escape': {
            state.player.magic -= 3;
            state.player.isInFight = false;
            state.log.push(message.spell.escape.cast);
            break;
        }
        case 'paralysis': {
            state.player.magic -= 4;
            state.player.paralysisDuration = 2;
            state.log.push(message.spell.paralysis.cast);
            break;
        }
        case 'superStrength': {
            state.player.magic -= 5;
            state.player.hasSuperStrength = true;
            state.log.push(message.spell.superStrength.cast);
            break;
        }
        case 'revelation': {
            state.player.magic -= 9;
            state.log.push(message.spell.revelation.cast);
            for (let row in state.dungeon) {
                for (let col in state.dungeon[row]) {
                    if (state.dungeon[row][col].enemy) {
                        state.dungeon[row][col].enemy.state = TCardState.face;
                    }
                }
            }
            break;
        }
        case 'godVision': {
            state.player.magic -= 15;
            state.log.push(message.spell.godVision.cast);
            castGodVision(state);
            break;
        }
    }
};

const fightEnemy = async(chamber, state) => {
    while (chamber.enemy !== null && state.player.currentHealth > 0) {
        const { value } = await choose(state, [
            { text: 'Attack', value: 'attack' },
            ...getSpellOptions(state),
        ]);

        if (value === 'attack') {
            await resolveBattle(chamber, state);
            continue;
        }

        castSpell(value, state);
        if (value === 'escape') {
            chamber.enemy.state = TCardState.back;
            return;
        }
    }

    if (chamber.enemy === null && chamber.treasure !== null && state.player.currentHealth > 0) {
        await retrieveTreasure(chamber, state);
    }
};

const meetMerchant = async(chamber, state) => {
    const treasure = chamber.treasure;
    treasure.state = TCardState.face;

    const price = getMerchantPrice(treasure);
    const isSoldOut = treasure.suit === TSuit.diamonds && isFinite(treasure.rank);
    if (isSoldOut) {
        state.log.push(message.encounter.merchant.waresSold);
    } else if (price === null) {
        state.log.push(message.encounter.merchant.blackMagicPriestess);
    } else {
        state.log.push(message.encounter.merchant.challenge);
    }

    const options = [];
    if (!isSoldOut && price !== null && getGemCount(state.bag) >= price) {
        options.push({ text: message.encounter.merchant.buy(price), value: 'buy' });
    }
    if (state.player.magic >= 6) {
        options.push({ text: message.encounter.merchant.steal, value: 'steal' });
    }
    options.push({ text: message.encounter.merchant.ignore, value: 'ignore' });

    switch ((await choose(state, options)).value) {
        case 'buy':
            spendGems(state, price);
            discardEnemy(chamber, state);
            await retrieveTreasure(chamber, state);
            break;
        case 'steal':
            state.player.magic -= 6;
            state.log.push(message.encounter.merchant.snatch);
            discardEnemy(chamber, state);
            await retrieveTreasure(chamber, state);
            break;
        case 'ignore':
            state.log.push(message.encounter.merchant.decline);
            discardEnemy(chamber, state);
            discardTreasure(chamber, state);
            break;
    }
};

const meetWhiteMagicPriestess = async(chamber, state) => {
    state.log.push(message.encounter.whiteMagicPriestess.challenge);

    const { value } = await choose(state, [
        { text: message.encounter.whiteMagicPriestess.cureWounds, value: 'cure' },
        { text: message.encounter.whiteMagicPriestess.takeTreasure, value: 'treasure' },
    ]);

    discardEnemy(chamber, state);
    if (value === 'cure') {
        state.log.push(message.encounter.whiteMagicPriestess.woundsCured);
        state.player.currentHealth = addHealth(state.player, state.player.maxHealth);
        discardTreasure(chamber, state);
    } else {
        state.log.push(message.encounter.whiteMagicPriestess.treasureTaken);
        await retrieveTreasure(chamber, state);
    }
};

const meetBlackMagicPriestess = async(chamber, state) => {
    const mostValuable = getMostValuableTreasure(state);
    if (mostValuable) {
        giveAwayCards(state, [mostValuable]);
    }
    const caption = message.encounter.blackMagicPriestess.challenge(describeTheft(mostValuable, false));
    state.log.push(message.encounter.blackMagicPriestess.challenge(describeTheft(mostValuable, true)));
    if (mostValuable) {
        await showCards(state, [mostValuable], caption);
    }
    discardEnemy(chamber, state);
    await retrieveTreasure(chamber, state);
};

const payForTrade = async(state, requiredValue) => {
    if (!isFinite(getGemCount(state.bag))) {
        return true;
    }

    const available = getTradeItems(state).reduce((total, { value }) => total + value, state.bag.gems);
    if (available < requiredValue) {
        state.log.push(message.encounter.adventurer.tradeFail);
        return false;
    }

    const offered = [];
    let gemsOffered = 0;
    let total = 0;
    while (total < requiredValue) {
        state.log.push(message.encounter.adventurer.offerPrompt(total, requiredValue));
        const options = getTradeItems(state)
            .filter(({ card }) => !offered.includes(card))
            .map((item) => ({ text: message.encounter.adventurer.offer(item.card, item.value), item }));

        const gems = Math.min(state.bag.gems, requiredValue - total);
        if (gemsOffered === 0 && gems > 0) {
            options.unshift({ text: message.encounter.adventurer.offerGems(gems), gems });
        }
        options.push({ text: message.encounter.adventurer.cancelTrade, cancel: true });

        const choice = await choose(state, options);
        if (choice.cancel) {
            return false;
        }

        if (choice.gems) {
            gemsOffered = choice.gems;
            total += choice.gems;
        } else {
            offered.push(choice.item.card);
            total += choice.item.value;
        }
    }

    giveAwayCards(state, offered);
    state.bag.gems -= gemsOffered;
    return true;
};

const tradeWithAdventurer = async(chamber, state) => {
    const treasure = chamber.treasure;
    treasure.state = TCardState.face;
    state.log.push(message.encounter.adventurer.treasureRevealed(treasure));

    const canTrade = treasure.rank !== TRank.ace && !isBlackQueen(treasure);
    if (!canTrade) {
        state.log.push(message.encounter.adventurer.refusal);
    }

    const options = [];
    if (canTrade) {
        options.push({ text: message.encounter.adventurer.trade, value: 'trade' });
    }
    if (treasure.rank !== TRank.ace && state.player.magic >= 4) {
        options.push({ text: message.encounter.adventurer.trick, value: 'trick' });
    }
    options.push({ text: message.encounter.adventurer.decline, value: 'decline' });

    switch ((await choose(state, options)).value) {
        case 'trade': {
            const requiredValue = getBaseTreasureValue(treasure);
            if (await payForTrade(state, requiredValue)) {
                state.log.push(message.encounter.adventurer.tradeSuccess(requiredValue, treasure));
                discardEnemy(chamber, state);
                await retrieveTreasure(chamber, state);
                return;
            }
            break;
        }
        case 'trick':
            state.player.magic -= 4;
            state.log.push(message.encounter.adventurer.trickSuccess);
            discardEnemy(chamber, state);
            await retrieveTreasure(chamber, state);
            return;
    }

    state.log.push(message.encounter.adventurer.declined);
    discardEnemy(chamber, state);
    discardTreasure(chamber, state);
};

const meetAdventurer = async(chamber, state) => {
    if (chamber.hostileAdventurer) {
        state.log.push(message.encounter.adventurer.ambush);
        state.player.isInFight = true;
        await fightEnemy(chamber, state);
        return;
    }

    state.log.push(message.encounter.adventurer.challenge);

    const options = [{ text: message.encounter.adventurer.fight, value: 'fight' }];
    if (chamber.treasure) {
        if (state.player.magic >= 6) {
            options.push({ text: message.encounter.adventurer.steal, value: 'steal' });
        }
        options.push({ text: message.encounter.adventurer.proposeTrade, value: 'trade' });
    }

    switch ((await choose(state, options)).value) {
        case 'fight':
            state.player.isInFight = true;
            await fightEnemy(chamber, state);
            break;
        case 'steal':
            state.player.magic -= 6;
            state.log.push(message.encounter.adventurer.snatch);
            chamber.enemy.state = TCardState.back;
            chamber.hostileAdventurer = true;
            await retrieveTreasure(chamber, state);
            break;
        case 'trade':
            await tradeWithAdventurer(chamber, state);
            break;
    }
};

const resolveHebrac = async(chamber, state) => {
    state.log.push(message.encounter.hebrac.challenge);

    const { value } = await choose(state, [
        { text: message.encounter.hebrac.accept, value: 'accept' },
        { text: message.encounter.hebrac.reject, value: 'reject' },
    ]);

    discardEnemy(chamber, state, false);

    if (value === 'reject') {
        state.log.push(message.encounter.hebrac.rejectWithTreasure);
        discardTreasure(chamber, state);
        return;
    }

    const card = await drawFromHand(state);
    state.log.push(message.encounter.hebrac.enemyMove(card));
    state.hand.push(toDeckCard(card));

    if (![TSuit.hearts, TSuit.diamonds].includes(card.suit)) {
        state.log.push(message.encounter.hebrac.lose(config.hebracGameHealthPenalty));
        state.player.currentHealth -= config.hebracGameHealthPenalty;
        discardTreasure(chamber, state);
        return;
    }

    state.log.push(message.encounter.hebrac.win);
    if (chamber.treasure) {
        await retrieveTreasure(chamber, state);
    } else {
        await retrieveTreasure({ ...chamber, treasure: state.hand.shift() }, state);
    }
};

const enterChamber = async(chamber, state) => {
    if (chamber.enemy === null) {
        if (chamber.treasure !== null) {
            await retrieveTreasure(chamber, state);
        }
        return;
    }

    chamber.enemy.state = TCardState.face;

    switch (chamber.enemy.rank) {
        case TRank.joker:
            return resolveHebrac(chamber, state);
        case TRank.ace:
            state.log.push(message.encounter.none);
            discardEnemy(chamber, state);
            return retrieveTreasure(chamber, state);
        case TRank.king:
            return meetMerchant(chamber, state);
        case TRank.jack:
            return meetAdventurer(chamber, state);
        case TRank.queen:
            return isBlackQueen(chamber.enemy)
                ? meetBlackMagicPriestess(chamber, state)
                : meetWhiteMagicPriestess(chamber, state);
        default:
            state.log.push(message.encounter.regularEnemy(chamber.enemy));
            return fightEnemy(chamber, state);
    }
};

const castGodVision = (state) => {
    for (let row in state.dungeon) {
        for (let col in state.dungeon[row]) {
            if (!state.dungeon[row][col].enemy && !state.dungeon[row][col].treasure) {
                continue;
            }
            (state.dungeon[row][col].enemy ?? state.dungeon[row][col].treasure).state = TCardState.face;
        }
    }
};
