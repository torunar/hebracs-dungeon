const renderCard = (card, role = '') => {
    return `<div class="card"
        data-rank="${card.rank}"
        data-suit="${card.suit}"
        data-state="${card.state}"
        ${role ? `data-role="${role}"` : ''}
    ></div>`;
};

const renderCardActions = ({ rank }, role) => {
    switch (role) {
        case TCardRole.lifePotion:
            return `<div class="cardActionContainer">
                <button class="cardAction" data-action-type="${TBagAction.addHealth}" data-value="${rank}" title="${message.bag.action.addHealth(rank)}"></button>
                <button class="cardAction" data-action-type="${TBagAction.addGems}" data-value="${rank}" title="${message.bag.action.addGems(rank)}"></button>
            </div>`;
        case TCardRole.strengthPotion:
            return `<div class="cardActionContainer">
                <button class="cardAction" data-action-type="${TBagAction.addStrength}" data-value="${rank}" title="${message.bag.action.addStrength(rank)}"></button>
                <button class="cardAction" data-action-type="${TBagAction.addGems}" data-value="${rank}" title="${message.bag.action.addGems(rank)}"></button>
            </div>`;
        case TCardRole.magicPotion:
            return `<div class="cardActionContainer">
                <button class="cardAction" data-action-type="${TBagAction.addMagic}" data-value="${rank}" title="${message.bag.action.addMagic(rank)}"></button>
                <button class="cardAction" data-action-type="${TBagAction.addGems}" data-value="${2 * rank}" title="${message.bag.action.addGems(2 * rank)}"></button>
            </div>`;
        case TCardRole.prisoner:
            return `<div class="cardActionContainer">
                <button class="cardAction" data-action-type="${TBagAction.activatePrisoner}" data-value="${config.prisonerStrengthBonus}" title="${message.bag.action.addStrengthDuringNextBattle(config.prisonerStrengthBonus)}"></button>
                <button class="cardAction" data-action-type="${TBagAction.addGems}" data-value="8" title="${message.bag.action.addGems(8)}"></button>
            </div>`;
        case TCardRole.artifact:
            return `<div class="cardActionContainer">
                <button class="cardAction" data-action-type="${TBagAction.addGems}" data-value="12" title="${message.bag.action.addGems(12)}"></button>
            </div>`;
        default:
            return '';
    }
};

const renderPlayer = ({ player: { currentHealth, maxHealth, magic, strength, hasActivePrisoner }, bag }) => {
    const gemCount = getGemCount(bag);
    const strengthBonus = getStrengthBonus({ strength, hasActivePrisoner }, bag);

    document.querySelector('#player').innerHTML = `
        <div class="health">
            <div class="health__count">${currentHealth}/${maxHealth}</div>
        </div>
        <div class="magic">
            <div class="magic__count">${magic}</div>
        </div>
        <div class="gems">
            <div class="gems__count">${gemCount === Infinity ? message.bag.infiniteGems : gemCount}</div>
        </div>
        <div class="strength">
            <div class="strength__count">${strengthBonus > 0 ? '+' : ''}${strengthBonus}</div>
        </div>`;
};

const renderSpotlight = ({ spotlight }) => {
    const $spotlight = document.querySelector('#spotlight');
    if (!spotlight) {
        $spotlight.hidden = true;
        $spotlight.innerHTML = '';
        return;
    }

    $spotlight.hidden = false;
    $spotlight.innerHTML = `
        <div class="spotlight__cards">${spotlight.cards.map((card) => renderCard(card)).join('')}</div>
        ${spotlight.caption ? `<div class="spotlight__caption">${spotlight.caption}</div>` : ''}`;
};

const renderNextLevel = (state) => {
    document.querySelector('#nextLevelContainer').innerHTML = `
        <button 
            id="nextLevel"
            class="nextLevel" 
            ${canAdvanceLevel(state) ? '' : 'disabled'}
            title="${message.gameLog.nextLevelButton}
        "></button>`;
};

const renderEntrance = (row, column) => {
    return `<div class="entrance" data-row="${row}" data-column="${column}">
        <div class="entrance__description">
            ${message.entrance.startHere}
        </div>
    </div>`;
};

