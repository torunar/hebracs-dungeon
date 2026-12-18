const input = (() => {
    let pending = null;

    return {
        next: (accept, timeout = null) => new Promise((resolve) => {
            const request = { accept, resolve };
            pending = request;
            if (timeout !== null) {
                setTimeout(() => {
                    if (pending === request) {
                        pending = null;
                        resolve(null);
                    }
                }, timeout);
            }
        }),
        emit: (event) => {
            if (!pending || !pending.accept(event)) {
                return;
            }

            const { resolve } = pending;
            pending = null;
            resolve(event);
        },
    };
})();

const attachInput = (state) => {
    document.querySelector('#root').addEventListener('click', ({ target }) => {
        if (state.spotlight || state.handPhase) {
            input.emit({ type: TInputEvent.dismiss });
            return;
        }

        const action = target.closest('.playerAction');
        if (action) {
            input.emit({ type: TInputEvent.choice, index: Number(action.dataset.index) });
            return;
        }

        // Bag items can be used at any moment, so they bypass the game loop.
        const cardAction = target.closest('.cardAction');
        if (cardAction) {
            useBagItem(state, cardAction.closest('.bagSection__cell').dataset, cardAction.dataset);
            render(state);
            return;
        }

        const nextLevel = target.closest('#nextLevel');
        if (nextLevel) {
            if (!nextLevel.disabled) {
                input.emit({ type: TInputEvent.nextLevel });
            }
            return;
        }

        const chamber = target.closest('.chamber');
        if (chamber) {
            input.emit({
                type: TInputEvent.chamber,
                row: Number(chamber.dataset.row),
                column: Number(chamber.dataset.column),
            });
        }
    });
};