let renderedHand = '';

const renderHand = ({ hand, handPhase }) => {
    const visible = handPhase === THandPhase.shifting
        ? config.futurePerceptionCardAmount - 1
        : config.futurePerceptionCardAmount;

    let html = '';
    for (let i = 0; i < config.futurePerceptionCardAmount; i++) {
        html += i < visible ? renderCard(hand[i]) : '<div class="card card--placeholder"></div>';
    }

    const $hand = document.querySelector('#hand');
    const phase = handPhase ?? '';
    // Rewriting unchanged markup would restart the running animation.
    if (renderedHand === html && $hand.dataset.phase === phase) {
        return;
    }

    renderedHand = html;
    $hand.innerHTML = html;
    $hand.dataset.phase = phase;
};

const renderDungeon = ({ dungeon }) => {
    let html = '';
    for (let row in dungeon) {
        for (let col in dungeon[row]) {
            const chamber = dungeon[row][col];
            html += `
                <div class="chamber ${chamber.isEntrance ? 'chamber--entrance' : ''} ${chamber.hasPlayer ? 'chamber--player' : ''} ${chamber.isTarget ? 'chamber--target' : ''} ${chamber.isDestroyed ? 'chamber--destroyed' : ''} ${chamber.treasure || chamber.enemy || chamber.hasPlayer ? '' : 'chamber--empty'}" 
                    data-row="${row}" 
                    data-column="${col}"
                >
                    ${chamber.treasure && !chamber.isEntrance ? renderCard(chamber.treasure, TCardRole.treasure) : ''}
                    ${chamber.enemy && !chamber.isEntrance ? renderCard(chamber.enemy, TCardRole.enemy) : ''}
                    ${chamber.isEntrance ? renderEntrance(row, col) : ''}
                </div>`;
        }
    }

    document.querySelector('#dungeon').innerHTML = html;
};

const renderLog = ({ log }) => {
    const $log = document.querySelector('#log');
    $log.innerHTML = `<p>${log.join('</p><p>')}</p>`;
    $log.scrollTo(0, $log.scrollHeight);
};

const renderAction = (action, index) => {
    return `<button class="playerAction" data-index="${index}">${action.text}</button>`;
};

const renderBag = ({ bag }) => {
    let html = `
        <div class="bagSection bagSection--artifacts"
            title="${message.bag[TCardRole.artifact]}"
        >${Object.values(bag[TCardRole.artifact]).filter(card => !!card).reduce((html, card) =>
            `${html}
            <div class="bagSection__cell" 
                data-bag-section-type="${TCardRole.artifact}"
                data-bag-section-item-index="${card.suit}"
            >${
                renderCard(card, TCardRole.artifact)
            }${
                renderCardActions(card, TCardRole.artifact)
            }</div>`,
            ''
        )}</div>`;

    for (const bagType of [TCardRole.prisoner, TCardRole.lifePotion, TCardRole.magicPotion, TCardRole.strengthPotion]) {
        html = `${html}
            <div class="bagSection bagSection--${bagType}"
                title="${message.bag[bagType]}"
            >${bag[bagType].reduce((html, card, index) =>
                `${html}
                <div class="bagSection__cell"
                    data-bag-section-type="${bagType}"
                    data-bag-section-item-index="${index}"
                >${
                    renderCard(card, bagType)
                }${
                    renderCardActions(card, bagType)
                }</div>`,
                ''
            )}</div>`;
    }

    document.querySelector('#bag').innerHTML = html;
};

const renderPlayerActionSelector = ({ actionSelector }) => {
    if (actionSelector.length === 0) {
        return;
    }

    const $log = document.querySelector('#log');
    $log.innerHTML = `${$log.innerHTML}<p>${actionSelector.map(renderAction).join('')}</p>`;
    $log.scrollTo(0, $log.scrollHeight);
};

const render = (state) => {
    renderDungeon(state);
    renderHand(state);
    renderPlayer(state);
    renderLog(state);
    renderPlayerActionSelector(state);
    renderBag(state);
    renderNextLevel(state);
    renderSpotlight(state);
};
